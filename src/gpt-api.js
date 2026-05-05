import https from 'node:https';

const BASE_URL = new URL('https://gpt.kedaya.xyz');

function request(path, init = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: BASE_URL.protocol,
        hostname: BASE_URL.hostname,
        port: BASE_URL.port || 443,
        path,
        method: init.method || 'GET',
        headers: {
          accept: 'application/json, text/plain, */*',
          'content-type': 'application/json',
          ...(init.headers || {}),
        },
      },
      (res) => {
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

    req.on('error', reject);

    if (init.body) req.write(init.body);
    req.end();
  });
}

export async function getStatus() {
  return request('/api/status');
}

export async function getCardInfo(code) {
  return request('/api/card-info', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function claim(code, count = 1) {
  return request('/api/claim', {
    method: 'POST',
    body: JSON.stringify({ code, count }),
  });
}

export async function getClaimHistory(cardCode) {
  return request(`/api/claim-history?cardCode=${encodeURIComponent(cardCode)}`);
}
