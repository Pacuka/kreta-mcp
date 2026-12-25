import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fakeKreta } from '../fake/fake-kreta.mjs';
import { submitError } from '../src/cases.mjs';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'kreta-home-'));
const draftFile = join(home, '.config/kreta-mcp/draft.json');
const requests = [];
let fake;
let client;
let env;

before(async () => {
  fake = fakeKreta((line) => requests.push(line));
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
  env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, KRETA_MODE: 'fake', KRETA_ACCOUNT: 'parent', KRETA_FAKE_HOST: `http://127.0.0.1:${fake.address().port}` };
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path('../src/index.mjs')], env }));
});
after(async () => {
  await client?.close();
  fake?.close();
  fake?.closeAllConnections();
  rmSync(home, { recursive: true });
});

const call = async (name, args = {}) => {
  const res = await client.callTool({ name, arguments: args });
  return res.isError ? { error: res.content[0].text } : JSON.parse(res.content[0].text);
};
const submit = (input) => new Promise((resolve) => {
  const p = spawn(process.execPath, [path('../src/submit.mjs')], { env });
  let out = '';
  p.stdout.on('data', (b) => { out += b; });
  p.stderr.on('data', (b) => { out += b; });
  p.on('close', (code) => resolve({ code, out }));
  p.stdin.end(input);
});
const posts = () => requests.filter((r) => r.startsWith('POST /api'));
const mother = { type: 'GONDVISELOI', from: '2026-12-14', to: '2026-12-15', reason: 'Beteg volt.' };

test('cases: state and decision, but no reason or student id', async () => {
  const res = await call('get_cases');
  assert.deepEqual(res.cases[0].decision, { result: 'Elfogadva', date: '2026-09-24' });
  assert.doesNotMatch(JSON.stringify(res), /Titkos|72000000000/);
});

test('the AI can only write a draft, and nothing goes out without the word', async () => {
  assert.equal((await call('prepare_justification')).types.length, 2);
  assert.match((await call('prepare_justification', { type: 'X', from: '2026-12-14' })).error, /Nincs ilyen típus/);
  assert.match((await call('prepare_justification', { ...mother, to: '2026-12-01' })).error, /korábbi/);
  assert.equal((await call('prepare_justification', mother)).sent, false);
  for (const answer of ['', 'igen\n', 'küldés\n']) assert.match((await submit(answer)).out, /Nem ment el semmi/);
  assert.deepEqual(posts(), []);
});

test('the typed word sends it exactly once', async () => {
  const { code, out } = await submit('KÜLDÉS\n');
  assert.equal(code, 0, out);
  assert.match(out, /Kamu Diák \(9\.A\)[\s\S]*Gondviselői igazolás[\s\S]*2026-12-14 és 2026-12-15/);
  const sent = fake.cases.at(-1);
  assert.deepEqual([sent.tipusKod, sent.igazolasTipus.kod, sent.igazoltTavolletKezdeteDatum, sent.igazoltTavolletVegeDatum, sent.indoklas, sent.tanuloOktatasiAzonosito],
    ['TMGI', 'GONDVISELOI', '2026-12-14', '2026-12-15', 'Beteg volt.', '72000000000']);
  assert.equal(existsSync(draftFile), false);
  assert.match((await submit('KÜLDÉS\n')).out, /Nincs előkészített/);
  assert.deepEqual(posts(), ['POST /api/v1/ugy/kerelmek']);
});

test('a medical one needs a file; an overlapping case is pointed out', async () => {
  await call('prepare_justification', { ...mother, type: 'ORVOSI' });
  assert.match((await submit('/nincs/ilyen.jpg\nKÜLDÉS\n')).out, /Nem található/);
  assert.equal(posts().length, 1);
  const file = join(home, 'igazolás.jpg');
  writeFileSync(file, 'kép');
  const { code, out } = await submit(`${file}\nKÜLDÉS\n`);
  assert.equal(code, 0, out);
  assert.match(out, /már van folyamatban lévő igazolás/);
  const [doc] = fake.cases.at(-1).kerelemKotelezoDokumentumLista;
  assert.deepEqual([doc.fajlNev, doc.fajl.ideiglenesFajlAzonosito, doc.tipus.azonosito], ['igazolás.jpg', 'kamu-1', '36']);
});

test('message: right teacher, sent once, only after the word', async () => {
  const text = 'Tisztelt Tanárnő!\nPistike holnap hiányozni fog.';
  const msg = { teacher: 'bela', subject: 'Hiányzás', text };
  assert.match((await call('prepare_message', { ...msg, teacher: 'kamu tanár' })).error, /Több tanár.*Anna.*Béla/);
  assert.match((await call('prepare_message', { ...msg, teacher: 'Cecília' })).error, /Nincs ilyen nevű/);
  assert.match((await call('prepare_message', { ...msg, text: '<b>x</b>' })).error, /nem lehet </);
  const draft = await call('prepare_message', msg);
  assert.deepEqual([draft.sent, draft.to], [false, 'Kamu Tanár Béla']);
  assert.doesNotMatch(JSON.stringify(draft), /2001|71000000000/);
  assert.match((await submit('igen\n')).out, /Nem ment el semmi/);
  assert.equal(fake.messages.length, 0);
  const { code, out } = await submit('KÜLDÉS\n');
  assert.equal(code, 0, out);
  assert.match(out, /Kamu Tanár Béla[\s\S]*Pistike holnap hiányozni fog/);
  assert.match((await submit('KÜLDÉS\n')).out, /Nincs előkészített/);
  assert.equal(fake.messages.length, 1);
  const [sent] = fake.messages;
  assert.deepEqual([sent.targy, sent.szoveg, sent.cimzettLista.length, sent.cimzettLista[0].kretaAzonosito, sent.cimzettLista[0].tipus.kod],
    ['Hiányzás', text, 1, 2001, 'TANAR']);
});

test('answers of KRÉTA: accepted, refused, unsure', () => {
  assert.equal(submitError(200, '{"azonosito":1}'), null);
  assert.equal(submitError(200, ''), null);
  assert.deepEqual(submitError(400, '{"uzenet":"Hibás dátum"}'), { text: 'Hibás dátum', sent: false });
  assert.equal(submitError(null).sent, true);
  assert.equal(submitError(502, 'x').sent, true);
  assert.equal(submitError(200, '<html>').sent, true);
});
