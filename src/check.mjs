#!/usr/bin/env node
// Live read-only check: prints only counts and field names, never the data.
import { addDays, midnight, today } from './data.mjs';
import { config, Kreta } from './kreta.mjs';

const kreta = new Kreta(config());
const from = today();
const queries = {
  grades: {},
  timetable: { datumTol: midnight(addDays(from, -14)), datumIg: midnight(addDays(from, -8)) },
  homework: { datumTol: addDays(from, -30) },
  exams: {}, absences: {}, notes: {},
};
if (kreta.cfg.account === 'parent') {
  for (const what of ['cases', 'justificationTypes', 'caseTypes']) {
    await kreta.admin(what).then((l) => console.log(what, 'OK', l.length), (e) => console.log(what, 'HIBA', e.message));
  }
}
for (const [what, query] of Object.entries(queries)) {
  try {
    const list = await kreta.list(what, query);
    console.log(what, 'OK', list.length, Object.keys(list[0] ?? {}).join(','));
  } catch (e) {
    console.log(what, 'HIBA', e.message);
  }
}
