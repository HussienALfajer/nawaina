// S-018, AC-7 to AC-9: an appeal, who may answer it, and the way back to work.
import type { TestEnvironment } from '@nawaina/test-environment';
import { dayFromNow, good, linesOf, office, RED, withPlace } from '@nawaina/test-environment/captains';
import { changeSetting } from '@nawaina/test-environment/phones';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import {
  type Appeal,
  appeal,
  expiringOf,
  judge,
  keepSuspended,
  letAppealWait,
  newWorking,
  nowOf,
  restore,
  sendNewer,
  suspend,
  suspensionOf,
  type Working,
} from '@nawaina/test-environment/working';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice, withoutLine } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
let other: Staff;
let owner: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
  other = await openAccount(nawaina, 'captainReviewer', 'هدى');
  owner = await openAccount(nawaina, 'owner', 'سليم');
});
afterAll(() => nawaina?.close());

const WORDS = 'الزبون أعطاني المبلغ من نفسه، ومعي رسالته.';
const ALMOST = 47 * 60 + 59;
const TOO_LATE = 48 * 60;
const withOwner = { status: 403, body: { code: 'appeal_with_owner' } };

const stateOf = (captain: Working) => suspensionOf(nawaina, reviewer, captain);
const appealOf = async (captain: Working) => (await nowOf(nawaina, captain)).suspension?.appeal as Appeal;
async function suspended(): Promise<Working> {
  const captain = await newWorking(nawaina, reviewer);
  good(await suspend(nawaina, reviewer, captain));
  return captain;
}

test('AC-7 after 47 hours and 59 minutes any reviewer answers, also the one who suspended', async () => {
  for (const who of [reviewer, other]) {
    const captain = await suspended();
    good(await appeal(nawaina, captain, WORDS));
    await letAppealWait(nawaina, captain, ALMOST);
    expect(await stateOf(captain)).toMatchObject({ isWithOwner: false, appeal: { words: WORDS } });
    expect(await appealOf(captain)).toMatchObject({ isWithOwner: false, answer: null });
    good(await keepSuspended(nawaina, who, await stateOf(captain), 'راجعنا، والقرار باقٍ.'));
    expect(await appealOf(captain)).toMatchObject({ answer: 'راجعنا، والقرار باقٍ.' });
  }
});

test('AC-7 after 48 hours only the owner answers or lifts it, and the captain reads that and stays suspended', async () => {
  const captain = await suspended();
  good(await appeal(nawaina, captain, WORDS));
  const waiting = await appealOf(captain);
  expect(Date.parse(waiting.answerBy) - Date.now()).toBeGreaterThan((TOO_LATE - 1) * 60_000);
  expect(Date.parse(waiting.answerBy) - Date.now()).toBeLessThanOrEqual(TOO_LATE * 60_000);
  await letAppealWait(nawaina, captain, TOO_LATE);
  // Nothing has to run for it: also a server that stood still finds it so.
  expect(await stateOf(captain)).toMatchObject({ isWithOwner: true });
  expect(await nowOf(nawaina, captain)).toMatchObject({
    ...{ atWork: false, suspension: { appeal: { isWithOwner: true, answer: null } } },
  });
  for (const who of [reviewer, other]) {
    expect(await keepSuspended(nawaina, who, await stateOf(captain))).toMatchObject(withOwner);
    expect(await restore(nawaina, who, await stateOf(captain))).toMatchObject(withOwner);
  }
  expect((await nowOf(nawaina, captain)).suspension).not.toBeNull();
  good(await keepSuspended(nawaina, owner, await stateOf(captain)));

  // What has reached the owner stays there, a new appeal included.
  good(await appeal(nawaina, captain, 'وجدت رسالة الزبون.'));
  expect(await stateOf(captain)).toMatchObject({ isWithOwner: true });
  expect(await keepSuspended(nawaina, reviewer, await stateOf(captain))).toMatchObject(withOwner);
  expect(await restore(nawaina, reviewer, await stateOf(captain))).toMatchObject(withOwner);
  good(await restore(nawaina, owner, await stateOf(captain)));
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: false, suspension: null, news: 'back' });
  // The next suspension begins with any reviewer again.
  good(await suspend(nawaina, reviewer, captain));
  good(await appeal(nawaina, captain, WORDS));
  good(await restore(nawaina, reviewer, await stateOf(captain)));
});

