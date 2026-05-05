import fs from 'node:fs/promises';
import path from 'node:path';
import { download, login, parseSseLogin, usage } from './codex-api.js';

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

async function main() {
  const [,, inputPath, format = 'cpa'] = process.argv;
  if (!inputPath) {
    process.stdout.write('usage: node src/batch.js <accounts.txt> [cpa|sub2api]\n');
    process.exitCode = 1;
    return;
  }

  const raw = await fs.readFile(inputPath, 'utf8');
  const accounts = parseAccounts(raw);
  const results = [];
  const outDir = path.resolve('output');
  await fs.mkdir(outDir, { recursive: true });

  for (const account of accounts) {
    let loginResult;
    try {
      loginResult = parseSseLogin(await login({
        accounts: `${account.email}|${account.password}`,
        workers: 1,
        retries: 0,
        compactLogs: true,
      }));
    } catch (error) {
      results.push({ email: account.email, ok: false, step: 'login', error: String(error?.message || error) });
      continue;
    }

    if (!loginResult.ok) {
      results.push({ email: account.email, ok: false, step: 'login', loginResult });
      continue;
    }

    const token = loginResult.result?.token?.access_token;
    let usageResult = null;
    let downloadResult = null;
    try {
      usageResult = token ? await usage(loginResult.result.email, token) : null;
      downloadResult = token
        ? await download({
            format,
            credentialEmails: [loginResult.result.email],
            credentialMeta: [{
              email: loginResult.result.email,
              fileName: loginResult.result.fileName,
              accountPassword: account.password,
              mailboxPassword: '',
              mailboxLine: '',
              usage: usageResult?.body,
            }],
            files: [{
              email: loginResult.result.email,
              fileName: loginResult.result.fileName,
              token: loginResult.result.token,
              accountPassword: account.password,
              mailboxPassword: '',
              usage: usageResult?.body,
            }],
            mailboxLines: [],
          })
        : null;
    } catch (error) {
      results.push({ email: account.email, ok: false, step: 'usage_or_download', error: String(error?.message || error), loginResult });
      continue;
    }

    const fileName = `${loginResult.result.email.replace(/[^a-zA-Z0-9._-]+/g, '_')}-${format}.zip`;
    if (downloadResult?.buffer) {
      await fs.writeFile(path.join(outDir, fileName), downloadResult.buffer);
    }

    results.push({
      email: account.email,
      ok: true,
      step: 'done',
      outputFile: fileName,
      loginResult,
      usageResult,
      downloadResult: { ok: downloadResult.ok, status: downloadResult.status, contentType: downloadResult.contentType },
    });
  }

  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${String(error?.stack || error)}\n`);
  process.exitCode = 1;
});
