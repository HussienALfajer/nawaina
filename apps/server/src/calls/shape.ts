// A call as each of the two phones sees it, inside its ride.
import { sql } from 'kysely';
import { z } from 'zod';
import { hasRelay, Relay, relayFor } from './relay.ts';

const Moment = z.iso.datetime();
export const SIGNAL_KINDS = ['offer', 'answer', 'candidate', 'again'] as const;
export const SignalKind = z
  .enum(SIGNAL_KINDS)
  .describe('`again`: the other phone asks for a new offer.')
  .meta({ id: 'CallSignalKind' });
export const Round = z.int().min(1).max(100_000);

const ENDS = [
  ...(['done', 'no_answer', 'refused', 'not_reachable'] as const),
  ...(['withdrawn', 'lost', 'phone_call', 'ride_over'] as const),
] as const;
export type CallEnd = (typeof ENDS)[number];
/** Without a name of its own: the Dart client cannot read a named one that may be null. */
export const CallEnd = z.enum(ENDS);

export const RideCall = z
  .object({
    id: z.uuid(),
    isMine: z.boolean().describe('Whether this phone called.'),
    startedAt: Moment,
    rangAt: Moment.nullable(),
    answeredAt: Moment.nullable(),
    endedAt: Moment.nullable(),
    how: CallEnd.nullable().describe('How it ended. A caller never reads `refused`, but `no_answer`.'),
    ringsUntil: Moment,
    reconnectSeconds: z.int().describe('So long a call waits for a network that is gone.'),
    relay: Relay.nullable().describe('Null once it has ended.'),
    signals: z
      .array(
        z
          .object({ number: z.int(), round: Round, kind: SignalKind, text: z.string() })
          .meta({ id: 'CallSignal' }),
      )
      .describe('What the other phone says to connect. A phone keeps the highest number that it has heard.'),
  })
  .meta({ id: 'RideCall' });
export type RideCall = z.infer<typeof RideCall>;

/** For the shape of a ride. Older apps know neither. */
export const CallFields = {
  canCall: z.boolean().nullish().describe('Whether these two can call each other inside the app now.'),
  call: RideCall.nullish().describe('The one that runs, or the last one of these two on this ride.'),
};

type Side = 'customer' | 'captain';
type Found = Omit<RideCall, 'isMine' | 'relay'> & { caller: Side };

/** Of the ride in `r`: whether calls are open at all. */
export const callsAreOpen = sql<boolean>`(setting_at('callsOpen') = 'true'::jsonb)`;

/** Of the ride in `r`, with its present or last captain. */
export const callOf = (side: Side) => sql<Found | null>`(
  select json_build_object('id', k.id, 'caller', k.caller, 'startedAt', k.started_at, 'rangAt', k.rang_at,
    'answeredAt', k.answered_at, 'endedAt', k.ended_at, 'how', k.how,
    'ringsUntil', k.started_at + make_interval(secs => number_setting('callRingSeconds')),
    'reconnectSeconds', number_setting('callReconnectSeconds'),
    'signals', coalesce((
      select json_agg(json_build_object('number', s.number, 'round', s.round, 'kind', s.kind, 'text', s.text)
        order by s.number)
      from call_signals s
      where s.call_id = k.id and s.side <> ${side}
        and s.round = (select max(o.round) from call_signals o where o.call_id = k.id and o.kind = 'offer')
        -- A way is of use only together with what it belongs to.
        and (s.kind <> 'candidate' or exists (select from call_signals d
          where d.call_id = k.id and d.side = s.side and d.round = s.round and d.kind in ('offer', 'answer')))
    ), '[]'::json))
  from calls k where k.ride_id = r.id and k.captain_id = r.captain_id
  order by k.started_at desc limit 1)`;

export function callFor(found: Found | null, side: Side): RideCall | null {
  if (!found) return null;
  const { caller, how, startedAt, ...rest } = found;
  const moment = (at: string | null) => at && new Date(at).toISOString();
  const isMine = caller === side;
  return {
    ...rest,
    isMine,
    startedAt: moment(startedAt) as string,
    ringsUntil: moment(rest.ringsUntil) as string,
    ...{ rangAt: moment(rest.rangAt), answeredAt: moment(rest.answeredAt), endedAt: moment(rest.endedAt) },
    // Whoever refuses does not have to explain it.
    how: isMine && how === 'refused' ? 'no_answer' : how,
    relay: how === null ? relayFor({ id: rest.id, startedAt: new Date(startedAt) }, side) : null,
  };
}

export const canCall = (chat: { isOpen: boolean } | null, isOpen: boolean): boolean =>
  Boolean(chat?.isOpen) && isOpen && hasRelay();
