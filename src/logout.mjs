#!/usr/bin/env node
// Ends the saved logins at KRÉTA too, then deletes everything saved here.
import { readFile, rm } from 'node:fs/promises';
import { DRAFT_FILE } from './cases.mjs';
import { ACCOUNTS, IDP } from './kreta.mjs';

for (const [name, account] of Object.entries(ACCOUNTS)) {
  const label = name === 'parent' ? 'Szülői' : 'Diák';
  const saved = await readFile(account.file, 'utf8').then(JSON.parse, (e) => (e.code === 'ENOENT' ? null : {}));
  if (!saved) continue;
  const res = saved.refresh_token && await fetch(`${IDP}/connect/revocation`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: saved.refresh_token, token_type_hint: 'refresh_token', client_id: account.clientId }),
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  await rm(account.file, { force: true });
  console.log(res?.ok
    ? `${label} belépés: érvénytelenítve és törölve.`
    : `${label} belépés: erről a gépről törölve, de a KRÉTA nem igazolta vissza az érvénytelenítést.`);
}
await rm(DRAFT_FILE, { force: true });
console.log('Kész, nincs mentett belépés ezen a gépen.');
