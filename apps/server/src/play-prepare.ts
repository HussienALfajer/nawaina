// `node dist/play-prepare.js`, for `pnpm play`: invented customers and captains who are signed in already,
// and prices and borders where there are none. The last line is JSON. With `code <ride>` it says the
// start code of a ride, which an invented captain would hear from the customer. With `terms free` nothing is taken, and
// with `terms <margin>` the commission counts from this moment: both skip the seven days that captains are promised, so
// they need the owner of the database. With `team <number> yes | no | payout <amount> | cancel` the invented owner does
// what the office does about a captain: answers the last report, counts cash into the hand, or takes that back.
import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { type DocumentKind, JOINING_CONSENT, picturesOf } from './captains/papers.ts';
import { cleanPart, type Holder, storePart } from './captains/storing.ts';
import { DoorController } from './city/doors.ts';
import { LandmarkReviewController } from './city/landmarks.ts';
import type { Database } from './database/database.ts';
import type { DB } from './database/schema.generated.ts';
import { inDevelopment } from './environment.ts';
import { decideReport } from './money/corrections.ts';
import { answer, cancel, lookUp, writePayout, writeSettlement, writeTopUp } from './money/handovers.ts';
import { PhoneSessions } from './phone/sessions.ts';
import { AleppoPriceController } from './prices/aleppo.ts';
import { AreaController } from './prices/areas.ts';
import type { Rates } from './prices/fare.ts';
import { TariffController } from './prices/tariffs.ts';
import { addCaptain, PHOTO } from './rides/invented.ts';
import { placeOf } from './rides/ride.ts';
import { startCodeOf } from './rides/shapes.ts';
import { changeSetting, settingAt } from './settings/settings.ts';
import { Mistake, run } from './staff/command.ts';
import type { Secrets } from './staff/secrets.ts';
import type { Person } from './staff/sessions.ts';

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
/** They never drive by themselves. Whoever tries the panel or the captain app finds one of each here. */
const WATCHED = [
  { number: '+963944990301', name: 'نزار عيسى', shows: 'ending' },
  { number: '+963944990302', name: 'زياد كنعان', shows: 'newer' },
  { number: '+963944990303', name: 'طارق منصور', shows: 'appeal' },
  { number: '+963944990304', name: 'حسام بركات', shows: 'car' },
] as const;
/** For «الإشارات» and «الزبائن»: three accounts on one phone are a signal, two on another are none (S-027). */
const LOOKED_AT = [
  { number: '+963944990111', name: 'رامي زيدان', gender: 'man', phoneId: 'the phone of three' },
  { number: '+963944990112', name: 'رامي زيدان', gender: 'man', phoneId: 'the phone of three' },
  { number: '+963944990113', name: 'أبو رامي', gender: 'man', phoneId: 'the phone of three' },
  { number: '+963944990114', name: 'لمى سعيد', gender: 'woman', phoneId: 'the phone of a family' },
  { number: '+963944990115', name: 'سعيد سعيد', gender: 'man', phoneId: 'the phone of a family' },
] as const;
const SUSPENDED = {
  person: { number: '+963944990116', name: 'غسان نعمة', gender: 'man' },
  reason: 'لم تدفع أجرة رحلتين في كانون الأول.',
} as const;
const OFFICE = 'شارع مخترع 1، اعزاز';
/** The approved example of M1.5, which is no decision either (Q-11). */
const ALEPPO = {
  points: [
    {
      ...{ name: 'كراجات حلب', type: 'bus_station' as const, longitude: 37.119079, latitude: 36.237958 },
      ...{ taxi: 900_00, private: 760_00 },
    },
    {
      ...{ name: 'جامعة حلب', type: 'university' as const, longitude: 37.126647, latitude: 36.209607 },
      ...{ taxi: 950_00, private: 800_00 },
    },
    {
      ...{ name: 'مطار حلب', type: 'airport' as const, longitude: 37.226374, latitude: 36.185978 },
      ...{ taxi: 1_100_00, private: 930_00 },
    },
  ],
  ...{ furtherKm: 30_00, penalty: 200_00 },
};
const HOSPITAL = {
  place: {
    name: 'مستشفى أعزاز الكبير',
    type: 'hospital' as const,
    longitude: 37.0617249,
    latitude: 36.5849917,
  },
  doors: [
    { name: 'المدخل الرئيسي', longitude: 37.06, latitude: 36.5846 },
    { name: 'باب الإسعاف', longitude: 37.0625, latitude: 36.5861 },
    { name: 'باب العيادات', longitude: 37.0622, latitude: 36.5826 },
  ],
};
/** What each took from the invented captains, by their place in the list. */
const SHOPS = [
  {
    ...{ number: '+963944990401', shop: 'مكتبة الأمل', address: 'قرب المدرسة المخترعة' },
    ...{ closed_day: 5, own_share: null, isOurs: false, took: [500_00, 250_00, 1_000_00], brought: 400_00 },
  },
  {
    ...{ number: '+963944990402', shop: 'صرافة السلام', address: 'شارع مخترع 7' },
    ...{ closed_day: null, own_share: 30, isOurs: false, took: [300_00], brought: 0 },
  },
  {
    ...{ number: '+963944990403', shop: 'مكتب نوينا', address: OFFICE },
    ...{ closed_day: 5, own_share: 0, isOurs: true, took: [], brought: 0 },
  },
] as const;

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
  const [what, value] = process.argv.slice(2);
  if (what === 'code') {
    const ride = await database
      .selectFrom('rides')
      .select(['id', 'start_code'])
      .where('id', '=', value ?? '')
      .executeTakeFirstOrThrow();
    console.log(JSON.stringify({ code: startCodeOf(secrets, ride) }));
    return;
  }
  if (what === 'terms') {
    await termsCountNow(database, value === 'free' ? 'free' : Number(value));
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
  if (what === 'team') {
    const [number = '', does = '', amount] = process.argv.slice(3);
    await actAsTheTeam(database, person, { number, does, amount: Number(amount) });
    return;
  }
  const areas = new AreaController(database);
  const borders = [
    ['serviceArea', square([36.92, 36.5], [37.18, 36.63])],
    ['cityBorder', square([37.02, 36.57], [37.07, 36.605])],
    ['aleppo', square([37.02, 36.14], [37.26, 36.29])],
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

  await openTheRoad(database, person);

  const sessions = new PhoneSessions(database, secrets);
  const enter = (id: string, app: 'customer' | 'captain' | 'agent') =>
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
    captains.push({ name, number, token: await enter(id, 'captain') });
  }
  const customers = [];
  for (const one of CUSTOMERS) {
    customers.push({ name: one.name, token: await enter(await addCustomer(database, one), 'customer') });
  }
  await addWhomTheTeamLooksAt(database, sessions, owner.id);
  if (!(await settingAt(database, 'officeAddress'))) {
    await changeSetting(database, { name: 'officeAddress', value: OFFICE, madeBy: owner.id, reason: 'مثال' });
  }
  await openTheDoor(database, owner.id);
  const agents = [];
  for (const shop of SHOPS)
    agents.push({ name: shop.shop, token: await enter(await addShop(database, shop, owner.id), 'agent') });
  await openAnApplication(database, owner.id);
  for (const captain of WATCHED) await addWatched(database, secrets, captain, owner.id);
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
    JSON.stringify({
      captains,
      customers,
      agents,
      places: places.map(({ name, place }) => ({ name, ...place })),
    }),
  );
});

