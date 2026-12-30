// S-018, AC-1 to AC-3 and AC-11: papers that end, the newer paper from the phone, and a new portrait.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  BLUE,
  dayFromNow,
  good,
  type Kind,
  linesOf,
  office,
  RED,
  WEBP,
  withPlace,
} from '@nawaina/test-environment/captains';
import {
  clearStreets,
  HERE,
  newCustomer,
  orderNow,
  rideIn,
  ring,
  works,
} from '@nawaina/test-environment/rides';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import {
  aboutMe,
  changesOf,
  endsIn,
  expiringOf,
  judge,
  newWorking,
  nowOf,
  sendNewer,
  sendSide,
  showedReminder,
  suspend,
  type Working,
} from '@nawaina/test-environment/working';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorkingOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ nawaina, reviewer, close } = await startWorkingOffice());
});
afterAll(() => close?.());
beforeEach(() => clearStreets(nawaina));

const paperOf = async (captain: Working, kind: Kind) =>
  (await aboutMe(nawaina, captain)).papers.find((paper) => paper.kind === kind);
const listed = async (captain: Working) => (await expiringOf(nawaina, reviewer, captain))[0];

test('AC-1 the app warns 30, 7 and 1 days before, and the panel counts what the app has shown', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const warnings = async () => (await nowOf(nawaina, captain)).warnings;
  await endsIn(nawaina, captain, 'drivingLicence', 31);
  expect(await warnings()).toEqual([]);
  expect(await listed(captain)).toBeUndefined();
  // Nothing is due, so nothing is counted.
  await showedReminder(nawaina, captain, 'drivingLicence');

  for (const [days, reminders] of [
    [30, 1],
    [29, 1],
    [8, 1],
    [7, 2],
    [2, 2],
    [1, 3],
    [0, 3],
  ] as const) {
    const date = await endsIn(nawaina, captain, 'drivingLicence', days);
    expect(await warnings()).toEqual([expect.objectContaining({ kind: 'drivingLicence', daysLeft: days })]);
    const before = (await listed(captain))?.reminders;
    // Asking is not showing.
    await warnings();
    expect((await listed(captain))?.reminders).toBe(before);
    good(await showedReminder(nawaina, captain, 'drivingLicence'));
    good(await showedReminder(nawaina, captain, 'drivingLicence'));
    expect(await listed(captain), `${days} days before`).toMatchObject({
      ...{ kind: 'drivingLicence', date, daysLeft: days, reminders, isSuspended: false, newer: null },
    });
  }
});

test('AC-1 a captain who opens the app late has seen one reminder and not all of them', async () => {
  const captain = await newWorking(nawaina, reviewer);
  await endsIn(nawaina, captain, 'insurance', 1);
  good(await showedReminder(nawaina, captain, 'insurance'));
  expect(await listed(captain)).toMatchObject({ kind: 'insurance', reminders: 1 });
  // Two papers at once: the one that ends first stands first.
  await endsIn(nawaina, captain, 'identityCard', -3);
  expect((await nowOf(nawaina, captain)).warnings.map(({ kind }) => kind)).toEqual([
    ...['identityCard', 'insurance'],
  ]);
  // Only the captain's own papers with a day on them.
  expect((await showedReminder(nawaina, captain, 'carPapers')).status).toBeGreaterThanOrEqual(400);
});

test('AC-1 other days from the settings count at once, and only three falling ones', async () => {
  const captain = await newWorking(nawaina, reviewer);
  await endsIn(nawaina, captain, 'drivingLicence', 60);
  const change = (days: unknown) =>
    nawaina.query(
      `insert into setting_changes (name, value, made_by, reason)
       values ('documentWarningDays', $1::jsonb, $2, 'a test')`,
      [JSON.stringify(days), randomUUID()],
    );
  await change([60, 14, 2]);
  try {
    expect((await nowOf(nawaina, captain)).warnings).toHaveLength(1);
  } finally {
    await change([30, 7, 1]);
  }
  expect((await nowOf(nawaina, captain)).warnings).toEqual([]);
  for (const wrong of [[1, 7, 30], [30, 7], [30, 7, 7], [91, 7, 1], [30, 7, 0], [30.5, 7, 1], 30, 'x']) {
    await expect(change(wrong), JSON.stringify(wrong)).rejects.toThrow();
  }
});

