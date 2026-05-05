import https from 'node:https';

const BASE_URL = new URL('https://codex.kedaya.xyz');

function doRequest(path, init = {}, stream = false) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: BASE_URL.protocol,
        hostname: BASE_URL.hostname,
        port: BASE_URL.port || 443,
        path,
        method: init.method || 'GET',
        timeout: init.timeout || 45000,
        headers: {
          accept: stream ? 'text/event-stream' : 'application/json, text/plain, */*',
          'content-type': 'application/json',
          connection: 'keep-alive',
          'cache-control': 'no-cache',
          ...(init.headers || {}),
        },
      },
      (res) => {
        if (stream) {
          const events = [];
          let buffer = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            buffer += chunk;
            const parts = buffer.split('\n\n');
            buffer = parts.pop() || '';
            for (const part of parts) {
              const event = (part.match(/^event:\s*(.+)$/m) || [])[1] || '';
              const data = part
                .split('\n')
                .filter((line) => line.startsWith('data: '))
                .map((line) => line.slice(6))
                .join('\n');
              if (event || data) events.push({ event, data });
            }
          });
          res.on('end', () => {
            if (buffer.trim()) events.push({ event: '', data: buffer.trim() });
            resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, contentType: res.headers['content-type'] || '', events, raw: events.map((e) => `${e.event}\n${e.data}`).join('\n\n') });
          });
          return;
        }

        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let body;
          try {
            body = text ? JSON.parse(text) : {};
          } catch {
            body = { raw: text };
          }
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body });
        });
      },
    );

    req.on('timeout', () => req.destroy(new Error('request timeout')));
    req.on('error', reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

function doBinaryRequest(path, init = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: BASE_URL.protocol,
        hostname: BASE_URL.hostname,
        port: BASE_URL.port || 443,
        path,
        method: init.method || 'GET',
        timeout: init.timeout || 45000,
        headers: {
          accept: 'application/zip, application/octet-stream, */*',
          'content-type': 'application/json',
          connection: 'keep-alive',
          'cache-control': 'no-cache',
          ...(init.headers || {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            contentType: res.headers['content-type'] || '',
            buffer: Buffer.concat(chunks),
          });
        });
      },
    );

    req.on('timeout', () => req.destroy(new Error('request timeout')));
    req.on('error', reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

function parseJsonMaybe(text) {
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

export function parseSseLogin(result) {
  const parsed = { ok: false, total: null, workerCount: null, result: null, done: null, events: result?.events || [], raw: result?.raw || '' };
  for (const event of parsed.events) {
    if (event.event === 'start') {
      parsed.total = parseJsonMaybe(event.data)?.total ?? parsed.total;
      parsed.workerCount = parseJsonMaybe(event.data)?.workers ?? parsed.workerCount;
    }
    if (event.event === 'result') parsed.result = parseJsonMaybe(event.data);
    if (event.event === 'done') parsed.done = parseJsonMaybe(event.data);
  }
  parsed.ok = !!parsed.result?.ok;
  return parsed;
}

export async function login(payload) {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      return await doRequest('/api/login', { method: 'POST', body: JSON.stringify(payload), timeout: 60000 }, true);
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

export async function usage(email, token) {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      return await doRequest('/api/usage', { method: 'POST', body: JSON.stringify({ email, token }), timeout: 45000 });
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

export async function download(payload) {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      return await doBinaryRequest('/api/download', { method: 'POST', body: JSON.stringify(payload), timeout: 45000 });
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

export async function manualMail(email) {
  return doRequest('/api/manual_mail', { method: 'POST', body: JSON.stringify({ email }) });
}

export async function afterSale(payload) {
  return doRequest('/api/after_sale', { method: 'POST', body: JSON.stringify(payload) }, true);
}

export async function loginFailure(payload) {
  return doRequest('/api/login_failure', { method: 'POST', body: JSON.stringify(payload) });
}