/** The road to Aleppo and a hospital with three doors. What the owner has announced stays. */
async function openTheRoad(database: Database, person: Person): Promise<void> {
  const there = await database.selectFrom('aleppo_tables').select('id').limit(1).execute();
  if (there.length > 0) return;
  const landmarks = new LandmarkReviewController(database);
  const points = [];
  /** One of an earlier run that did not come to its end is taken again. */
  const placed = async (place: Omit<Parameters<LandmarkReviewController['add']>[2], 'nicknames'>) =>
    (await database
      .selectFrom('landmarks')
      .select('id')
      .where('name', '=', place.name)
      // One of the imported map that nobody approved is no place yet.
      .where('state', '=', 'shown')
      .executeTakeFirst()) ?? (await landmarks.add(randomUUID(), person, { ...place, nicknames: [] }));
  for (const { taxi, private: own, ...place } of ALEPPO.points) {
    const { id } = await placed(place);
    points.push({ landmarkId: id, taxi, private: own });
  }
  const { furtherKm, penalty } = ALEPPO;
  await new AleppoPriceController(database).approve(randomUUID(), person, {
    ...{ points, furtherKm, penalty, start: 'now', basedOn: null },
  });
  const { longitude, latitude } = HOSPITAL.place;
  const { id } = await placed(HOSPITAL.place);
  await new DoorController(database).save(randomUUID(), person, id, {
    place: { longitude, latitude },
    doors: HOSPITAL.doors.map((door) => ({ ...door, isHidden: false })),
  });
}