test('AC-7 the database itself refuses a late answer of somebody else, and an answered one stays with the reviewers', async () => {
  const late = await suspended();
  good(await appeal(nawaina, late, WORDS));
  await letAppealWait(nawaina, late, TOO_LATE + 60);
  await expect(
    nawaina.query(
      `update appeals set answer = 'لا', outcome = 'kept', answered_by = $1, answered_at = now()
       where id = $2`,
      [reviewer.id, (await stateOf(late)).appeal?.id],
    ),
  ).rejects.toThrow(/appeal_with_owner/);
  await expect(
    nawaina.query('update suspensions set ended_by = $1, ended_at = now() where captain_id = $2', [
      ...[reviewer.id, late.id],
    ]),
  ).rejects.toThrow(/appeal_with_owner/);

  // Answered in time and then left alone for days: nothing went to the owner.
  const answered = await suspended();
  good(await appeal(nawaina, answered, WORDS));
  good(await keepSuspended(nawaina, reviewer, await stateOf(answered)));
  await nawaina.query(
    `update appeals set created_at = created_at - interval '5 days', answered_at = answered_at - interval '5 days'
     where suspension_id = $1`,
    [(await stateOf(answered)).id],
  );
  expect(await stateOf(answered)).toMatchObject({ isWithOwner: false });
  good(await restore(nawaina, other, await stateOf(answered)));
});

test('AC-7 fewer hours from the settings count for the appeals after them', async () => {
  const [early, later] = [await suspended(), await suspended()];
  good(await appeal(nawaina, early, WORDS));
  await changeSetting(nawaina, 'appealHours', 24);
  try {
    good(await appeal(nawaina, later, WORDS));
    const hours = async (captain: Working) =>
      Math.round((Date.parse((await appealOf(captain)).answerBy) - Date.now()) / 3_600_000);
    expect(await hours(early)).toBe(48);
    expect(await hours(later)).toBe(24);
  } finally {
    await changeSetting(nawaina, 'appealHours', 48);
  }
  await expect(changeSetting(nawaina, 'appealHours', 49)).rejects.toThrow();
});

test('AC-8 of two answers at the same moment one counts, and after it the captain can write again', async () => {
  for (let round = 0; round < 6; round += 1) {
    const captain = await suspended();
    good(await appeal(nawaina, captain, WORDS));
    const seen = await stateOf(captain);
    const answers = await Promise.all([
      keepSuspended(nawaina, reviewer, seen, 'جواب جمال'),
      round % 2 ? restore(nawaina, other, seen) : keepSuspended(nawaina, other, seen, 'جواب هدى'),
    ]);
    expect(answers.filter(({ status }) => status < 300)).toHaveLength(1);
    expect(answers.find(({ status }) => status >= 300)).toMatchObject({
      ...{ status: 409, body: { code: 'application_changed' } },
    });
    const { suspension } = await nowOf(nawaina, captain);
    if (suspension === null) expect(round % 2).toBe(1);
    else {
      expect(suspension.appeal?.answer).toBe((answers[0]?.status ?? 500) < 300 ? 'جواب جمال' : 'جواب هدى');
      good(await appeal(nawaina, captain, 'عندي شيء جديد.'));
      expect(await appealOf(captain)).toMatchObject({ words: 'عندي شيء جديد.', answer: null });
    }
  }
});

