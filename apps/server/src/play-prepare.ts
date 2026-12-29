// `node dist/play-prepare.js`, for `pnpm play`: invented customers and captains who are signed in already,
// and prices and borders where there are none. The last line is JSON. With `code <ride>` it says the
// start code of a ride, which an invented captain would hear from the customer.
import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { JOINING_CONSENT } from './captains/papers.ts';
import type { DB } from './database/schema.generated.ts';
import { inDevelopment } from './environment.ts';
import { PhoneSessions } from './phone/sessions.ts';
import { AreaController } from './prices/areas.ts';
import type { Rates } from './prices/fare.ts';
import { TariffController } from './prices/tariffs.ts';
import { addCaptain } from './rides/invented.ts';
import { placeOf } from './rides/ride.ts';
import { startCodeOf } from './rides/shapes.ts';
import { changeSetting, settingAt } from './settings/settings.ts';
import { Mistake, run } from './staff/command.ts';

/** Numbers that a person who tries the apps does not type by chance. */
const CAPTAINS = [
  { number: '+963944990001', name: 'أحمد الحلبي', type: 'taxi' },
  { number: '+963944990002', name: 'سامر النجار', type: 'taxi', model: 'هيونداي أكسنت' },
  { number: '+963944990003', name: 'مروان الشيخ', type: 'taxi', model: 'كيا سيراتو' },
  { number: '+963944990004', name: 'يوسف خليل', type: 'taxi' },
  { number: '+963944990005', name: 'عمر درويش', type: 'private' },
  { number: '+963944990006', name: 'باسل حمدان', type: 'private', model: 'كيا سيراتو', colour: 'أبيض' },
] as const;
const CUSTOMERS = [
  { number: '+963944990101', name: 'خالد الحسن', gender: 'man' },
  { number: '+963944990102', name: 'هدى العمر', gender: 'woman' },
  { number: '+963944990103', name: 'سلمى حداد', gender: 'woman' },
  { number: '+963944990104', name: 'وائل فارس', gender: 'man' },
] as const;
const APPLICANT = {
  ...{ phone: '+963944990201', first_name: 'فادي', last_name: 'سلوم' },
  ...{ vehicle_type: 'taxi', model: 'كيا ريو 2012', colour: 'أصفر', plate: 'حلب 156640', is_own_car: false },
};
const OFFICE = 'شارع مخترع 1، اعزاز';

const square = ([west, south]: [number, number], [east, north]: [number, number]) =>
  (
    [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
    ] as const
  ).map(([longitude, latitude]) => ({ longitude, latitude }));
/** The amounts of the approved example (M1.1), which are no decision. */
const RATES: Rates = {
  ...{ opening: 50_00, kmInside: 30_00, kmOutside: 45_00, minute: 3_00, minimum: 100_00 },
};

