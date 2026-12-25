// KRÉTA access. The only write-like request in here is the token exchange:
// data can only be read, and only from the paths listed in PATHS.
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const BASE = '/ellenorzo/V3/Sajat/';
export const PATHS = {
  grades: BASE + 'Ertekelesek',
  timetable: BASE + 'OrarendElemek',
  homework: BASE + 'HaziFeladatok',
  exams: BASE + 'BejelentettSzamonkeresek',
  absences: BASE + 'Mulasztasok',
  notes: BASE + 'Feljegyzesek',
};

export const IDP = 'https://idp.e-kreta.hu';
const tokenFile = (name) => join(homedir(), '.config', 'kreta-mcp', name);
// The official apps' ids: KRÉTA has no public client registration.
export const ACCOUNTS = {
  student: {
    role: 'Tanulo',
    clientId: 'kreta-ellenorzo-student-mobile-ios',
    redirectUri: 'https://mobil.e-kreta.hu/ellenorzo-student/prod/oauthredirect',
    file: tokenFile('live.token.json'),
  },
  parent: {
    role: 'Gondviselo',
    clientId: 'kreta-ellenorzo-guardian-mobile-android',
    redirectUri: 'https://mobil.e-kreta.hu/ellenorzo-guardian/prod/oauthredirect',
    file: tokenFile('parent.token.json'),
  },
};

const TIMEOUT = 30_000;
const LOGIN_AGAIN = 'Lejárt vagy érvénytelen a KRÉTA-belépés. Lépj be újra a kreta-mcp mappában: npm run login (szülőként: npm run login:parent).';

export function config(env = process.env) {
  if (env.KRETA_MODE !== 'fake') {
    const account = env.KRETA_ACCOUNT ?? 'student';
    if (!Object.hasOwn(ACCOUNTS, account)) throw new Error('A KRETA_ACCOUNT értéke student vagy parent lehet.');
    return { mode: 'live', account };
  }
  const host = env.KRETA_FAKE_HOST ?? 'http://127.0.0.1:8765';
  if (!['127.0.0.1', 'localhost'].includes(new URL(host).hostname)) {
    throw new Error('A kamu szerver csak ezen a gépen futhat (127.0.0.1).');
  }
  return { mode: 'fake', host };
}

export function claims(jwt) {
  return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
}

/** Host of the school. The code comes from the token, so it is checked. */
export function schoolHost(institute) {
  if (!/^[a-z0-9-]+$/i.test(institute ?? '')) throw new Error('Érvénytelen intézménykód.');
  return `https://${institute}.e-kreta.hu`;
}

export async function requestToken(idp, form) {
  const res = await fetch(`${idp}/connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const body = await res.json().catch(() => ({}));
  if (body.error === 'invalid_grant') throw new Error(LOGIN_AGAIN);
  if (!res.ok || !body.access_token) throw new Error(`Nem sikerült a belépés (HTTP ${res.status}).`);
  return body;
}

export async function saveTokens(tokens, file) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify({ access_token: tokens.access_token, refresh_token: tokens.refresh_token }), { mode: 0o600 });
  await rename(tmp, file);
}

async function loadTokens(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('Még nincs belépés. Futtasd a kreta-mcp mappában: npm run login (szülőként: npm run login:parent).');
    throw new Error('Sérült a mentett belépés. Lépj be újra: npm run login');
  }
}

/** KRÉTA rotates refresh tokens, so two running servers must not refresh at once. */
async function withLock(file, fn) {
  const lock = `${file}.lock`;
  for (let i = 0; ; i++) {
    try {
      await mkdir(lock);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const age = await stat(lock).then((s) => Date.now() - s.mtimeMs, () => 0);
      if (age > 2 * TIMEOUT) await rm(lock, { recursive: true, force: true });
      else if (i > 200) throw new Error('Egy másik kreta-mcp épp frissíti a belépést, próbáld újra.');
      else await new Promise((r) => setTimeout(r, 200));
    }
  }
  try {
    return await fn();
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

export class Kreta {
  constructor(cfg = config(), file) {
    this.cfg = cfg;
    this.account = ACCOUNTS[cfg.account ?? 'student'];
    this.tokenFile = file ?? this.account.file;
    this.fakeToken = null;
  }

  async #token() {
    if (this.cfg.mode === 'live') return (await loadTokens(this.tokenFile)).access_token;
    this.fakeToken ??= (await requestToken(this.cfg.host, { grant_type: 'authorization_code', code: 'diak' })).access_token;
    return this.fakeToken;
  }

  async #refresh(rejected) {
    if (this.cfg.mode === 'fake') {
      this.fakeToken = null;
      return this.#token();
    }
    return withLock(this.tokenFile, async () => {
      const saved = await loadTokens(this.tokenFile);
      if (saved.access_token !== rejected) return saved.access_token; // someone else refreshed it
      const fresh = await requestToken(IDP, {
        grant_type: 'refresh_token', refresh_token: saved.refresh_token, client_id: this.account.clientId,
      });
      await saveTokens({ ...fresh, refresh_token: fresh.refresh_token ?? saved.refresh_token }, this.tokenFile);
      return fresh.access_token;
    });
  }

  /** GET one of PATHS; always resolves to a list. */
  async list(what, query = {}) {
    if (!Object.hasOwn(PATHS, what)) throw new Error('Ismeretlen adat.');
    const body = await this.#read(PATHS[what], query);
    if (!Array.isArray(body)) throw new Error('A KRÉTA váratlan választ adott.');
    return body;
  }

  /** One homework with its attachments, which the list leaves out. */
  homework(uid) {
    if (!/^[\w,-]+$/.test(uid)) throw new Error('Érvénytelen azonosító.');
    return this.#read(`${PATHS.homework}/${encodeURIComponent(uid)}`);
  }

  async #read(path, query = {}) {
    try {
      let token = await this.#token();
      const exp = claims(token).exp;
      if (exp && exp * 1000 < Date.now() + 30_000) token = await this.#refresh(token);
      let res = await this.#get(path, query, token);
      if (res.status === 401) res = await this.#get(path, query, await this.#refresh(token));
      if (res.status === 401) throw new Error(LOGIN_AGAIN);
      if (!res.ok) throw new Error(`A KRÉTA hibát adott (HTTP ${res.status}).`);
      return await res.json();
    } catch (e) {
      if (e.name === 'TimeoutError') throw new Error('A KRÉTA nem válaszolt időben.');
      if (e instanceof TypeError && e.message === 'fetch failed') {
        throw new Error(this.cfg.mode === 'fake'
          ? 'Nem fut a kamu szerver. Indítsd el: npm run fake (a kreta-mcp mappában).'
          : 'Nem érhető el a KRÉTA.');
      }
      throw e;
    }
  }

  #get(path, query, token) {
    const host = this.cfg.mode === 'fake' ? this.cfg.host : schoolHost(claims(token)['kreta:institute_code']);
    const url = new URL(host + path);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    return fetch(url, {
      headers: { authorization: `Bearer ${token}`, 'user-agent': 'kreta-mcp/0.1' },
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT),
    });
  }
}
