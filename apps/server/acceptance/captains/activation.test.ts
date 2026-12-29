// S-016, AC-5 and AC-7 to AC-9: a captain comes into being once, and only when nothing is missing.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  type Application,
  acceptPapers,
  activate,
  dayFromNow,
  decide,
  everythingIn,
  fadi,
  good,
  linesOf,
  office,
  openApplication,
  paperOf,
  photograph,
  prepare,
  readApplication,
  reject,
  sendPicture,
  step,
} from '@nawaina/test-environment/captains';
import { ask, codeFor, enter } from '@nawaina/test-environment/phones';
import type { Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice, withoutLine } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

const captainsWith = (number: string) =>
  nawaina.query<{ id: string }>('select id from captains where number = $1', [number]);
/** Past the server: the database is asked to activate by itself. */
const byHand = ({ id }: Application) =>
  nawaina.query(
    `update applications set state = 'activated', phone = null, first_name = null, last_name = null,
       model = null, colour = null, plate = null, decided_by = $2, decided_at = now() where id = $1`,
    [id, reviewer.id],
  );
const pictures = async (id: string, kind: string) =>
  (
    await nawaina.query(
      `select 1 from document_pictures p join documents d on d.id = p.document_id
       where d.kind = $2 and (d.application_id = $1 or d.captain_id = (select captain_id from applications where id = $1))`,
      [id, kind],
    )
  ).length;

test('the new captain signs in to the app that exists, and starts to work', async () => {
  const about = fadi();
  const ready = await prepare(nawaina, reviewer, about);
  good(await activate(nawaina, reviewer, ready));
  const session = await enter(
    nawaina,
    about.number,
    await codeFor(nawaina, about.number, 'captain'),
    'captain',
  );
  expect(session.body.person).toMatchObject({ firstName: 'فادي', lastName: 'سلوم' });
  const token = String(session.body.token);
  expect((await ask(nawaina, 'POST', 'captain/work', { token, body: { atWork: true } })).status).toBeLessThan(
    300,
  );
  // The papers and the portrait went with them, and the application keeps nothing of its own.
  const [captain] = await captainsWith(about.number);
  const papers = await nawaina.query<{ kind: string }>('select kind from documents where captain_id = $1', [
    captain?.id,
  ]);
  expect(papers.map(({ kind }) => kind)).toEqual(
    expect.arrayContaining(ready.papers.map(({ kind }) => kind)),
  );
  expect(await nawaina.query('select 1 from photos where captain_id = $1', [captain?.id])).toHaveLength(1);
  const [row] = await nawaina.query('select * from applications where id = $1', [ready.id]);
  expect(JSON.stringify(row)).not.toMatch(
    new RegExp(`فادي|سلوم|${about.number.slice(1)}|${about.car.plate}`),
  );
  const page = good(await office(nawaina, reviewer, 'GET', `captains/${captain?.id}`));
  expect(page).toMatchObject({ name: 'فادي سلوم', activatedBy: 'جمال', plate: about.car.plate });
});

test('AC-5 a criminal record that was read and returned is enough, and no picture exists', async () => {
  const ready = await prepare(nawaina, reviewer);
  expect(await pictures(ready.id, 'criminalRecord')).toBe(0);
  good(await activate(nawaina, reviewer, ready));
  expect((await linesOf(nawaina)).some(({ action }) => action === 'criminal_record_read')).toBe(true);
});