async function addCustomer(
  database: Kysely<DB>,
  { number, name, gender }: { number: string; name: string; gender: 'man' | 'woman' },
): Promise<string> {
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
  return id;
}

/** Only once: whoever was brought back or decided about stays as the panel left it. */
async function addWhomTheTeamLooksAt(
  database: Kysely<DB>,
  sessions: PhoneSessions,
  staffId: string,
): Promise<void> {
  const there = await database
    .selectFrom('customers')
    .select('id')
    .where('number', '=', SUSPENDED.person.number)
    .executeTakeFirst();
  if (there) return;
  for (const { phoneId, ...one } of LOOKED_AT) {
    await sessions.mark(
      database,
      { id: await addCustomer(database, one), app: 'customer' },
      sessions.phoneMark(phoneId),
    );
  }
  await database
    .insertInto('customer_suspensions')
    .values({
      customer_id: await addCustomer(database, SUSPENDED.person),
      ...{ reason: SUSPENDED.reason, suspended_by: staffId },
    })
    .execute();
  await sql`select look_for_signals()`.execute(database);
}

/** What a person in the office does about one captain, for a walk with one phone. */
async function actAsTheTeam(
  database: Kysely<DB>,
  person: Parameters<typeof decideReport>[3],
  { number, does, amount }: { number: string; does: string; amount: number },
): Promise<void> {
  await database.transaction().execute(async (trx) => {
    const captain = await trx
      .selectFrom('captains')
      .select('id')
      .where('number', '=', number)
      .executeTakeFirst();
    if (!captain) throw new Mistake(`No captain has the number ${number}.`);
    const captainId = captain.id;
    if (does === 'payout') {
      await writePayout(trx, { captainId, amount, staffId: person.id });
      return;
    }
    if (does === 'cancel') {
      const waiting = await trx
        .selectFrom('cash_handovers')
        .select('id')
        .where('captain_id', '=', captainId)
        .where('kind', '=', 'payout')
        .where('state', '=', 'waiting')
        .executeTakeFirst();
      if (!waiting) throw new Mistake('No cash waits for the answer of this captain.');
      await cancel(trx, waiting.id, { staffId: person.id, kind: 'payout' });
      return;
    }
    if (does !== 'yes' && does !== 'no') throw new Mistake('Say yes, no, payout or cancel.');
    const report = await trx
      .selectFrom('non_payment_reports')
      .select('id')
      .where('captain_id', '=', captainId)
      .where('state', '=', 'sent')
      .executeTakeFirst();
    if (!report) throw new Mistake('This captain has reported nothing that waits.');
    const words = 'قال الزبون إنه دفع السعر كاملًا. إن كان عندك دليل فاتصل بنا.';
    await decideReport(
      trx,
      report.id,
      does === 'yes' ? { paidLess: true } : { paidLess: false, words },
      person,
    );
  });
}

/** The values of D-067 with another margin, as if they had been announced long ago. */
async function termsCountNow(database: Kysely<DB>, margin: number | 'free'): Promise<void> {
  if (margin !== 'free' && !(Number.isSafeInteger(margin) && margin >= 0))
    throw new Mistake('Say `terms free`, or `terms` and how far below zero a balance goes, in minor units.');
  await database.transaction().execute(async (trx) => {
    await sql`alter table commission_terms disable trigger user`.execute(trx);
    // What was announced would begin later and undo this. No ride can have been promised it yet.
    await sql`delete from commission_terms where starts_at > clock_timestamp()`.execute(trx);
    await sql`insert into commission_terms
        (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_at, reason)
      values (1000, 10000, 20000, 375000, ${margin === 'free' ? 20_000 : margin}, ${margin === 'free'},
        clock_timestamp(), clock_timestamp() - interval '8 days', 'مثال')`.execute(trx);
    await sql`alter table commission_terms enable trigger user`.execute(trx);
  });
}

