// S-005, AC-13: random sequences, compared step by step with a simple model of one small coach.
// Requests of one step are sent at the same moment; what they did must fit one order of them.
import { randomUUID } from 'node:crypto';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  type ClaimState,
  changeClaims,
  claimSeats,
  type Maker,
  releaseClaims,
  type SeatClaim,
} from '../../src/seats/seats.ts';
import { customer, device, employee, inMinutes, office, type Seats, SYSTEM, startSeats } from './world.ts';

let seats: Seats;
beforeAll(async () => {
  seats = await startSeats();
});
afterAll(async () => {
  await seats?.expectOneOwnerEach();
  await seats?.close();
});

/** Two segments and three seats: small enough that the requests get in each other's way. */
const SEATS = ['1', '2', '3'];
const WITH_END = ['held', 'awaiting_payment', 'blocked'];
/** The table of docs/domain/coach.md. A new claim starts from `available`. */
const TABLE: Record<string, string[]> = {
  available: ['held', 'awaiting_payment', 'sold', 'blocked', 'allotted'],
  held: ['awaiting_payment', 'available'],
  awaiting_payment: ['payment_submitted', 'sold', 'available'],
  payment_submitted: ['sold', 'available'],
  sold: ['available'],
  blocked: ['available'],
  allotted: ['sold', 'available'],
};

const MAKERS = {
  customer: customer(),
  employee: employee(),
  'device A': device(),
  'device B': device(),
  system: SYSTEM,
} satisfies Record<string, Maker>;
type MakerName = keyof typeof MAKERS;
const maker = fc.constantFrom<MakerName>(
  ...([
    'customer',
    'employee',
    'employee',
    'employee',
    'device A',
    'device A',
    'device B',
    'system',
  ] as const),
);
const reason = fc.constantFrom('Wanted', 'Wanted', 'Wanted', '');
const state = fc.constantFrom<ClaimState>(
  ...(['held', 'awaiting_payment', 'payment_submitted', 'sold', 'blocked', 'allotted'] as const),
);

const content = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.record({
      do: fc.constant('claim' as const),
      // In any order, so that two requests can want the same seats the other way round.
      seats: fc.shuffledSubarray(SEATS, { minLength: 1 }),
      segments: fc.constantFrom({ first: 1, last: 1 }, { first: 2, last: 2 }, { first: 1, last: 2 }),
      state,
      maker,
      reason,
    }),
  },
  {
    weight: 6,
    arbitrary: fc.record({
      do: fc.constant('change' as const),
      claims: fc.uniqueArray(fc.nat(11), { minLength: 1, maxLength: 2 }),
      to: state,
      maker,
      reason,
    }),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      do: fc.constant('release' as const),
      claims: fc.uniqueArray(fc.nat(11), { minLength: 1, maxLength: 2 }),
      maker,
      reason,
    }),
  },
);
type Content = typeof content extends fc.Arbitrary<infer T> ? T : never;
const sent = fc.oneof(
  { weight: 7, arbitrary: fc.record({ content }) },
  { weight: 1, arbitrary: fc.record({ repeat: fc.nat(9) }) },
  { weight: 1, arbitrary: fc.record({ reuseKeyOf: fc.nat(9), content }) },
);
const step = fc.oneof(
  { weight: 5, arbitrary: fc.record({ send: fc.tuple(sent) }) },
  { weight: 4, arbitrary: fc.record({ atOnce: fc.array(sent, { minLength: 2, maxLength: 3 }) }) },
  { weight: 3, arbitrary: fc.record({ countdownEnds: fc.nat(11) }) },
);
type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;

/** What a request asks for once its numbers are replaced by the claims that exist. */
type Asked = (Content & { do: 'claim' }) | (Exclude<Content, { do: 'claim' }> & { names: string[] });
type Sent = { key: string; asked: Asked };
/** A claim of the model. Its name is the key of the request that made it, and its seat. */
type Claim = {
  name: string;
  seat: string;
  segments: { first: number; last: number };
  state: string;
  holder: string;
  ended: false | 'ran out' | 'released';
};
type Model = { claims: Claim[]; requests: Map<string, { asked: string; names: string[] }>; lines: number };
type Answer = { claims: string[] } | { refused: string[]; taken?: string[] };