test('AC-7 with one missing step the server and the database refuse the activation', async () => {
  const issued = await dayFromNow(nawaina, -10);
  const everything = async (id: string) => {
    await acceptPapers(nawaina, reviewer, await readApplication(nawaina, reviewer, id));
    good(await step(nawaina, reviewer, id, 'face', { isDone: true }));
    good(await step(nawaina, reviewer, id, 'car', { isDone: true }));
    await photograph(nawaina, reviewer, id, 'agreement');
    good(await step(nawaina, reviewer, id, 'criminal-record', { date: issued }));
  };
  const steps: Record<string, (id: string) => Promise<unknown>> = {
    'a paper that was never accepted': async (id) => {
      const now = await readApplication(nawaina, reviewer, id);
      await acceptPapers(
        nawaina,
        reviewer,
        now,
        now.papers.map(({ kind }) => kind).filter((kind) => !['criminalRecord', 'insurance'].includes(kind)),
      );
      await photograph(nawaina, reviewer, id, 'insurance');
    },
    face: async (id) => {
      await acceptPapers(nawaina, reviewer, await readApplication(nawaina, reviewer, id));
      good(await step(nawaina, reviewer, id, 'criminal-record', { date: issued }));
    },
    car: async (id) => {
      await acceptPapers(nawaina, reviewer, await readApplication(nawaina, reviewer, id));
      good(await step(nawaina, reviewer, id, 'face', { isDone: true }));
      good(await step(nawaina, reviewer, id, 'criminal-record', { date: issued }));
    },
    agreement: async (id) => {
      await acceptPapers(nawaina, reviewer, await readApplication(nawaina, reviewer, id));
      good(await step(nawaina, reviewer, id, 'face', { isDone: true }));
      good(await step(nawaina, reviewer, id, 'car', { isDone: true }));
      good(await step(nawaina, reviewer, id, 'criminal-record', { date: issued }));
    },
    // The next two lack nothing else, so that only this one check can refuse them.
    'the face alone': async (id) => {
      await everything(id);
      const at = new Date(Date.now() + 26 * 3_600_000).toISOString();
      good(await step(nawaina, reviewer, id, 'interview', { at, note: null }));
    },
    'the car alone': async (id) => {
      await everything(id);
      good(await step(nawaina, reviewer, id, 'car', { isDone: false }));
    },
    'the criminal record': async (id) => {
      await acceptPapers(nawaina, reviewer, await readApplication(nawaina, reviewer, id));
      good(await step(nawaina, reviewer, id, 'face', { isDone: true }));
      good(await step(nawaina, reviewer, id, 'car', { isDone: true }));
      await photograph(nawaina, reviewer, id, 'agreement');
    },
  };
  for (const [missing, prepareOthers] of Object.entries(steps)) {
    const { id, about } = await openApplication(nawaina, reviewer);
    await prepareOthers(id);
    const now = await readApplication(nawaina, reviewer, id);
    expect((await activate(nawaina, reviewer, now)).status, missing).toBe(409);
    await expect(byHand(now), missing).rejects.toThrow('transition_refused');
    expect(await captainsWith(about.number), missing).toEqual([]);
  }
});

test('AC-7 a paper that ended after it was accepted stops the activation, and is named', async () => {
  const ready = await prepare(nawaina, reviewer);
  await nawaina.query(
    `update documents set printed_date = $2 where application_id = $1 and kind = 'insurance'`,
    [ready.id, await dayFromNow(nawaina, -1)],
  );
  expect(await activate(nawaina, reviewer, ready)).toMatchObject({ body: { code: 'date_not_valid' } });
  await expect(byHand(ready)).rejects.toThrow('transition_refused');
  const now = await readApplication(nawaina, reviewer, ready.id);
  expect(paperOf(now, 'insurance')).toMatchObject({ isValid: false });
  // Sent back, photographed again and accepted, it goes on.
  good(await decide(nawaina, reviewer, paperOf(now, 'insurance'), { reason: 'الوثيقة منتهية' }));
  const again = await acceptPapers(nawaina, reviewer, now, ['insurance']);
  expect((await activate(nawaina, reviewer, again)).status).toBeLessThan(300);
});

test('AC-7 the steps go in their order, and a new time asks for the face again and for nothing else', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const at = new Date(Date.now() + 26 * 3_600_000).toISOString();
  for (const [what, body] of [
    ['interview', { at, note: null }],
    ['face', { isDone: true }],
    ['car', { isDone: true }],
  ] as const) {
    expect((await step(nawaina, reviewer, id, what, body)).status, what).toBe(409);
  }
  expect((await sendPicture(nawaina, reviewer, id, 'agreement')).status).toBe(409);
  await acceptPapers(nawaina, reviewer, await readApplication(nawaina, reviewer, id));
  good(await step(nawaina, reviewer, id, 'interview', { at, note: 'أصلح الحزام الخلفي' }));
  good(await step(nawaina, reviewer, id, 'face', { isDone: true }));
  good(await step(nawaina, reviewer, id, 'car', { isDone: true }));
  const moved = good(await step(nawaina, reviewer, id, 'interview', { at, note: null }));
  expect(moved).toMatchObject({ face: null, car: { model: 'كيا ريو 2012' }, carCheck: { by: 'جمال' } });
});

