// Turns raw KRÉTA answers into small records. Teacher names, ids and personal
// data are left out on purpose: the AI does not need them.
const ZONE = 'Europe/Budapest';
const dayFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONE, dateStyle: 'short' });
const timeFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONE, timeStyle: 'short' });
const weekdayFmt = new Intl.DateTimeFormat('hu-HU', { timeZone: 'UTC', weekday: 'long' });

export const day = (iso) => (iso ? dayFmt.format(new Date(iso)) : null);
export const time = (iso) => (iso ? timeFmt.format(new Date(iso)) : null);
export const today = () => dayFmt.format(new Date());
export const weekday = (d) => (d ? weekdayFmt.format(new Date(`${d}T12:00:00Z`)) : null);

export function addDays(d, n) {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** Midnight in Hungary on day [d], as the UTC instant KRÉTA expects. */
export function midnight(d) {
  for (const offset of ['+02:00', '+01:00']) {
    const t = new Date(`${d}T00:00:00${offset}`);
    if (day(t) === d && time(t) === '00:00') return t.toISOString();
  }
  throw new Error(`Hibás dátum: ${d}`);
}

export function plain(html) {
  return (html ?? '')
    .replace(/<\s*(br|\/p|\/div|\/li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();
}

const label = (c) => c?.Leiras || c?.Nev || null;
export const fold = (s) => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const matches = (subject, wanted) => !wanted || fold(subject).includes(fold(wanted));

const PERIOD = { evkozi_jegy_ertekeles: 'évközi', felevi_jegy_ertekeles: 'félévi', evvegi_jegy_ertekeles: 'év végi' };

export const grade = (g) => ({
  date: day(g.KeszitesDatuma),
  subject: g.Tantargy?.Nev ?? null,
  value: g.SzamErtek || null,
  text: g.SzovegesErtek || null,
  percentage: g.ErtekFajta?.Uid === '3,Szazalekos',
  weight: g.SulySzazalekErteke ?? 0,
  topic: g.Tema || null,
  mode: label(g.Mod),
  period: PERIOD[g.Tipus?.Nev] ?? g.Tipus?.Nev ?? null,
});

/** School calendar entries (holiday, event) come mixed in with the lessons. */
export const isEvent = (l) => l.Tipus?.Nev === 'TanevRendjeEsemeny';

export const lesson = (l) => ({
  date: day(l.Datum),
  number: l.Oraszam ?? null,
  start: time(l.KezdetIdopont),
  end: time(l.VegIdopont),
  subject: l.Tantargy?.Nev ?? l.Nev ?? null,
  room: l.TeremNeve || null,
  topic: l.Tema || null,
  cancelled: l.Allapot?.Nev === 'Elmaradt',
  substituted: Boolean(l.HelyettesTanarNeve),
  hasHomework: Boolean(l.HaziFeladatUid),
  hasExam: Boolean(l.BejelentettSzamonkeresUid),
});

export const homework = (h) => ({
  subject: h.Tantargy?.Nev ?? h.TantargyNeve ?? null,
  assigned: day(h.FeladasDatuma),
  due: day(h.HataridoDatuma),
  dueWeekday: weekday(day(h.HataridoDatuma)),
  text: plain(h.Szoveg),
  attachments: (h.Csatolmanyok ?? []).map((c) => c.Nev),
});

export const exam = (e) => ({
  date: day(e.Datum),
  weekday: weekday(day(e.Datum)),
  lesson: e.OrarendiOraOraszama ?? null,
  subject: e.Tantargy?.Nev ?? e.TantargyNeve ?? null,
  topic: e.Temaja || null,
  mode: label(e.Modja),
});

const STATE = { Igazolt: 'igazolt', Igazolando: 'igazolandó', Igazolatlan: 'igazolatlan' };
export const absence = (a) => ({
  date: day(a.Datum),
  lesson: a.Ora?.Oraszam ?? null,
  subject: a.Tantargy?.Nev ?? null,
  state: STATE[a.IgazolasAllapota] ?? a.IgazolasAllapota ?? null,
  lateMinutes: a.KesesPercben || 0,
});

export const note = (n) => ({ date: day(n.Datum), title: n.Cim || null, text: plain(n.Tartalom) });

// ---------------------------------------------------------------- averages

/** Only 1-5 grades given during the year, with a weight, count. */
const counts = (g) => g.period === 'évközi' && !g.percentage && g.weight > 0 && g.value >= 1 && g.value <= 5;
const round = (n) => Math.round(n * 100) / 100;

function totals(grades) {
  let sum = 0;
  let weight = 0;
  for (const g of grades) {
    sum += g.value * g.weight;
    weight += g.weight;
  }
  return { sum, weight };
}

export function averages(grades) {
  const bySubject = Map.groupBy(grades.filter(counts), (g) => g.subject);
  return [...bySubject].map(([subject, list]) => {
    const { sum, weight } = totals(list);
    return { subject, average: round(sum / weight), gradeCount: list.length };
  }).sort((a, b) => a.average - b.average);
}

/** How many new grades of each value lift the average to [target]. */
export function plan(grades, { target, weight = 100, whatIf = [] }) {
  const used = grades.filter(counts);
  const now = totals([...used, ...whatIf]);
  const reach = {};
  for (let value = 5; value >= 1; value--) {
    reach[value] = null;
    for (let n = 0; n <= 30; n++) {
      const w = now.weight + n * weight;
      if (w > 0 && (now.sum + n * value * weight) / w >= target - 1e-9) {
        reach[value] = n;
        break;
      }
    }
  }
  const before = totals(used);
  return {
    currentAverage: before.weight ? round(before.sum / before.weight) : null,
    averageWithWhatIf: whatIf.length ? round(now.sum / now.weight) : undefined,
    target,
    newGradeWeight: weight,
    gradesNeeded: reach,
  };
}
