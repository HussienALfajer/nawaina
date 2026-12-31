// S-012: what the acceptance tests of the server and of the admin panel share: an Azaz with prices, and
// phones of invented customers and captains that send what the real apps will send.
import { randomInt } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import { approveArea, approveTariff, BORDER, type Point, periods, SERVICE_AREA } from './city.ts';
import {
  type Answer,
  ask,
  changeSetting,
  codeFor,
  enter,
  inventedNumber,
  KHALED,
  withoutSharedLimits,
} from './phones.ts';
import { command, type Staff } from './staff.ts';

export type { Point };
export type VehicleType = 'taxi' | 'private';
export type State =
  'searching' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'no_car' | 'no_show' | 'cancelled';

export const at = (longitude: number, latitude: number): Point => ({ longitude, latitude });
/** Where customers of the tests stand, and where they go: 1.5 km by road, all of it inside the border. */
export const HERE = at(37.0421743, 36.5854085);
export const THERE = at(37.0517722, 36.5847925);
/** Further on, still inside. */
export const FURTHER = at(37.0540614, 36.588885);
/** A place this many metres north of another one. */
export const north = ({ longitude, latitude }: Point, metres: number): Point =>
  at(longitude, latitude + metres / 111_000);

/**
 * Around `HERE`, the nearest by driving time first: between 0.3 and 2.9 km by road. The test that relies
 * on it asks the routing server itself whether that is still so.
 */
export const AROUND = [
  at(37.047307, 36.590766),
  at(37.042814, 36.579585),
  at(37.036677, 36.576936),
  at(37.054061, 36.588885),
  at(37.022744, 36.57334),
  at(37.02429, 36.585991),
  at(37.019455, 36.590178),
  at(37.015944, 36.583434),
];
/** One of them, by its number in the list. */
export const around = (index: number): Point => {
  const place = AROUND[index];
  if (!place) throw new Error(`There are ${AROUND.length} places around the customer`);
  return place;
};
/** 1.3 km as the bird flies and more than 3 km by road. */
export const TOO_FAR = at(37.046542, 36.596565);

/** Prices and borders of the approved example, and no limit that all phones of a test share. */
export async function openCity(nawaina: TestEnvironment, owner: Staff): Promise<void> {
  await withoutSharedLimits(nawaina);
  for (const work of [
    () => approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA),
    () => approveArea(nawaina, owner, 'cityBorder', BORDER),
    () => approveTariff(nawaina, owner, periods()),
  ]) {
    const answer = await work();
    if (answer.status !== 201) throw new Error(`${answer.status} ${await answer.text()}`);
  }
}

export type Json = Record<string, unknown>;
type Phone = { token: string; number: string; id: string };
export type Customer = Phone;
export type Captain = Phone & { vehicleType: VehicleType; plate: string };

const idOf = async (nawaina: TestEnvironment, table: 'customers' | 'captains', number: string) => {
  const [row] = await nawaina.query<{ id: string }>(`select id from ${table} where number = $1`, [number]);
  return row?.id ?? '';
};

export async function newCustomer(nawaina: TestEnvironment, firstName = KHALED.firstName): Promise<Customer> {
  const number = inventedNumber();
  const entered = await enter(nawaina, number, await codeFor(nawaina, number));
  const body = { ...KHALED, firstName };
  const made = await ask(nawaina, 'POST', 'me', { body, token: String(entered.body.token) });
  if (made.status !== 201) throw new Error(`${made.status} ${JSON.stringify(made.body)}`);
  return { number, token: String(made.body.token), id: await idOf(nawaina, 'customers', number) };
}

/** Signed in on another phone, which ends the session of the first one. */
export async function signInAgain(nawaina: TestEnvironment, { number }: Phone, app: 'customer' | 'captain') {
  const entered = await enter(nawaina, number, await codeFor(nawaina, number, app), app);
  return String(entered.body.token);
}

export async function newCaptain(
  nawaina: TestEnvironment,
  { vehicleType = 'taxi' as VehicleType, name = 'أحمد العلي' } = {},
): Promise<Captain> {
  const number = inventedNumber();
  const plate = `حلب ${String(randomInt(1_000_000)).padStart(6, '0')}`;
  const about = ['--name', name, '--type', vehicleType, '--plate', plate];
  const { code, output } = await command(nawaina, 'captain:add', [number, ...about]);
  if (code !== 0) throw new Error(output);
  const entered = await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain');
  const id = await idOf(nawaina, 'captains', number);
  return { number, token: String(entered.body.token), id, vehicleType, plate };
}

/** What a refusal or a failure would otherwise hide. */
export function good(answer: Answer): Json {
  if (answer.status >= 300) throw new Error(`${answer.status} ${JSON.stringify(answer.body)}`);
  return answer.body;
}

export const quoteFor = (
  nawaina: TestEnvironment,
  { token }: Phone,
  { from = HERE, to = THERE, vehicleType = 'taxi' as VehicleType } = {},
) => ask(nawaina, 'POST', 'quotes', { token, body: { from, to, vehicleType } });