test('AC-8 of «فعّل» and «ارفض» at the same moment one wins, and the other reads that something changed', async () => {
  for (let round = 0; round < 6; round += 1) {
    const ready = await prepare(nawaina, reviewer);
    const [yes, no] = await Promise.all([
      activate(nawaina, reviewer, ready),
      reject(nawaina, reviewer, ready),
    ]);
    expect([yes.status < 300, no.status < 300].sort()).toEqual([false, true]);
    const loser = yes.status < 300 ? no : yes;
    expect(loser).toMatchObject({ status: 409, body: { code: 'application_changed' } });
    const now = await readApplication(nawaina, reviewer, ready.id);
    expect(now.state).toBe(yes.status < 300 ? 'activated' : 'rejected');
    expect(await captainsWith(ready.about.number)).toHaveLength(yes.status < 300 ? 1 : 0);
  }
});

test('AC-8 fifty times «فعّل» make one captain', async () => {
  const ready = await prepare(nawaina, reviewer);
  const key = randomUUID();
  const answers = await Promise.all(
    Array.from({ length: 50 }, (_, at) => activate(nawaina, reviewer, ready, at % 2 ? key : undefined)),
  );
  // The repeats of one request get its answer. Of all the others at most one has done anything.
  expect(answers.filter(({ status }) => status >= 500)).toEqual([]);
  expect(answers.some(({ status }) => status < 300)).toBe(true);
  expect(await captainsWith(ready.about.number)).toHaveLength(1);
  const lines = (await linesOf(nawaina)).filter(
    ({ action, subject }) => action === 'application_activated' && subject === ready.id,
  );
  expect(lines).toHaveLength(1);
});

test('AC-9 the picture of the criminal record goes with the decision, and who saw it, when and its date stay', async () => {
  const issued = await dayFromNow(nawaina, -10);
  for (const decision of [activate, reject] as const) {
    const ready = await prepare(nawaina, reviewer, fadi(), { withPicture: true });
    const { id: paper } = paperOf(ready, 'criminalRecord');
    good(await office(nawaina, reviewer, 'GET', `documents/${paper}`));
    expect(await pictures(ready.id, 'criminalRecord')).toBe(1);

    const again = await withoutLine(
      nawaina,
      decision === activate ? 'application_activated' : 'application_rejected',
    );
    expect((await decision(nawaina, reviewer, ready)).status).toBe(500);
    await again();
    // All or nothing: without the decision the picture is still there.
    expect(await pictures(ready.id, 'criminalRecord')).toBe(1);

    good(await decision(nawaina, reviewer, ready));
    expect(await pictures(ready.id, 'criminalRecord')).toBe(0);
    const [row] = await nawaina.query('select printed_date::text as date from documents where id = $1', [
      paper,
    ]);
    expect(row).toEqual({ date: issued });
    const seen = (await linesOf(nawaina)).find(
      (line) => line.action === 'document_opened' && JSON.stringify(line.new).includes(String(paper)),
    );
    expect(seen?.staff_id).toBe(reviewer.id);
  }
});

test('what the panel sent leaves no name and no number behind in the memory of requests', async () => {
  const about = { ...fadi(), firstName: 'سنمار', lastName: 'العجيب' };
  const ready = await prepare(nawaina, reviewer, about);
  good(await office(nawaina, reviewer, 'POST', `applications/${ready.id}/erase`, { version: ready.version }));
  const all = await everythingIn(nawaina);
  for (const word of [
    about.firstName,
    about.lastName,
    about.number,
    about.car.plate,
    about.car.plate.replace(' ', ''),
  ]) {
    expect(all).not.toContain(word);
  }
});