const isValid = (claim: Claim) => claim.ended === false;
const overlap = (a: Claim['segments'], b: Claim['segments']) => a.first <= b.last && b.first <= a.last;
/** The same for the model and for the database, so that both can be compared as text. */
const written = ({ name, seat, segments, state, ended }: Claim) =>
  `${name} seat ${seat} ${segments.first}-${segments.last} ${state} ${ended || 'valid'}`;
const contentOf = (asked: Asked) =>
  JSON.stringify(asked.do === 'claim' ? { ...asked, seats: [...asked.seats].sort() } : asked);
const isBlank = (asked: Asked) => asked.reason === '';

/** What one request must do when nothing happens beside it, without looking at the database. */
function apply(model: Model, { key, asked }: Sent): { model: Model; answer: Answer } {
  const answerOf = (claims: Claim[], names: string[]) => ({
    claims: claims
      .filter(({ name }) => names.includes(name))
      .map(written)
      .sort(),
  });
  const refuse = (refused: string[], taken?: string[]) => ({ model, answer: { refused, taken } });

  const earlier = model.requests.get(key);
  if (earlier) {
    return earlier.asked === contentOf(asked)
      ? { model, answer: answerOf(model.claims, earlier.names) }
      : refuse(['idempotency_key_reused']);
  }
  const finish = (claims: Claim[], names: string[]) => {
    const requests = new Map(model.requests).set(key, { asked: contentOf(asked), names });
    const next = { claims, requests, lines: model.lines + names.length };
    return { model: next, answer: answerOf(claims, names) };
  };

  if (asked.do === 'claim') {
    const refused: string[] = [];
    const taken = asked.seats.filter((seat) =>
      model.claims.some(
        (claim) => isValid(claim) && claim.seat === seat && overlap(claim.segments, asked.segments),
      ),
    );
    if (!TABLE.available?.includes(asked.state)) refused.push('transition_refused');
    if (asked.state === 'blocked' && (asked.maker !== 'employee' || isBlank(asked))) {
      refused.push('validation_failed');
    }
    if (taken.length > 0) refused.push('seats_taken');
    if (refused.length > 0) return refuse(refused, taken.sort());
    const added = asked.seats.map((seat) => ({
      ...{ name: `${key}/${seat}`, seat, segments: asked.segments, state: asked.state as string },
      ...{ holder: asked.state === 'allotted' ? 'device A' : 'office', ended: false as const },
    }));
    return finish(
      [...model.claims, ...added],
      added.map(({ name }) => name),
    );
  }

  const to = asked.do === 'release' ? 'available' : asked.to;
  const wanted = model.claims.filter(({ name }) => asked.names.includes(name));
  const refused = wanted.flatMap((claim) => {
    if (claim.ended === 'ran out') return ['claim_expired'];
    if (claim.ended === 'released' || !TABLE[claim.state]?.includes(to)) return ['transition_refused'];
    if (claim.state === 'payment_submitted' && asked.maker !== 'employee') return ['transition_refused'];
    const mayEndAllotment =
      asked.maker === claim.holder || (to === 'available' && asked.maker === 'employee');
    if (claim.state === 'allotted' && !mayEndAllotment) return ['transition_refused'];
    return [];
  });
  if (to === 'available' && asked.maker === 'employee' && isBlank(asked)) refused.push('validation_failed');
  if (refused.length > 0) return refuse(refused);
  return finish(
    model.claims.map((claim) => {
      if (!wanted.includes(claim)) return claim;
      return to === 'available' ? { ...claim, ended: 'released' as const } : { ...claim, state: to };
    }),
    asked.names,
  );
}

const fits = (expected: Answer, seen: Answer) => {
  if ('claims' in expected || 'claims' in seen) return JSON.stringify(expected) === JSON.stringify(seen);
  const [code] = seen.refused;
  if (!code || !expected.refused.includes(code)) return false;
  return code !== 'seats_taken' || JSON.stringify(expected.taken) === JSON.stringify(seen.taken);
};

