#!/usr/bin/env node
// The only program here that sends anything to the school. A person runs it,
// reads the summary and types the word; the MCP server never imports it.
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename } from 'node:path';
import { createInterface } from 'node:readline';
import { dropDraft, justificationBody, loadDraft, needsFile, saveDraft, submitError, UNCERTAIN } from './cases.mjs';
import { config, Kreta } from './kreta.mjs';

const MAX_FILE = 10 * 1024 * 1024;
const WORD = 'KÜLDÉS';
// Control characters could hide a part of the summary in the terminal.
const clean = (s) => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ');

const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
const ask = async (question) => {
  process.stdout.write(question);
  return ((await lines.next()).value ?? '').trim();
};

async function main() {
  const kreta = new Kreta(config({ ...process.env, KRETA_ACCOUNT: 'parent' }));
  const draft = await loadDraft();
  if (!draft) throw new Error('Nincs előkészített igazolás (vagy régebbi egy napnál). Kérd meg előbb az AI-t, hogy készítse elő.');
  if (draft.mode !== kreta.cfg.mode) throw new Error(`Ez a vázlat a másik (${draft.mode === 'fake' ? 'kamu' : 'éles'}) módban készült.`);

  const [types, caseTypes, child, cases] = await Promise.all([
    kreta.admin('justificationTypes'), kreta.admin('caseTypes'), kreta.admin('child'), kreta.admin('cases'),
  ]);
  const type = types.find((t) => t.kod === draft.typeCode);
  const caseType = caseTypes.find((t) => t.kod === 'TMGI');
  if (!type || !caseType) throw new Error('Ennél az iskolánál nem érhető el ez az igazolás.');

  console.log(`\nIGAZOLÁS BEKÜLDÉSE ${kreta.cfg.mode === 'fake' ? '(KAMU KRÉTA, próba)' : 'AZ ISKOLÁNAK'}\n`);
  console.log(`  Tanuló:   ${clean(`${child.vezetekNev} ${child.keresztNev}`)} (${clean(child.osztaly)})`);
  console.log(`  Típus:    ${clean(type.nev)}`);
  console.log(`  Időszak:  ${draft.from} és ${draft.to} között, a két szélső nap is beleértve`);
  console.log(`  Indoklás: ${clean(draft.reason) || '(nincs)'}\n`);
  if (cases.some((c) => c.igazoltTavolletKezdeteDatum?.slice(0, 10) <= draft.to && c.igazoltTavolletVegeDatum?.slice(0, 10) >= draft.from)) {
    console.log('  FIGYELEM: erre az időszakra már van folyamatban lévő igazolás!\n');
  }

  let file = null;
  if (needsFile(type.kod)) {
    const path = (await ask('Ehhez kötelező fájlt csatolni. A fájl teljes útvonala: ')).replace(/^(['"])(.*)\1$/, '$2').replace(/^~(?=\/)/, homedir());
    const bytes = await readFile(path).catch(() => { throw new Error('Nem található ez a fájl. Nem küldtem el semmit.'); });
    if (!bytes.length || bytes.length > MAX_FILE) throw new Error('A fájl üres vagy nagyobb 10 MB-nál. Nem küldtem el semmit.');
    file = { name: basename(path), bytes };
    console.log(`  Csatolmány: ${clean(file.name)} (${Math.ceil(bytes.length / 1024)} kB)\n`);
  }

  console.log('Ezt a szülő küldi be a saját nevében. Ellenőrizd, hogy minden igaz-e.');
  if (await ask(`Beküldéshez írd be, hogy ${WORD} (bármi más: mégsem): `) !== WORD) {
    console.log('Nem küldtem el semmit.');
    return;
  }
  const mandatory = file && { name: file.name, id: await kreta.upload(file.name, file.bytes) };
  // Dropped before sending, so the same draft can never go out twice.
  await dropDraft();
  const res = await kreta.submitCase(justificationBody({ child, caseType, type, draft, mandatory }));
  const error = submitError(res?.status, res?.body);
  if (!error) return console.log('Kész, a KRÉTA átvette az igazolást. Az iskola fogja elbírálni.');
  if (!error.sent) await saveDraft(draft);
  throw new Error(error.text === UNCERTAIN ? error.text : `Nem sikerült: ${error.text}`);
}

try {
  await main();
} catch (e) {
  console.error(`\n${e.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
}