export const order = (nawaina: TestEnvironment, { token }: Phone, quoteId: unknown, key?: string) =>
  ask(nawaina, 'POST', 'rides', { token, body: { quoteId }, ...(key && { key }) });

export const rideOf = (nawaina: TestEnvironment, { token }: Phone, rideId: unknown) =>
  ask(nawaina, 'GET', `rides/${rideId}`, { token });

/** A new price and an order at that price. */
export async function orderNow(
  nawaina: TestEnvironment,
  customer: Phone,
  options: Parameters<typeof quoteFor>[2] = {},
): Promise<Json & { id: string }> {
  const quote = good(await quoteFor(nawaina, customer, options));
  return good(await order(nawaina, customer, quote.id)) as Json & { id: string };
}

export const answerOf = (
  nawaina: TestEnvironment,
  { token }: Phone,
  rideId: unknown,
  body: {
    question: 'new_destination' | 'in_his_car' | 'stop_reason';
    answer: 'yes' | 'no';
    quoteId?: unknown;
  },
) => ask(nawaina, 'POST', `rides/${rideId}/answers`, { token, body });

export const cancel = (nawaina: TestEnvironment, { token }: Phone, rideId: unknown) =>
  ask(nawaina, 'POST', `rides/${rideId}/cancel`, { token, body: {} });

export const setAtWork = (nawaina: TestEnvironment, { token }: Phone, atWork = true) =>
  ask(nawaina, 'POST', 'captain/work', { token, body: { atWork } });
export const workOf = (nawaina: TestEnvironment, { token }: Phone) =>
  ask(nawaina, 'GET', 'captain/work', { token });

export const sendPosition = (nawaina: TestEnvironment, { token }: Phone, place: Point, accuracy = 8) => {
  const now = new Date().toISOString();
  return ask(nawaina, 'POST', 'captain/position', {
    token,
    body: { place, accuracy, takenAt: now, sentAt: now },
  });
};

/** At work, and standing there. */
export async function works(nawaina: TestEnvironment, captain: Phone, place: Point): Promise<void> {
  good(await setAtWork(nawaina, captain));
  good(await sendPosition(nawaina, captain, place));
}

type Offer = Json & { id: string; endsAt: string };
/** What the phone of this captain rings for at this moment. */
export const offerOf = async (nawaina: TestEnvironment, captain: Phone): Promise<Offer | null> =>
  good(await workOf(nawaina, captain)).offer as Offer | null;

/** Asks again until there is something. */
export async function until<Value>(
  what: string,
  look: () => Promise<Value | null | undefined | false>,
  longest = 20_000,
): Promise<Value> {
  for (const deadline = Date.now() + longest; ; ) {
    const found = await look();
    if (found) return found;
    if (Date.now() > deadline) throw new Error(`Waited ${longest / 1_000} s in vain for: ${what}`);
    await new Promise((done) => setTimeout(done, 40));
  }
}
export const sleep = (milliseconds: number) =>
  new Promise((done) => setTimeout(done, Math.max(0, milliseconds)));

export const ring = (nawaina: TestEnvironment, captain: Phone, longest?: number) =>
  until('an offer', () => offerOf(nawaina, captain), longest);
export const accept = (nawaina: TestEnvironment, { token }: Phone, offerId: unknown, key?: string) =>
  ask(nawaina, 'POST', `captain/offers/${offerId}/accept`, { token, body: {}, ...(key && { key }) });
export const refuse = (nawaina: TestEnvironment, { token }: Phone, offerId: unknown) =>
  ask(nawaina, 'POST', `captain/offers/${offerId}/refuse`, { token, body: {} });

export type Act = 'arrive' | 'start' | 'withdraw' | 'no-show' | 'stop' | 'finish';
/** What a phone adds to every action: where it was, how well it knew that, and both times by its own clock. */
type How = {
  place?: Point | null;
  accuracy?: number | null;
  /** How long ago it happened, in seconds. */
  ago?: number;
  /** How far the clock of the phone is ahead, in seconds. */
  clock?: number;
  key?: string;
  [more: string]: unknown;
};
export function act(
  nawaina: TestEnvironment,
  { token }: Phone,
  rideId: unknown,
  what: Act,
  { place = HERE, accuracy = 8, ago = 0, clock = 0, key, ...more }: How = {},
): Promise<Answer> {
  const sent = Date.now() + clock * 1_000;
  const when = {
    happenedAt: new Date(sent - ago * 1_000).toISOString(),
    sentAt: new Date(sent).toISOString(),
  };
  const body = what === 'withdraw' ? more : { place, accuracy, ...when, ...more };
  return ask(nawaina, 'POST', `captain/rides/${rideId}/${what}`, { token, body, ...(key && { key }) });
}

