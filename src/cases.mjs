// Absence justifications (e-ügyintézés, "TMGI" case) and messages to teachers,
// the way the official apps send them. The AI only prepares a draft;
// submit.mjs sends it.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { day, fold } from './data.mjs';

export const DRAFT_FILE = join(homedir(), '.config', 'kreta-mcp', 'draft.json');
const DRAFT_MAX_AGE = 24 * 3600_000;

/** Document type KRÉTA wants for the kinds that need a file. */
const DOCUMENT = { ORVOSI: 36, HIVATALOS_TAVOLLET: 39, SZOLGALTATOI: 40, KIKERO: 41 };
export const needsFile = (code) => Object.hasOwn(DOCUMENT, code);

const STATE = {
  UJ: 'feldolgozásra vár', FOLYAMATBAN: 'folyamatban', ELFOGADVA: 'elfogadva',
  ELFOGADVA_MODOSITASSAL: 'elfogadva módosítással', ELUTASITVA: 'elutasítva', LEZART: 'lezárva',
};
const state = (s) => (s?.kod?.startsWith('HIANYPOTLAS') ? 'hiánypótlás szükséges' : STATE[s?.kod] ?? s?.nev ?? null);

/** No reasons, documents or names: only what is needed to follow a case. */
export function caseSummary(c) {
  const decision = c.hatarozatLista?.at(-1);
  return {
    kind: c.tipus?.nev ?? null,
    justification: c.igazolasTipus?.nev ?? null,
    from: c.igazoltTavolletKezdeteDatum?.slice(0, 10) ?? null,
    to: c.igazoltTavolletVegeDatum?.slice(0, 10) ?? null,
    sent: day(c.bekuldesDatum),
    state: state(c.statusz),
    decision: decision ? { result: decision.dontes?.nev ?? null, date: day(decision.hatarozatDatum) } : null,
  };
}

export function justificationBody({ child, caseType, type, draft, mandatory, others = [] }) {
  return {
    tanuloCsaladiNev: child.vezetekNev,
    tanuloKeresztNev: child.keresztNev,
    tanuloOktatasiAzonosito: child.oktatasiAzonosito == null ? null : String(child.oktatasiAzonosito),
    tanuloOsztaly: child.osztaly,
    tipus: caseType,
    igazolasTipus: type,
    tipusKod: 'TMGI',
    igazoltTavolletKezdeteDatum: draft.from,
    igazoltTavolletVegeDatum: draft.to,
    indoklas: draft.reason,
    kerelemKotelezoDokumentumLista: mandatory ? [{
      fajlNev: mandatory.name,
      fajl: { ideiglenesFajlAzonosito: mandatory.id },
      tipus: { azonosito: String(DOCUMENT[type.kod]), rovidNev: type.rovidNev, nev: type.nev, leiras: type.leiras },
    }] : [],
    csatolmanyok: others.map((f) => ({ fajlNev: f.name, fajl: { ideiglenesFajlAzonosito: f.id } })),
  };
}

/** Teachers whose name has every word of [wanted]; accents don't matter. */
export function findTeachers(teachers, wanted) {
  const words = fold(wanted).split(/\s+/).filter(Boolean);
  return words.length ? teachers.filter((t) => words.every((w) => fold(t.nev).includes(w))) : [];
}

export const messageBody = ({ teacher, type, draft }) => ({
  targy: draft.subject,
  szoveg: draft.text,
  elozoUzenetAzonosito: null,
  cimzettLista: [{ azonosito: teacher.kretaAzonosito, kretaAzonosito: teacher.kretaAzonosito, nev: teacher.nev, tipus: type }],
  csatolmanyok: [],
});

export const UNCERTAIN = 'Nem biztos, hogy megérkezett. Nézd meg a KRÉTA-ban az ügyeket vagy az elküldött üzeneteket, mielőtt újra elküldöd!';

/** null = accepted. sent: false = surely refused, so it may be sent again. */
export function submitError(status, body) {
  if (status == null) return { text: UNCERTAIN, sent: true };
  let json;
  try { json = JSON.parse(body); } catch { /* not JSON */ }
  const message = json?.uzenet ?? json?.Message ?? json?.message;
  const refused = status >= 300 || json?.hibakod != null;
  if (refused) {
    const text = typeof message === 'string' && message ? message : `A KRÉTA hibát adott (${json?.hibakod ?? status}).`;
    // After a 5xx the case may still have been saved.
    return status >= 500 ? { text: `${text} ${UNCERTAIN}`, sent: true } : { text, sent: false };
  }
  return body?.trim() && json === undefined ? { text: UNCERTAIN, sent: true } : null;
}

export async function saveDraft(draft, file = DRAFT_FILE) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  await writeFile(file, JSON.stringify({ ...draft, savedAt: Date.now() }), { mode: 0o600 });
}

export async function loadDraft(file = DRAFT_FILE) {
  const draft = await readFile(file, 'utf8').then(JSON.parse, () => null);
  return draft && Date.now() - draft.savedAt < DRAFT_MAX_AGE ? draft : null;
}

export const dropDraft = (file = DRAFT_FILE) => rm(file, { force: true });
