import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { averages, midnight, plain, plan } from '../src/data.mjs';
import { config, Kreta, saveTokens, schoolHost } from '../src/kreta.mjs';

const g = (value, weight = 100, more = {}) => ({ subject: 'A', value, weight, period: 'évközi', percentage: false, ...more });

test('plan: grades needed', () => {
  const p = plan([g(3), g(3)], { target: 3.5, weight: 100 });
  assert.equal(p.currentAverage, 3);
  assert.equal(p.gradesNeeded[5], 1); // 11/3 = 3.67
  assert.equal(p.gradesNeeded[4], 2); // 14/4 = 3.5
  assert.equal(p.gradesNeeded[3], null);
  assert.equal(plan([g(3), g(3)], { target: 3.5, weight: 100, whatIf: [{ value: 1, weight: 200 }] }).averageWithWhatIf, 2);
});

test('half-year, percentage and weightless grades do not count', () => {
  const list = [g(4), g(1, 100, { period: 'félévi' }), g(1, 100, { percentage: true }), g(1, 0)];
  assert.deepEqual(averages(list), [{ subject: 'A', average: 4, gradeCount: 1 }]);
});

test('midnight follows summer and winter time', () => {
  assert.equal(midnight('2026-07-01'), '2026-06-30T22:00:00.000Z');
  assert.equal(midnight('2026-12-25'), '2026-12-24T23:00:00.000Z');
});

test('homework HTML becomes text', () => assert.equal(plain('<p>Egy &amp; <b>két</b></p><p>három</p>'), 'Egy & két\nhárom'));

test('tokens can only go to KRÉTA or this computer', () => {
  assert.throws(() => config({ KRETA_MODE: 'fake', KRETA_FAKE_HOST: 'http://example.com' }));
  assert.throws(() => schoolHost('evil.com/x'));
  assert.equal(schoolHost('kamu'), 'https://kamu.e-kreta.hu');
});

test('student and parent logins are kept apart', () => {
  const student = new Kreta(config({}));
  const parent = new Kreta(config({ KRETA_ACCOUNT: 'parent' }));
  assert.match(student.account.clientId, /student/);
  assert.match(parent.account.clientId, /guardian/);
  assert.notEqual(student.tokenFile, parent.tokenFile);
  assert.throws(() => config({ KRETA_ACCOUNT: 'teacher' }));
});

test('live: parallel calls refresh once, new token is saved privately', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kreta-mcp-'));
  const file = join(dir, 'live.token.json');
  const jwt = (exp) => `x.${Buffer.from(JSON.stringify({ exp, 'kreta:institute_code': 'kamu' })).toString('base64url')}.x`;
  const now = Math.floor(Date.now() / 1000);
  await saveTokens({ access_token: jwt(now - 10), refresh_token: 'old' }, file);
  let refreshes = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (String(url).startsWith('https://idp.e-kreta.hu/')) {
      refreshes++;
      return Response.json({ access_token: jwt(now + 1800), refresh_token: 'new' });
    }
    assert.equal(new URL(url).host, 'kamu.e-kreta.hu');
    return Response.json([]);
  });
  const two = [new Kreta({ mode: 'live' }, file), new Kreta({ mode: 'live' }, file)];
  await Promise.all(two.flatMap((k) => [k.list('grades'), k.list('exams')]));
  assert.equal(refreshes, 1);
  assert.equal(JSON.parse(await readFile(file, 'utf8')).refresh_token, 'new');
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);
  await rm(dir, { recursive: true });
});