function* ordersOf<T>(items: T[]): Generator<T[]> {
  if (items.length <= 1) yield items;
  for (const [index, item] of items.entries()) {
    if (items.length <= 1) return;
    for (const rest of ordersOf([...items.slice(0, index), ...items.slice(index + 1)])) yield [item, ...rest];
  }
}

type SavedClaim = Pick<Claim, 'seat' | 'state'> &
  Claim['segments'] & { id: string; now: boolean; released: boolean };

class Sequence {
  readonly departureId: string;
  readonly until = inMinutes(60);
  readonly office = office();
  /** Names of the model for the IDs of the database, learned from the answers. */
  readonly names = new Map<string, string>();
  readonly ids = new Map<string, string>();
  readonly requests: Sent[] = [];
  model: Model = { claims: [], requests: new Map(), lines: 0 };

  constructor(departureId: string) {
    this.departureId = departureId;
  }

  /** Which request this is. Nothing, when it is about claims or requests that do not exist yet. */
  resolve(
    wanted: Step extends infer S ? (S extends { send: [infer T] } ? T : never) : never,
  ): Sent | undefined {
    if ('repeat' in wanted) return this.requests[wanted.repeat % this.requests.length];
    const key =
      'reuseKeyOf' in wanted
        ? this.requests[wanted.reuseKeyOf % this.requests.length]?.key
        : `request ${this.requests.length + 1}`;
    const asked = this.#ask(wanted.content);
    return key && asked ? { key, asked } : undefined;
  }

  #ask(wanted: Content): Asked | undefined {
    if (wanted.do === 'claim') return wanted;
    const existing = this.model.claims;
    if (existing.length === 0) return undefined;
    const names = wanted.claims.map((index) => existing[index % existing.length]?.name as string);
    // Without the numbers: 1 and 4 can be the same claim, and then it is the same request.
    return { ...wanted, claims: [], names: [...new Set(names)].sort() };
  }

  readonly #keys = new Map<string, string>();
  /** The model names its keys, the database needs a UUID. */
  keyOf(name: string): string {
    const known = this.#keys.get(name) ?? randomUUID();
    this.#keys.set(name, known);
    return known;
  }

  async send({ key, asked }: Sent): Promise<Answer> {
    const request = { key: this.keyOf(key) };
    const by = { maker: MAKERS[asked.maker], reason: asked.reason, channel: 'counter' as const };
    const endOf = (state: string) =>
      ['awaiting_payment', 'blocked'].includes(state) ? { until: this.until } : {};
    try {
      const claims = await seats.post((trx) => {
        if (asked.do === 'claim') {
          return claimSeats(trx, request, {
            ...{ departureId: this.departureId, seats: asked.seats, segments: asked.segments },
            ...{ state: asked.state, ...endOf(asked.state), ...by },
            holder: asked.state === 'allotted' ? MAKERS['device A'] : this.office,
          });
        }
        const claimIds = asked.names.map((name) => this.ids.get(name) as string);
        if (asked.do === 'release') return releaseClaims(trx, request, { claimIds, ...by });
        return changeClaims(trx, request, { claimIds, to: asked.to, ...endOf(asked.to), ...by });
      });
      if (asked.do === 'claim') for (const claim of claims) this.#learn(`${key}/${claim.seat}`, claim.id);
      return { claims: claims.map((claim) => this.#written(claim)).sort() };
    } catch (error) {
      const { code, seats: taken } = error as { code?: string; seats?: string[] };
      return { refused: [code ?? String(error)], taken: taken && [...taken].sort() };
    }
  }

  #learn(name: string, id: string): void {
    // Two claims under one name would be a request that was carried out twice.
    expect(this.ids.get(name) ?? id).toBe(id);
    this.ids.set(name, id);
    this.names.set(id, name);
  }

  #written({ id, seat, segments, state, releasedAt, isValid: valid }: SeatClaim): string {
    const ended = releasedAt ? 'released' : valid ? false : 'ran out';
    return written({ name: this.names.get(id) ?? id, seat, segments, state, holder: '', ended });
  }

  /**
   * What the database holds, read past our code, in the words of the model. A claim counts until its end has
   * passed, and also when the clock was set back behind its beginning, as Docker does by some milliseconds.
   * One that begins later than that is a fault.
   */
  async inDatabase(): Promise<string> {
    const [row] = await seats.query<{ claims: SavedClaim[]; lines: number; twice: number }>(
      `with mine as (select *, valid && tstzrange(clock_timestamp(), null)
           and lower(valid) < clock_timestamp() + interval '1 second' as now
         from seat_claims where departure_id = $1)
       select
         (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'seat', seat, 'first', lower(segments),
            'last', upper(segments) - 1, 'state', state, 'now', now, 'released', released_at is not null)),
            '[]') from mine) as claims,
         (select count(*)::int from seat_claim_changes where claim_id in (select id from mine)) as lines,
         (select count(*)::int from mine a join mine b on a.id < b.id and a.seat = b.seat
            and a.segments && b.segments and a.now and b.now) as twice`,
      [this.departureId],
    );
    expect(row?.twice, 'seats with two valid claims').toBe(0);
    const claims = (row?.claims ?? []).map(({ id, seat, first, last, state, now, released }) =>
      written({
        ...{ name: this.names.get(id) ?? id, seat, segments: { first, last }, state, holder: '' },
        ended: released ? 'released' : now ? false : 'ran out',
      }),
    );
    return describeAll(claims, row?.lines ?? 0);
  }
}
const describeAll = (claims: string[], lines: number) => [...claims.sort(), `${lines} lines`].join('\n');
const describeModel = ({ claims, lines }: Model) => describeAll(claims.map(written), lines);

