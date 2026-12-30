// S-023: what the acceptance tests of the server, of the panel and of the family page share: phones that press the
// emergency button, panels that are open, and people on duty.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import type { Point } from './city.ts';
import { ask } from './phones.ts';
import { good, HERE, type Json } from './rides.ts';
import { type Staff, send } from './staff.ts';

type Phone = { token: string };

/** Nobody has it: Syria gives out no numbers that begin like this. */
export const POLICE = '+963000000112';

/** What the owner writes on «الإعدادات», past the page. */
export async function setPolicePhone(
  nawaina: TestEnvironment,
  owner: Staff,
  policePhone: string | null = POLICE,
): Promise<void> {
  await panel(nawaina, owner, 'POST', 'settings', { policePhone });
}

/** A request of the panel, and its answer. A refusal throws. */
export async function panel(
  nawaina: TestEnvironment,
  { cookie }: Staff,
  method: string,
  path: string,
  body?: unknown,
): Promise<Json> {
  const answer = await send(nawaina, method, `admin/${path}`, {
    cookie,
    ...(body !== undefined && { body }),
  });
  const text = await answer.text();
  if (answer.status >= 300) throw new Error(`${answer.status} ${text}`);
  return text ? (JSON.parse(text) as Json) : {};
}
/** The same, when a refusal is what the test wants. */
export async function panelSays(
  nawaina: TestEnvironment,
  { cookie }: Staff,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Json }> {
  const answer = await send(nawaina, method, `admin/${path}`, {
    cookie,
    ...(body !== undefined && { body }),
  });
  const text = await answer.text();
  return { status: answer.status, body: text ? (JSON.parse(text) as Json) : {} };
}

type Press = {
  rideId?: string | null;
  place?: Point | null;
  /** Why there is no place. */
  noPlace?: 'refused' | 'unknown' | null;
  /** Of the car at the press. */
  plate?: string;
  /** How long ago the button was pressed, in seconds. */
  ago?: number;
  key?: string;
};
export function press(
  nawaina: TestEnvironment,
  { token }: Phone,
  { rideId = null, plate, place = HERE, noPlace = null, ago = 0, key }: Press = {},
) {
  const now = Date.now();
  const body = {
    rideId,
    ...(plate && { plate }),
    place,
    accuracy: place ? 8 : null,
    noPlace,
    pressedAt: new Date(now - ago * 1_000).toISOString(),
    sentAt: new Date(now).toISOString(),
  };
  return ask(nawaina, 'POST', 'alarms', { token, body, ...(key && { key }) });
}

export const moveTo = (nawaina: TestEnvironment, { token }: Phone, alarmId: unknown, place: Point | null) => {
  const now = new Date().toISOString();
  const body = {
    ...{ place, accuracy: place ? 8 : null, noPlace: place ? null : 'refused' },
    ...{ takenAt: now, sentAt: now },
  };
  return ask(nawaina, 'POST', `alarms/${alarmId}/places`, { token, body });
};
export const sayFine = (nawaina: TestEnvironment, { token }: Phone, alarmId: unknown) =>
  ask(nawaina, 'POST', `alarms/${alarmId}/fine`, { token, body: {} });
/** What the phone that pressed reads. */
export const alarmOf = async (nawaina: TestEnvironment, { token }: Phone) =>
  good(await ask(nawaina, 'GET', 'alarms/current', { token })).alarm as Json | null;

/** An open panel that says every few seconds that it is there, as the page does. */
export function openPanel(nawaina: TestEnvironment, staff: Staff, { hasSound = true } = {}) {
  const panelId = randomUUID();
  const beat = () =>
    panel(nawaina, staff, 'POST', 'presence?byItself=true', { panelId, hasSound }).catch(() => ({}));
  const first = beat();
  const timer = setInterval(() => void beat(), 3_000);
  return {
    panelId,
    ready: first,
    /** The computer went away without a word. */
    vanish: () => clearInterval(timer),
    /** The page was closed. */
    async close() {
      clearInterval(timer);
      await panel(nawaina, staff, 'POST', 'presence/leave', { panelId });
    },
  };
}
export type OpenPanel = ReturnType<typeof openPanel>;

/** What the panel of this person hears of alarms at this moment. */
export const newsOf = async (nawaina: TestEnvironment, staff: Staff) =>
  (await panel(nawaina, staff, 'GET', 'alarms/news?byItself=true')) as Json & {
    alarms: (Json & { id: string; rings: boolean })[];
  };
export const ringsAt = async (nawaina: TestEnvironment, staff: Staff, alarmId: unknown) =>
  (await newsOf(nawaina, staff)).alarms.some(({ id, rings }) => id === alarmId && rings);

/** The weekday (0 is Sunday) and the hour in Syria. */
export function inSyria(moment = new Date()): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    ...{ timeZone: 'Asia/Damascus', weekday: 'short', hour: '2-digit', hourCycle: 'h23' },
  }).formatToParts(moment);
  const of = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(of('weekday')),
    hour: Number(of('hour')),
  };
}
/** On duty now and for the two hours after this one. */
export async function putOnDuty(nawaina: TestEnvironment, owner: Staff, staff: Staff): Promise<void> {
  const { weekday, hour } = inSyria();
  const to = hour + 3 <= 24 ? hour + 3 : hour + 3 - 24;
  await panel(nawaina, owner, 'POST', 'duty', { staffId: staff.id, weekday, from: hour, to });
}

/** Everything that the database knows about this alarm happened this much earlier. The panels stay as awake. */
export async function letAlarmAge(nawaina: TestEnvironment, alarmId: unknown, seconds: number) {
  const columns = await nawaina.query<{ table: string; names: string[] }>(`
    select table_name as table, array_agg(column_name::text) as names from information_schema.columns
    where table_schema = 'public' and data_type like 'timestamp%'
      and table_name in ('alarms', 'alarm_places', 'alarm_events') group by table_name`);
  const changes = columns.map(({ table, names }) => {
    const sets = names.map((name) => `${name} = ${name} - interval '${seconds} seconds'`).join();
    return `update ${table} set ${sets} where ${table === 'alarms' ? 'id' : 'alarm_id'} = '${alarmId}';`;
  });
  await nawaina.query(`begin; set local session_replication_role = replica; ${changes.join('\n')} commit;`);
}
/** The same for every open panel of this person. */
export const letPanelsAge = (nawaina: TestEnvironment, { id }: Staff, seconds: number) =>
  nawaina.query(
    `update staff_presence set seen_at = seen_at - make_interval(secs => ${seconds}) where staff_id = $1`,
    [id],
  );

/** No alarm, nobody on duty and no open panel. */
export const quiet = (nawaina: TestEnvironment) =>
  nawaina.query(`set session_replication_role = replica;
    truncate alarms, alarm_places, alarm_events, staff_presence, duty_hours cascade`);

// --- the family

/** The secret in the address of a shared ride. */
export const tokenOf = (url: unknown): string => String(url).split('/').at(-1) ?? '';
export const share = (nawaina: TestEnvironment, { token }: Phone, rideId: unknown) =>
  ask(nawaina, 'POST', `rides/${rideId}/share`, { token, body: {} });
export const stopSharing = (nawaina: TestEnvironment, { token }: Phone, rideId: unknown) =>
  ask(nawaina, 'POST', `rides/${rideId}/share/stop`, { token, body: {} });
/** As a browser asks, that knows nothing but the address. */
export const familySees = (nawaina: TestEnvironment, url: unknown) =>
  ask(nawaina, 'GET', `shared-rides/${tokenOf(url)}`);
