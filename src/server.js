import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { download, login, parseSseLogin, usage } from './codex-api.js';

const PORT = Number(process.env.PORT || 3000);
const OUT_DIR = path.resolve('output');

function parseAccounts(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [email, password] = line.split('|').map((s) => s.trim());
      return { email, password, raw: line };
    })
    .filter((item) => item.email && item.password);
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(text);
}

async function runBatch(accountsText, format) {
  const accounts = parseAccounts(accountsText);
  const results = [];
  await fs.mkdir(OUT_DIR, { recursive: true });

  for (const account of accounts) {
    try {
      const loginResult = parseSseLogin(await login({ accounts: `${account.email}|${account.password}`, workers: 1, retries: 0, compactLogs: true }));
      if (!loginResult.ok) {
        results.push({ email: account.email, ok: false, step: 'login', loginResult });
        continue;
      }

      const token = loginResult.result?.token?.access_token;
      const usageResult = token ? await usage(loginResult.result.email, token) : null;
      const downloadResult = token
        ? await download({
            format,
            credentialEmails: [loginResult.result.email],
            credentialMeta: [{ email: loginResult.result.email, fileName: loginResult.result.fileName, accountPassword: account.password, mailboxPassword: '', mailboxLine: '', usage: usageResult?.body }],
            files: [{ email: loginResult.result.email, fileName: loginResult.result.fileName, token: loginResult.result.token, accountPassword: account.password, mailboxPassword: '', usage: usageResult?.body }],
            mailboxLines: [],
          })
        : null;

      const fileName = `${loginResult.result.email.replace(/[^a-zA-Z0-9._-]+/g, '_')}-${format}.zip`;
      if (downloadResult?.buffer) await fs.writeFile(path.join(OUT_DIR, fileName), downloadResult.buffer);

      results.push({
        email: account.email,
        ok: true,
        step: 'done',
        outputFile: fileName,
        loginResult: { ok: loginResult.ok, email: loginResult.result?.email, fileName: loginResult.result?.fileName },
        usageResult: { ok: usageResult?.ok, status: usageResult?.status, planType: usageResult?.body?.planType },
        downloadResult: { ok: downloadResult.ok, status: downloadResult.status, contentType: downloadResult.contentType },
      });
    } catch (error) {
      results.push({ email: account.email, ok: false, step: 'error', error: String(error?.message || error) });
    }
  }

  return results;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') {
      return sendJson(res, 200, { ok: true, service: 'kedaya-bridge', endpoints: ['/health', '/batch'] });
    }

    if (req.method === 'GET' && req.url === '/health') {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && req.url === '/batch') {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const format = payload.format === 'sub2api' ? 'sub2api' : 'cpa';
      const accountsText = payload.accountsText || (payload.accountsPath ? await fs.readFile(payload.accountsPath, 'utf8') : '');
      const results = await runBatch(accountsText, format);
      return sendJson(res, 200, { ok: true, outputDir: OUT_DIR, results });
    }

    return sendJson(res, 404, { ok: false, error: 'not found' });
  } catch (error) {
    return sendJson(res, 500, { ok: false, error: String(error?.stack || error) });
  }
});

server.listen(PORT, () => {
  process.stdout.write(`kedaya-bridge listening on ${PORT}\n`);
});

process.on('uncaughtException', (error) => {
  process.stderr.write(`uncaughtException: ${String(error?.stack || error)}\n`);
});

process.on('unhandledRejection', (error) => {
  process.stderr.write(`unhandledRejection: ${String(error?.stack || error)}\n`);
});
