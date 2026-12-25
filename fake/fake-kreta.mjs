#!/usr/bin/env node
// A tiny fake KRÉTA with made-up data, for the tests and for trying things out.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { addDays, midnight, today } from '../src/data.mjs';

const SUBJECTS = ['Matematika', 'Magyar nyelv', 'Történelem', 'Angol nyelv', 'Fizika'];
const TEACHER = 'Kamu Tanár';
const subject = (i) => ({ Uid: `S${i}`, Nev: SUBJECTS[i % 5] });
const day = (n) => midnight(addDays(today(), n));
const jwt = () => `x.${Buffer.from(JSON.stringify({
  exp: Math.floor(Date.now() / 1000) + 1800, role: 'Tanulo', 'kreta:institute_code': 'kamu',
})).toString('base64url')}.x`;

const grades = () => [5, 4, 3, 5, 2, 4, 5, 3, 4, 5, 1, 4].map((value, i) => ({
  Uid: `G${i}`, KeszitesDatuma: day(-3 * i - 1), SzamErtek: value, SzovegesErtek: String(value),
  SulySzazalekErteke: i % 5 ? 100 : 200, ErtekFajta: { Uid: '1,Osztalyzat' }, ErtekeloTanarNeve: TEACHER,
  Tema: 'Kamu téma', Tipus: { Nev: 'evkozi_jegy_ertekeles' }, Tantargy: subject(i), Mod: { Leiras: 'Írásbeli dolgozat' },
}));

function timetable(query) {
  const out = [];
  const last = new Date(query.get('datumIg'));
  for (let t = new Date(query.get('datumTol')); t <= last;) {
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(t);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const start = Date.parse(midnight(date));
    // 2026-10-23 is a holiday: KRÉTA sends an event between the lessons.
    if (date === '2026-10-23') {
      out.push({ Uid: 'EV', Datum: midnight(date), KezdetIdopont: midnight(date), Nev: 'Kamu ünnep', Tipus: { Nev: 'TanevRendjeEsemeny' } });
    } else if (weekday % 6) {
      for (let n = 4; n >= 0; n--) {
        const from = start + (480 + 55 * n) * 60_000;
        out.push({
          Uid: `L${date}-${n}`, Datum: midnight(date), KezdetIdopont: new Date(from).toISOString(),
          VegIdopont: new Date(from + 45 * 60_000).toISOString(), Oraszam: n + 1, TeremNeve: `${101 + n}`,
          Allapot: { Nev: 'Naplozott' }, Tipus: { Nev: 'TanitasiOra' }, Tantargy: subject(n + weekday), TanarNeve: TEACHER,
        });
      }
    }
    t = new Date(midnight(addDays(date, 1)));
  }
  return out;
}

const homework = () => [
  { Uid: 'H1', Tantargy: subject(1), FeladasDatuma: day(0), HataridoDatuma: day(2), RogzitoTanarNeve: TEACHER, Szoveg: '<p>Olvasd el a novellát.</p>' },
  { Uid: 'H2', Tantargy: subject(2), FeladasDatuma: day(0), HataridoDatuma: day(3), RogzitoTanarNeve: TEACHER, Szoveg: 'Töltsd ki a feladatlapot.' },
];

const DATA = {
  Ertekelesek: grades,
  OrarendElemek: timetable,
  HaziFeladatok: homework,
  // Like the real one: attachments come only with the single item.
  'HaziFeladatok/H1': () => ({ ...homework()[0], Csatolmanyok: [] }),
  'HaziFeladatok/H2': () => ({ ...homework()[1], Csatolmanyok: [{ Uid: 'C1', Nev: 'feladatlap.pdf' }] }),
  BejelentettSzamonkeresek: () => [{ Uid: 'E1', Datum: day(4), OrarendiOraOraszama: 2, Tantargy: subject(2), RogzitoTanarNeve: TEACHER, Temaja: 'Kamu témazáró', Modja: { Leiras: 'Írásbeli témazáró dolgozat' } }],
  Mulasztasok: () => [
    { Uid: 'A1', Datum: day(-1), IgazolasAllapota: 'Igazolando', KesesPercben: null, Ora: { Oraszam: 1 }, Tantargy: subject(3), RogzitoTanarNeve: TEACHER },
    { Uid: 'A2', Datum: day(-2), IgazolasAllapota: 'Igazolt', KesesPercben: 10, Ora: { Oraszam: 1 }, Tantargy: subject(0), RogzitoTanarNeve: TEACHER },
  ],
  Feljegyzesek: () => [{ Uid: 'N1', Cim: 'Kamu dicséret', Datum: day(-1), KeszitoTanarNeve: TEACHER, Tartalom: 'Szép munka!' }],
};

