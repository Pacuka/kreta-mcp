#!/usr/bin/env node
// Live login. The password is typed on KRÉTA's own page, never here.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { ACCOUNTS, claims, IDP, requestToken, saveTokens } from './kreta.mjs';

const parent = process.argv.includes('--parent');
const account = parent ? ACCOUNTS.parent : ACCOUNTS.student;
const random = (n) => randomBytes(n).toString('base64url');
const verifier = random(32);
const state = random(16);
const url = new URL(`${IDP}/connect/authorize`);
url.search = new URLSearchParams({
  prompt: 'login',
  nonce: random(16),
  response_type: 'code',
  code_challenge_method: 'S256',
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  scope: 'openid offline_access kreta-ellenorzo-webapi.public',
  redirect_uri: account.redirectUri,
  client_id: account.clientId,
  state,
});

console.log(`1. Lépj be a KRÉTA oldalán ${parent ? 'szülői' : 'diák'} fiókkal. Ha nem nyílt meg magától a böngésző, ez a cím:\n\n${url}\n`);
const [open, ...args] = { win32: ['rundll32', 'url.dll,FileProtocolHandler'], darwin: ['open'] }[process.platform] ?? ['xdg-open'];
spawn(open, [...args, String(url)], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
console.log('2. Belépés után egy üres vagy hibás oldalra jutsz. Ez rendben van.');
console.log('   Másold ki onnan a teljes címet a címsorból.\n');
const rl = createInterface({ input: stdin, output: stdout });
const answer = await rl.question('3. Illeszd be ide a címet: ');
rl.close();

try {
  const back = URL.parse(answer.trim());
  if (!back?.searchParams.get('code')) throw new Error('Ebben a címben nincs belépési kód.');
  if (back.searchParams.get('state') !== state) throw new Error('Ez a cím nem ehhez a belépéshez tartozik. Kezdd újra.');
  const tokens = await requestToken(IDP, {
    grant_type: 'authorization_code',
    code: back.searchParams.get('code'),
    code_verifier: verifier,
    redirect_uri: account.redirectUri,
    client_id: account.clientId,
  });
  if (claims(tokens.access_token).role !== account.role) throw new Error(`Ez nem ${parent ? 'szülői' : 'diák'} fiók. Diákként: npm run login, szülőként: npm run login:parent`);
  await saveTokens(tokens, account.file);
  console.log('Kész, sikerült a belépés.');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