/** So that a new number can be tried. What somebody has set by hand stays. */
async function openTheDoor(database: Kysely<DB>, madeBy: string): Promise<void> {
  for (const [name, value] of [
    ['joiningOpen', true],
    ['topUpsOpen', true],
    ['callsOpen', true],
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

/** Whom captains bring cash to. What they took is posted like any other, and only once. */
function addShop(
  database: Kysely<DB>,
  { isOurs, took, brought, ...shop }: (typeof SHOPS)[number],
  staffId: string,
): Promise<string> {
  return database.transaction().execute(async (trx) => {
    const there = await trx
      .selectFrom('agents')
      .select('id')
      .where('number', '=', shop.number)
      .executeTakeFirst();
    if (there) return there.id;
    const { id: agentId } = await trx
      .insertInto('agents')
      .values({ ...shop, opens_at: 9, closes_at: 21, staff_id: isOurs ? staffId : null })
      .returning('id')
      .executeTakeFirstOrThrow();
    // Nobody pays anything in while the owner has closed it.
    if (!(await settingAt(trx, 'topUpsOpen'))) return agentId;
    for (const [index, amount] of took.entries()) {
      const { captainId } = await lookUp(trx, agentId, CAPTAINS[index]?.number ?? '');
      if (!captainId) continue;
      const id = await writeTopUp(trx, agentId, { captainId, amount });
      await answer(trx, id, { captainId }, 'confirm');
    }
    if (brought > 0) {
      const id = await writeSettlement(trx, { agentId, amount: brought, staffId });
      await answer(trx, id, { agentId, kind: 'settlement' }, 'confirm');
    }
    return agentId;
  });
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

/** Somebody who works already, and about whom the office has to look at something. Only once. */
async function addWatched(
  database: Kysely<DB>,
  secrets: Secrets,
  { number, name, shows }: (typeof WATCHED)[number],
  staffId: string,
): Promise<void> {
  const [firstName = '', lastName = ''] = name.split(' ');
  const id = await addCaptain(database, { number, firstName, lastName, type: 'taxi' });
  if (!id) return;
  await database.transaction().execute(async (trx) => {
    for (const kind of ['identityCard', 'drivingLicence', 'insurance'] as const) {
      const days = kind !== 'insurance' ? 400 : shows === 'ending' ? 7 : shows === 'newer' ? -1 : 200;
      await trx
        .insertInto('documents')
        .values({
          ...{ captain_id: id, kind, state: 'accepted', decided_by: staffId, decided_at: new Date() },
          printed_date: sql<string>`(clock_timestamp() at time zone 'Asia/Damascus')::date + ${days}::integer`,
        })
        .execute();
    }
    if (shows === 'newer') await photograph(trx, secrets, { captain_id: id }, 'insurance');
    if (shows === 'appeal') {
      const suspension = await trx
        .insertInto('suspensions')
        .values({ captain_id: id, reason: 'طلب مبلغًا فوق السعر في رحلتين.', suspended_by: staffId })
        .returning('id')
        .executeTakeFirstOrThrow();
      const words = 'أضاف الزبون محطة في الطريق، واتفقنا على المبلغ قبل أن نكمل.';
      await trx.insertInto('appeals').values({ suspension_id: suspension.id, words }).execute();
    }
    if (shows === 'car') {
      const change = await trx
        .insertInto('car_changes')
        .values({
          ...{ captain_id: id, vehicle_type: 'taxi', model: 'كيا سيراتو 2016', colour: 'أصفر' },
          ...{ plate: 'حلب 208417', is_own_car: true },
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      for (const kind of ['carPapers', 'insurance', 'carPhotos'] as const) {
        await photograph(trx, secrets, { car_change_id: change.id }, kind);
      }
      await trx
        .updateTable('car_changes')
        .set({ state: 'sent', sent_at: new Date() })
        .where('id', '=', change.id)
        .execute();
    }
  });
}

/** Every side of a paper, each the same invented picture. */
async function photograph(
  trx: Transaction<DB>,
  secrets: Secrets,
  holder: Holder,
  kind: DocumentKind,
): Promise<void> {
  let document: Parameters<typeof storePart>[4];
  for (let part = 1; part <= picturesOf(kind); part += 1) {
    const clean = cleanPart(kind, part, Buffer.from(PHOTO, 'base64'));
    const { id } = await storePart(
      trx,
      secrets,
      holder,
      { kind, part, clean, by: null },
      document,
      !document,
    );
    document = await trx
      .selectFrom('documents')
      .select(['id', 'state', 'version'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  }
  await trx
    .updateTable('documents')
    .set({ state: 'sent' })
    .where('id', '=', document?.id as string)
    .execute();
}