await run(async ({ database, secrets }) => {
  if (!inDevelopment()) throw new Mistake('Only a server in development has invented people who order.');
  const [what, rideId] = process.argv.slice(2);
  if (what === 'code') {
    const ride = await database
      .selectFrom('rides')
      .select(['id', 'start_code'])
      .where('id', '=', rideId ?? '')
      .executeTakeFirstOrThrow();
    console.log(JSON.stringify({ code: startCodeOf(secrets, ride) }));
    return;
  }

  const owner = await database
    .selectFrom('staff')
    .select(['id', 'name', 'role'])
    .where('invented', '=', true)
    .where('role', '=', 'owner')
    .executeTakeFirst();
  if (!owner) throw new Mistake('There is no invented owner. `pnpm start` makes one.');
  const person = { id: owner.id, name: owner.name, role: 'owner' as const };
  const areas = new AreaController(database);
  const borders = [
    ['serviceArea', square([36.92, 36.5], [37.18, 36.63])],
    ['cityBorder', square([37.02, 36.57], [37.07, 36.605])],
  ] as const;
  for (const [kind, points] of borders) {
    const there = await database
      .selectFrom('city_areas')
      .select('id')
      .where('kind', '=', kind)
      .limit(1)
      .execute();
    if (there.length > 0) continue;
    await areas.approve(randomUUID(), person, { kind, points, start: 'now', basedOn: null });
  }
  const tariff = await database.selectFrom('tariffs').select('id').limit(1).execute();
  if (tariff.length === 0) {
    const rates = { taxi: RATES, private: { ...RATES, opening: 40_00, kmInside: 25_00 } };
    const periods = [
      { name: 'نهار', date: null, fromMinute: 6 * 60, toMinute: 22 * 60, rates },
      { name: 'ليل', date: null, fromMinute: 22 * 60, toMinute: 6 * 60, rates },
    ];
    await new TariffController(database).approve(randomUUID(), person, {
      ...{ periods, start: 'now', basedOn: null },
    });
  }

  const sessions = new PhoneSessions(database, secrets);
  const enter = (id: string, app: 'customer' | 'captain') =>
    database.transaction().execute((trx) => sessions.open(trx, { id, app }, randomUUID()));
  const captains = [];
  for (const { number, name, type, ...car } of CAPTAINS) {
    const [firstName = '', lastName = ''] = name.split(' ');
    await addCaptain(database, { number, firstName, lastName, type, ...car });
    const { id } = await database
      .selectFrom('captains')
      .select('id')
      .where('number', '=', number)
      .executeTakeFirstOrThrow();
    captains.push({ name, token: await enter(id, 'captain') });
  }
  const customers = [];
  for (const { number, name, gender } of CUSTOMERS) {
    const [firstName = '', lastName = ''] = name.split(' ');
    await database
      .insertInto('customers')
      .values({ number, first_name: firstName, last_name: lastName, gender })
      .onConflict((conflict) => conflict.column('number').doNothing())
      .execute();
    const { id } = await database
      .selectFrom('customers')
      .select('id')
      .where('number', '=', number)
      .executeTakeFirstOrThrow();
    customers.push({ name, token: await enter(id, 'customer') });
  }
  if (!(await settingAt(database, 'officeAddress'))) {
    await changeSetting(database, { name: 'officeAddress', value: OFFICE, madeBy: owner.id, reason: 'مثال' });
  }
  await openTheDoor(database, owner.id);
  await openAnApplication(database, owner.id);
  // Also the ones that nobody has looked at yet: here they only name where a ride goes.
  const places = await database
    .selectFrom('landmarks as l')
    .select(['l.name', placeOf('l.place').$notNull().as('place')])
    .where('l.state', '<>', 'hidden')
    .where(
      sql<boolean>`exists (select from city_areas a where a.kind = 'cityBorder' and st_covers(a.area, l.place))`,
    )
    .orderBy('l.number')
    .limit(60)
    .execute();
  console.log(
    JSON.stringify({ captains, customers, places: places.map(({ name, place }) => ({ name, ...place })) }),
  );
});

/** So that a new number can be tried. What somebody has set by hand stays. */
async function openTheDoor(database: Kysely<DB>, madeBy: string): Promise<void> {
  for (const [name, value] of [
    ['joiningOpen', true],
    ['officeHours', 'من 9:00 إلى 17:00'],
  ] as const) {
    const { count } = await database
      .selectFrom('setting_changes')
      .select(({ fn }) => fn.countAll<string>().as('count'))
      .where('name', '=', name)
      .executeTakeFirstOrThrow();
    if (Number(count) === 1) await changeSetting(database, { name, value, madeBy, reason: 'مثال' });
  }
}

/** Somebody who came to the office, with no paper photographed yet. Only once, whatever became of it. */
function openAnApplication(database: Kysely<DB>, staffId: string): Promise<void> {
  return database.transaction().execute(async (trx) => {
    const before = await trx
      .selectFrom('applications')
      .select('id')
      .where('phone', '=', APPLICANT.phone)
      .executeTakeFirst();
    if (before) return;
    const { id } = await trx
      .insertInto('applications')
      .values({ ...APPLICANT, state: 'sent', opened_by: staffId, sent_at: new Date() })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('consents')
      .values({
        ...{ application_id: id, which: 'joining', how: 'office', given_to: staffId },
        version: JOINING_CONSENT,
      })
      .execute();
    await trx
      .insertInto('documents')
      .values({ application_id: id, kind: 'criminalRecord', state: 'toBring' })
      .execute();
  });
}