async function play(steps: Step[]): Promise<void> {
  const sequence = new Sequence(await seats.departure({ segments: 2, seats: SEATS }));
  for (const wanted of steps) {
    if ('countdownEnds' in wanted) {
      const running = sequence.model.claims.filter(
        (claim) => isValid(claim) && WITH_END.includes(claim.state),
      );
      const claim = running[wanted.countdownEnds % running.length];
      if (!claim) continue;
      await seats.runOut([{ id: sequence.ids.get(claim.name) } as SeatClaim]);
      claim.ended = 'ran out';
      continue;
    }
    const together: Sent[] = [];
    for (const one of 'send' in wanted ? wanted.send : wanted.atOnce) {
      const request = sequence.resolve(one);
      if (!request) continue;
      together.push(request);
      if (!('repeat' in one)) sequence.requests.push(request);
    }
    if (together.length === 0) continue;
    const answers = await Promise.all(together.map((request) => sequence.send(request)));
    const saved = await sequence.inDatabase();

    const tried: string[] = [];
    const possible = [...ordersOf(together.map((request, index) => ({ request, index })))].flatMap(
      (order) => {
        let { model } = sequence;
        const expected: Answer[] = [];
        for (const { request, index } of order) {
          const done = apply(model, request);
          model = done.model;
          expected[index] = done.answer;
        }
        tried.push(`${JSON.stringify(expected)}\n${describeModel(model)}`);
        const agrees =
          expected.every((answer, index) => fits(answer, answers[index] as Answer)) &&
          describeModel(model) === saved;
        return agrees ? [model] : [];
      },
    );
    if (!possible[0]) {
      throw new Error(
        `No order of these requests explains what happened:\n${JSON.stringify(together, null, 1)}\n` +
          `Answers: ${JSON.stringify(answers)}\nSaved:\n${saved}\n` +
          `Possible would have been:\n${tried.join('\nor\n')}`,
      );
    }
    sequence.model = possible[0];
  }
}

// Four at a time, 1,000 together. A failure prints the shortest sequence that causes it.
test.concurrent.each([1, 2, 3, 4])(
  'INV-1 COACH-1 random sequences agree with the model (%d of 4)',
  { timeout: 240_000 },
  async () => {
    await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 20 }), play), {
      numRuns: 250,
    });
  },
);