/** The ride of a customer, which this captain took and brought into the state that is wanted. */
export async function rideIn(
  nawaina: TestEnvironment,
  state: 'accepted' | 'arrived' | 'in_progress',
  { customer, captain }: { customer: Customer; captain: Captain },
  options: Parameters<typeof quoteFor>[2] = {},
): Promise<{ id: string; price: number }> {
  await works(nawaina, captain, options.from ?? HERE);
  const ride = await orderNow(nawaina, customer, { vehicleType: captain.vehicleType, ...options });
  const { id } = ride;
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  const place = options.from ?? HERE;
  if (state !== 'accepted') good(await act(nawaina, captain, id, 'arrive', { place }));
  if (state === 'in_progress') {
    const { code } = good(await rideOf(nawaina, customer, id));
    good(await act(nawaina, captain, id, 'start', { place, code }));
  }
  return { id, price: Number(ride.price) };
}

/**
 * Everything the database knows about this ride and its captain happened this much earlier. Reads the
 * names of the columns from the database, so that it knows only the tables of the spec.
 */
export async function letTimePass(nawaina: TestEnvironment, rideId: string, seconds: number): Promise<void> {
  const columns = await nawaina.query<{ table: string; names: string[] }>(`
    select table_name as table, array_agg(column_name::text) as names from information_schema.columns
    where table_schema = 'public' and data_type like 'timestamp%'
      and table_name in ('rides', 'ride_prices', 'ride_events', 'ride_offers', 'ride_track', 'captain_work')
    group by table_name`);
  const which: Record<string, string> = {
    rides: `id = '${rideId}'`,
    captain_work: `captain_id = (select captain_id from rides where id = '${rideId}')`,
  };
  // In the order in which the server locks them: the ride first, the captain last.
  const order = ({ table }: { table: string }) => (table === 'rides' ? 0 : table === 'captain_work' ? 2 : 1);
  columns.sort((one, other) => order(one) - order(other));
  const changes = columns.map(({ table, names }) => {
    const sets = names.map((name) => `${name} = ${name} - interval '${seconds} seconds'`).join();
    return `update ${table} set ${sets} where ${which[table] ?? `ride_id = '${rideId}'`};`;
  });
  await nawaina.query(`begin; set local session_replication_role = replica; ${changes.join('\n')} commit;`);
}

/** The same for a captain who has no ride. */
export async function letTimePassFor(nawaina: TestEnvironment, { id }: Phone, seconds: number) {
  const columns = await nawaina.query<{ name: string }>(`
    select column_name as name from information_schema.columns
    where table_name = 'captain_work' and data_type like 'timestamp%'`);
  const sets = columns.map(({ name }) => `${name} = ${name} - interval '${seconds} seconds'`).join();
  await nawaina.query(`update captain_work set ${sets} where captain_id = '${id}'`);
}

/** Every line about this ride, in the order in which the server wrote them. */
export const eventsOf = (nawaina: TestEnvironment, rideId: string) =>
  nawaina.query<{
    kind: string;
    from: State | null;
    to: State | null;
    by: string;
    happened: Date;
    sent: Date;
  }>(
    `select kind, from_state as from, to_state as to, made_by as by, happened_at as happened, received_at as sent
     from ride_events where ride_id = $1 order by id`,
    [rideId],
  );
export const marksOf = async (nawaina: TestEnvironment, rideId: string): Promise<string[]> =>
  (await nawaina.query<{ marks: string[] }>('select marks from rides where id = $1', [rideId]))[0]?.marks ??
  [];

/** Every message of the open connection of a phone. */
export async function listen(nawaina: TestEnvironment, { token }: Phone) {
  const stop = new AbortController();
  const answer = await fetch(`${nawaina.apiUrl}/v1/live`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
    signal: stop.signal,
  });
  const messages: { event: string; data: Json }[] = [];
  let isOpen = answer.status === 200;
  const reading = (async () => {
    let text = '';
    const decoder = new TextDecoder();
    for await (const part of answer.body ?? []) {
      text += decoder.decode(part, { stream: true });
      const blocks = text.split('\n\n');
      text = blocks.pop() ?? '';
      for (const block of blocks) {
        const event = /^event: ?(.+)$/m.exec(block)?.[1] ?? 'message';
        const data = /^data: ?(.+)$/m.exec(block)?.[1];
        if (data) messages.push({ event, data: JSON.parse(data) as Json });
      }
    }
  })()
    .catch(() => {})
    .finally(() => {
      isOpen = false;
    });
  return {
    status: answer.status,
    messages,
    isOpen: () => isOpen,
    async close() {
      stop.abort();
      await reading;
    },
  };
}

export { changeSetting };

/** No ride, no quote and nobody at work, as before the first order. The owner of the database may do that. */
export async function clearStreets(nawaina: TestEnvironment): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await nawaina.query(`set session_replication_role = replica;
        truncate rides, ride_quotes, ride_prices, ride_events, ride_offers, ride_track, captain_work cascade`);
      return;
    } catch (error) {
      // The server may be looking after a ride, and PostgreSQL then ends one of the two.
      if ((error as { code?: string }).code !== '40P01' || attempt === 5) throw error;
    }
  }
}
