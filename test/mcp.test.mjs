import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fakeKreta } from '../fake/fake-kreta.mjs';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const requests = [];
let fake;
let client;

const connect = async (host) => {
  const c = new Client({ name: 'test', version: '1.0.0' });
  await c.connect(new StdioClientTransport({
    command: process.execPath, args: [path('../src/index.mjs')], env: { KRETA_MODE: 'fake', KRETA_FAKE_HOST: host },
  }));
  return c;
};
const raw = (name, args = {}) => client.callTool({ name, arguments: args });
const call = async (name, args) => {
  const res = await raw(name, args);
  assert.ok(!res.isError, res.content[0].text);
  return JSON.parse(res.content[0].text);
};

before(async () => {
  fake = fakeKreta((line) => requests.push(line));
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
  client = await connect(`http://127.0.0.1:${fake.address().port}`);
});
after(async () => {
  await client?.close();
  fake?.close();
  fake?.closeAllConnections();
});

test('every tool is marked read-only and answers', async () => {
  const { tools } = await client.listTools();
  assert.equal(tools.length, 8);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true);
    const res = await call(t.name, t.name === 'plan_grade' ? { subject: 'matematika', target: 4.5 } : {});
    assert.equal(res.testData, true);
  }
});

test('no teacher names, tokens or ids reach the AI', async () => {
  for (const name of ['get_grades', 'get_timetable', 'get_homework', 'get_exams', 'get_absences', 'get_notes']) {
    const text = JSON.stringify(await call(name));
    assert.doesNotMatch(text, /Kamu Tanár|kamu-refresh|eyJ|Uid/, name);
  }
});

test('averages use the weights, plan_grade agrees', async () => {
  const { grades } = await call('get_grades', { subject: 'matematika' });
  const weight = grades.reduce((n, g) => n + g.weight, 0);
  const expected = Math.round(grades.reduce((n, g) => n + g.value * g.weight, 0) / weight * 100) / 100;
  const { averages: [math] } = await call('get_averages', { subject: 'MATEM' });
  assert.equal(math.average, expected);
  assert.equal((await call('plan_grade', { subject: 'matematika', target: 4 })).currentAverage, expected);
});

test('timetable: only the asked days, lessons in order at 08:00', async () => {
  const { days } = await call('get_timetable', { from: '2026-10-19', to: '2026-11-01' }); // clocks change on 10-25
  assert.equal(days.length, 10);
  assert.equal(days[0].date, '2026-10-19');
  assert.equal(days[0].weekday, 'hétfő');
  assert.equal(days.at(-1).date, '2026-10-30');
  const holiday = days.find((d) => d.date === '2026-10-23');
  assert.deepEqual([holiday.events, holiday.lessons], [['Kamu ünnep'], []]);
  for (const d of days.filter((x) => x !== holiday)) {
    assert.equal(d.lessons.length, 5);
    assert.equal(d.lessons[0].start, '08:00');
  }
  assert.equal((await raw('get_timetable', { from: '2026-01-01', to: '2026-12-31' })).isError, true);
});

test('homework comes with its attachments', async () => {
  const { homework } = await call('get_homework', { subject: 'tortenelem' });
  assert.deepEqual(homework[0].attachments, ['feladatlap.pdf']);
});

test('absences are summed', async () => {
  const { totals } = await call('get_absences');
  assert.deepEqual(totals, { missedLessons: 1, perState: { igazolandó: 1 }, lateCount: 1, lateMinutes: 10 });
});

test('unknown subject and stopped server give a clear message', async () => {
  assert.match((await raw('plan_grade', { subject: 'xyz', target: 4 })).content[0].text, /Nincs jegy/);
  const lost = await connect('http://127.0.0.1:1');
  const res = await lost.callTool({ name: 'get_exams', arguments: {} });
  await lost.close();
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /Nem fut a kamu szerver/);
});

test('nothing was written: only GETs besides the login', () => {
  assert.ok(requests.length > 5);
  for (const r of requests) assert.match(r, /^GET \/ellenorzo\/V3\/Sajat\/|^POST \/connect\/token$/);
});
