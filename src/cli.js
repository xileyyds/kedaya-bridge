#!/usr/bin/env node
import { claim, getCardInfo, getClaimHistory, getStatus } from './gpt-api.js';
import { afterSale, download, login, loginFailure, manualMail, parseSseLogin, usage } from './codex-api.js';

const [,, cmd, ...args] = process.argv;

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function main() {
  if (cmd === 'status') return print(await getStatus());
  if (cmd === 'info') return print(await getCardInfo(args[0]));
  if (cmd === 'claim') return print(await claim(args[0], Number(args[1] || 1)));
  if (cmd === 'history') return print(await getClaimHistory(args[0]));

  if (cmd === 'codex-login') return print(parseSseLogin(await login(JSON.parse(args[0] || '{}'))));
  if (cmd === 'codex-usage') return print(await usage(args[0], args[1]));
  if (cmd === 'codex-download') return print(await download(JSON.parse(args[0] || '{}')));
  if (cmd === 'codex-manual-mail') return print(await manualMail(args[0]));
  if (cmd === 'codex-after-sale') return print(await afterSale(JSON.parse(args[0] || '{}')));
  if (cmd === 'codex-login-failure') return print(await loginFailure(JSON.parse(args[0] || '{}')));

  print({
    usage: [
      'node src/cli.js status',
      'node src/cli.js info <code>',
      'node src/cli.js claim <code> [count]',
      'node src/cli.js history <cardCode>',
      'node src/cli.js codex-login <json>',
      'node src/cli.js codex-usage <email> <token>',
      'node src/cli.js codex-download <json>',
      'node src/cli.js codex-manual-mail <email>',
      'node src/cli.js codex-after-sale <json>',
      'node src/cli.js codex-login-failure <json>',
    ],
  });
}

main().catch((error) => {
  print({ ok: false, error: String(error?.stack || error) });
  process.exitCode = 1;
});