test('AC-2 a paper that ended yesterday stops nobody, and both sides see it', async () => {
  const captain = await newWorking(nawaina, reviewer);
  await endsIn(nawaina, captain, 'drivingLicence', -1);
  await works(nawaina, captain, HERE);
  await orderNow(nawaina, await newCustomer(nawaina));
  await ring(nawaina, captain);
  expect(await nowOf(nawaina, captain)).toMatchObject({
    ...{ atWork: true, suspension: null, warnings: [{ kind: 'drivingLicence', daysLeft: -1 }] },
  });
  expect(await paperOf(captain, 'drivingLicence')).toMatchObject({ daysLeft: -1, newer: null });
  expect(await listed(captain)).toMatchObject({ daysLeft: -1, isSuspended: false });
});

test('AC-3 the old paper counts until the new one is accepted, and is then erased', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const old = await endsIn(nawaina, captain, 'drivingLicence', 7);
  const [before] = await nawaina.query<{ id: string }>(
    `select id from documents where captain_id = $1 and kind = 'drivingLicence'`,
    [captain.id],
  );
  const key = randomUUID();
  const side = { picture: withPlace(BLUE), key };
  good(await sendSide(nawaina, captain, 'drivingLicence', 1, side));
  good(await sendSide(nawaina, captain, 'drivingLicence', 1, side));
  expect(await paperOf(captain, 'drivingLicence')).toMatchObject({
    ...{ date: old, daysLeft: 7, newer: { state: 'arriving', arrived: [1] } },
  });
  expect(await listed(captain)).toMatchObject({ newer: null });
  good(await sendSide(nawaina, captain, 'drivingLicence', 2, { picture: BLUE }));
  expect(await paperOf(captain, 'drivingLicence')).toMatchObject({ newer: { state: 'sent' } });

  const first = await listed(captain);
  expect(first).toMatchObject({ date: old, newer: { state: 'sent' } });
  const opened = await office(nawaina, reviewer, 'GET', `documents/${first?.newer?.id}`);
  expect(good(opened)).toMatchObject({ kind: 'drivingLicence', pictures: [BLUE, BLUE] });
  const reason = 'الصورة غير واضحة';
  good(await judge(nawaina, reviewer, first?.newer ?? { id: null, version: null }, { reason }));
  expect(await paperOf(captain, 'drivingLicence')).toMatchObject({
    ...{ date: old, newer: { state: 'sentBack', reason } },
  });
  expect((await nowOf(nawaina, captain)).warnings).toEqual([
    expect.objectContaining({ kind: 'drivingLicence', newer: 'sentBack', reason }),
  ]);

  await sendNewer(nawaina, captain, 'drivingLicence', { picture: RED });
  const newer = (await listed(captain))?.newer ?? { id: null, version: null };
  // One decision for one picture: with the version of the first one nobody accepts the second.
  const nextYear = await dayFromNow(nawaina, 365);
  expect(
    await judge(nawaina, reviewer, { ...newer, version: first?.newer?.version ?? 0 }, { date: nextYear }),
  ).toMatchObject({ status: 409, body: { code: 'application_changed' } });
  for (const date of [null, await dayFromNow(nawaina, -1)]) {
    expect((await judge(nawaina, reviewer, newer, { date })).status).toBeGreaterThanOrEqual(400);
  }
  good(await judge(nawaina, reviewer, newer, { date: nextYear }));
  expect(await paperOf(captain, 'drivingLicence')).toMatchObject({ date: nextYear, newer: null });
  expect((await nowOf(nawaina, captain)).warnings).toEqual([]);
  expect(await listed(captain)).toBeUndefined();

  const left = await nawaina.query<{ id: string }>(
    `select id from documents where captain_id = $1 and kind = 'drivingLicence'`,
    [captain.id],
  );
  expect(left).toEqual([{ id: newer.id }]);
  expect(
    await nawaina.query('select from document_pictures where document_id = $1', [before?.id]),
  ).toHaveLength(0);
  expect((await office(nawaina, reviewer, 'GET', `documents/${before?.id}`)).status).toBe(404);
  const [line] = await linesOf(nawaina);
  expect(line).toMatchObject({ action: 'document_accepted', subject: captain.id, staff_id: reviewer.id });
});

