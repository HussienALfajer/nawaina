// S-016, AC-6: which day on a paper is still good, by Syrian days.
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  dayFromNow,
  decide,
  good,
  openApplication,
  paperOf,
  photograph,
  step,
} from '@nawaina/test-environment/captains';
import type { Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

test('AC-6 a paper that ends today and a criminal record of exactly 3 months are accepted, one day more is not', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const licence = paperOf(await photograph(nawaina, reviewer, id, 'drivingLicence'), 'drivingLicence');
  const accept = (date: string | null) => decide(nawaina, reviewer, licence, { date });
  const refusal = { status: 409, body: { code: 'date_not_valid' } };
  expect(await accept(await dayFromNow(nawaina, -1))).toMatchObject(refusal);
  expect((await accept(null)).status).toBe(400);
  expect((await accept('2027-02-30')).status).toBe(400);
  good(await accept(await dayFromNow(nawaina, 0)));

  await photograph(nawaina, reviewer, id, 'signedConsent');
  const record = paperOf(await photograph(nawaina, reviewer, id, 'criminalRecord'), 'criminalRecord');
  const [days] = await nawaina.query<{ oldest: string; older: string }>(
    `select min(day)::text as oldest, (min(day) - 1)::text as older from (
       select (now() at time zone 'Asia/Damascus')::date - back as day from generate_series(80, 100) as back
     ) as days where (day + interval '3 months')::date >= (now() at time zone 'Asia/Damascus')::date`,
  );
  const issued = (date = '') => decide(nawaina, reviewer, record, { date });
  expect(await issued(days?.older)).toMatchObject(refusal);
  expect(await issued(await dayFromNow(nawaina, 1))).toMatchObject(refusal);
  good(await issued(days?.oldest));

  // The same for one that was read and given back.
  const other = await openApplication(nawaina, reviewer);
  const read = (date = '') => step(nawaina, reviewer, other.id, 'criminal-record', { date });
  expect(await read(days?.older)).toMatchObject(refusal);
  good(await read(days?.oldest));
});

test('AC-6 the day changes at midnight in Syria and not at midnight in London', async () => {
  const isValid = async (kind: string, date: string, moment: string) => {
    const [row] = await nawaina.query<{ good: boolean }>(
      'select is_paper_valid($1, $2::date, $3::timestamptz) as good',
      [kind, date, moment],
    );
    return row?.good;
  };
  // Midnight in Syria is 21:00 in London.
  const [before, after] = ['2027-03-09T20:59:59Z', '2027-03-09T21:00:01Z'];
  expect(await isValid('drivingLicence', '2027-03-09', before)).toBe(true);
  expect(await isValid('drivingLicence', '2027-03-09', after)).toBe(false);
  expect(await isValid('drivingLicence', '2027-03-10', after)).toBe(true);
  expect(await isValid('criminalRecord', '2026-12-09', before)).toBe(true);
  expect(await isValid('criminalRecord', '2026-12-08', before)).toBe(false);
  expect(await isValid('criminalRecord', '2026-12-09', after)).toBe(false);
  expect(await isValid('criminalRecord', '2026-12-10', after)).toBe(true);
  // Issued today is good, tomorrow is a mistake.
  expect(await isValid('criminalRecord', '2027-03-10', before)).toBe(false);
  expect(await isValid('criminalRecord', '2027-03-10', after)).toBe(true);
});