const TYPES = [['ORVOSI', 'Orvosi igazolás'], ['GONDVISELOI', 'Gondviselői igazolás']]
  .map(([kod, nev], i) => ({ azonosito: i + 1, kod, nev, leiras: nev, rovidNev: nev }));
const TMGI = { azonosito: 1, kod: 'TMGI', nev: 'Tanulói mulasztás igazolása' };

export function fakeKreta(onRequest = () => {}) {
  const messages = [];
  const cases = [{
    azonosito: 901, tipus: TMGI, igazolasTipus: TYPES[1], igazoltTavolletKezdeteDatum: '2026-09-22', igazoltTavolletVegeDatum: '2026-09-22',
    indoklas: 'Titkos indok', bekuldesDatum: '2026-09-23T06:00:00Z', tanuloOktatasiAzonosito: '72000000000', statusz: { kod: 'ELFOGADVA' },
    hatarozatLista: [{ dontes: { nev: 'Elfogadva' }, hatarozatDatum: '2026-09-24T10:00:00Z' }],
  }];
  const ADMIN = {
    'adatszotarak/tmgiigazolastipusok': () => TYPES,
    'adatszotarak/kerelemtipusok': () => [TMGI],
    'kreta/gyerekemadatok': () => ({ vezetekNev: 'Kamu', keresztNev: 'Diák', oktatasiAzonosito: 72000000000, osztaly: '9.A' }),
    'adatszotarak/cimzetttipusok': () => [{ azonosito: 9, kod: 'TANAR', nev: 'Tanár', rovidNev: 'Tanár', leiras: 'Tanár' }],
    'kommunikacio/cimezhetotipusok': () => [{ azonosito: 1, kod: 'TANAROK' }],
    'kommunikacio/uzenetek/kuldhetok/korlat': () => ({ isKuldhetoUzenetekSzamaKorlatozvaVan: false, kuldhetoUzenetekSzamaMegMa: 0 }),
    'kreta/alkalmazottak/tanar': () => ['Kamu Tanár Anna', 'Kamu Tanár Béla'].map((nev, i) => ({ kretaAzonosito: 2000 + i, nev, oktatasiAzonosito: '71000000000' })),
    'ugy/kerelmek': (query) => cases.filter((c) => query.get('isLezartakIs') || c.statusz.kod === 'UJ'),
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    onRequest(`${req.method} ${url.pathname}`);
    const send = (status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (req.method === 'POST' && url.pathname === '/connect/token') {
      return send(200, { access_token: jwt(), refresh_token: 'kamu-refresh', expires_in: 1800 });
    }
    if (req.method === 'POST' && req.headers.authorization && url.pathname.startsWith('/api/v1/')) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c)).on('end', () => {
        const body = Buffer.concat(chunks);
        if (url.pathname.endsWith('/ideiglenesfajlok')) return send(200, { fajlAzonosito: 'kamu-1' });
        if (url.pathname.endsWith('/kommunikacio/uzenetek')) {
          messages.push(JSON.parse(body));
          return res.writeHead(200).end();
        }
        if (!url.pathname.endsWith('/ugy/kerelmek')) return send(404, {});
        const entry = { ...JSON.parse(body), azonosito: 902 + cases.length, statusz: { kod: 'UJ' }, bekuldesDatum: new Date().toISOString() };
        cases.push(entry);
        return send(200, { azonosito: entry.azonosito });
      });
      return undefined;
    }
    const caseId = url.pathname.match(/^\/api\/v1\/ugy\/kerelmek\/(\d+)$/)?.[1];
    if (caseId) return send(200, cases.find((c) => String(c.azonosito) === caseId) ?? {});
    const make = ADMIN[url.pathname.replace('/api/v1/', '')] ?? DATA[url.pathname.replace('/ellenorzo/V3/Sajat/', '')];
    if (req.method !== 'GET' || !make) return send(404, {});
    if (!req.headers.authorization) return send(401, {});
    return send(200, make(url.searchParams));
  });
  server.cases = cases;
  server.messages = messages;
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fakeKreta(console.log).listen(8765, '127.0.0.1', () => console.log('Kamu KRÉTA: http://127.0.0.1:8765 (leállítás: Ctrl+C)'));
}