test('AC-3 each address takes only its own papers, and gives no picture back', async () => {
  const captain = await newWorking(nawaina, reviewer);
  for (const kind of ['agreement', 'signedConsent', 'criminalRecord', 'carPapers', 'transportPermit', 'x']) {
    expect((await sendSide(nawaina, captain, kind, 1)).status, kind).toBeGreaterThanOrEqual(400);
  }
  expect((await sendSide(nawaina, captain, 'insurance', 2)).status).toBe(400);
  expect((await sendSide(nawaina, { token: 'nobody' }, 'insurance', 1)).status).toBe(401);
  const about = await sendNewer(nawaina, captain, 'insurance', { picture: BLUE });
  expect(about.papers.map(({ kind }) => kind).sort()).toEqual([
    ...['drivingLicence', 'identityCard', 'insurance'],
  ]);
  for (const answer of [about, await aboutMe(nawaina, captain), await nowOf(nawaina, captain)]) {
    expect(JSON.stringify(answer)).not.toContain(BLUE.slice(-60));
  }
  // Without a warning too: the reviewer finds every newer paper in the same list.
  expect(await listed(captain)).toMatchObject({ kind: 'insurance', newer: { state: 'sent' } });
});

test('AC-2 a suspended captain stands in the list as suspended, and can still send the new paper', async () => {
  const captain = await newWorking(nawaina, reviewer);
  await endsIn(nawaina, captain, 'insurance', -1);
  good(await suspend(nawaina, reviewer, captain, 'انتهى التأمين.', 'insurance'));
  expect(await listed(captain)).toMatchObject({ isSuspended: true });
  await sendNewer(nawaina, captain, 'insurance');
  expect(await listed(captain)).toMatchObject({ newer: { state: 'sent' } });
});

test('AC-11 customers see the present portrait until the reviewer has accepted the new one', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const customer = await newCustomer(nawaina);
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const seen = async () => {
    const answer = await fetch(`${nawaina.apiUrl}/v1/rides/${id}/captain-photo`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    return Buffer.from(await answer.arrayBuffer()).toString('base64');
  };
  const present = await seen();
  await sendNewer(nawaina, captain, 'portrait', { picture: WEBP });
  const mine = async () =>
    (await changesOf(nawaina, reviewer)).portraits.find((one) => one.captain.id === captain.id);
  const waiting = await mine();
  for (const [paper, picture] of [
    [waiting?.presentId, present],
    [waiting?.newer.id, WEBP],
  ]) {
    expect(good(await office(nawaina, reviewer, 'GET', `documents/${paper}`))).toMatchObject({
      ...{ kind: 'portrait', pictures: [picture] },
    });
  }
  expect(await seen()).toBe(present);
  good(await judge(nawaina, reviewer, waiting?.newer ?? { id: null, version: null }, { reason: 'ليس وجهه' }));
  expect(await seen()).toBe(present);
  expect(await paperOf(captain, 'portrait')).toBeUndefined();

  await sendNewer(nawaina, captain, 'portrait', { picture: WEBP });
  good(await judge(nawaina, reviewer, (await mine())?.newer ?? { id: null, version: null }, {}));
  expect(await seen()).toBe(WEBP);
  expect(await mine()).toBeUndefined();
  const [line] = await linesOf(nawaina);
  expect(line).toMatchObject({ action: 'portrait_changed', subject: captain.id, staff_id: reviewer.id });
  expect(
    await nawaina.query(`select from documents where captain_id = $1 and kind = 'portrait'`, [captain.id]),
  ).toHaveLength(1);
});

test('AC-3 whoever may only see captains reads nothing of their papers', async () => {
  const support = await openAccount(nawaina, 'support', 'رنا');
  const captain = await newWorking(nawaina, reviewer);
  await sendNewer(nawaina, captain, 'insurance');
  const newer = (await listed(captain))?.newer ?? { id: null, version: null };
  expect((await office(nawaina, support, 'GET', `documents/${newer.id}`)).status).toBe(403);
  expect((await judge(nawaina, support, newer, { reason: 'لا' })).status).toBe(403);
});