test('AC-8 one appeal waits at a time, and one that is sent twice is one', async () => {
  const captain = await suspended();
  for (const words of ['', 'لا', 'ن'.repeat(1_001)]) {
    expect((await appeal(nawaina, captain, words)).status, words.slice(0, 5)).toBe(400);
  }
  const key = crypto.randomUUID();
  good(await appeal(nawaina, captain, WORDS, { key }));
  good(await appeal(nawaina, captain, WORDS, { key }));
  expect((await appeal(nawaina, captain, 'وشيء آخر أيضًا')).status).toBe(409);
  expect(
    await nawaina.query('select from appeals where suspension_id = $1', [(await stateOf(captain)).id]),
  ).toHaveLength(1);
  // An answer needs words as well.
  expect((await keepSuspended(nawaina, reviewer, await stateOf(captain), '  ')).status).toBe(400);
  // Nobody who is not suspended has anything to appeal.
  const free = await newWorking(nawaina, reviewer);
  expect((await appeal(nawaina, free, WORDS)).status).toBe(409);
});

test('AC-7 the picture of an appeal opens with a line in the log, and lies encrypted and without its place', async () => {
  const captain = await suspended();
  good(await appeal(nawaina, captain, WORDS, { picture: withPlace(RED) }));
  const shown = await stateOf(captain);
  expect(shown.appeal).toMatchObject({ hasPicture: true });
  const [row] = await nawaina.query<{ picture: Buffer }>('select picture from appeals where id = $1', [
    shown.appeal?.id,
  ]);
  expect(row?.picture.includes(Buffer.from('JFIF'))).toBe(false);
  expect(row?.picture.includes(Buffer.from('GPS'))).toBe(false);
  // Not to any phone, not even that of the captain.
  expect(JSON.stringify(await nowOf(nawaina, captain))).not.toContain(RED.slice(-60));

  const open = () => office(nawaina, reviewer, 'GET', `appeals/${shown.appeal?.id}`);
  expect(good(await open())).toMatchObject({ words: WORDS, picture: RED });
  const [line] = await linesOf(nawaina);
  expect(line).toMatchObject({ action: 'appeal_opened', staff_id: reviewer.id });
  const again = await withoutLine(nawaina, 'appeal_opened');
  try {
    expect((await open()).status).toBe(500);
  } finally {
    await again();
  }
  const noPicture = Buffer.from('This is a letter and no picture.').toString('base64');
  expect(await appeal(nawaina, await suspended(), WORDS, { picture: noPicture })).toMatchObject({
    body: { code: 'picture_unreadable' },
  });
});

test('AC-9 the new paper of a suspended captain brings nobody back by itself', async () => {
  const captain = await newWorking(nawaina, reviewer);
  good(await suspend(nawaina, reviewer, captain, 'انتهت رخصة القيادة.', 'drivingLicence'));
  expect(await nowOf(nawaina, captain)).toMatchObject({ suspension: { paper: 'drivingLicence' } });
  await sendNewer(nawaina, captain, 'drivingLicence');
  const [paper] = await expiringOf(nawaina, reviewer, captain);
  const nextYear = await dayFromNow(nawaina, 365);
  good(await judge(nawaina, reviewer, paper?.newer ?? { id: null, version: null }, { date: nextYear }));
  expect((await nowOf(nawaina, captain)).suspension).toMatchObject({ paper: 'drivingLicence' });

  // «أعده إلى العمل» also answers an appeal that waits.
  good(await appeal(nawaina, captain, WORDS));
  good(await restore(nawaina, reviewer, await stateOf(captain)));
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: false, suspension: null, news: 'back' });
  expect(
    await nawaina.query(
      `select from appeals a join suspensions s on s.id = a.suspension_id
       where s.captain_id = $1 and a.answered_at is null`,
      [captain.id],
    ),
  ).toHaveLength(0);
  const events = good<{ events: { action: string; who: string }[] }>(
    await office(nawaina, reviewer, 'GET', `captains/${captain.id}/history`),
  ).events;
  expect(events.map(({ action }) => action)).toEqual(
    expect.arrayContaining(['captain_suspended', 'captain_restored']),
  );
});
