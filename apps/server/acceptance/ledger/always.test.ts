// S-004, AC-13: random sequences, compared step by step with a simple model of the ledger.
import { randomUUID } from 'node:crypto';
import * as fc from 'fast-check';
import { sql } from 'kysely';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  balanceOf,
  type OwnedAccount,
  postCommission,
  postManualAdjustment,
  postReversal,
  postSettlement,
  postTopUp,
  type Reversal,
  statementOf,
} from '../../src/ledger/ledger.ts';
import { agent, captain, company, startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(async () => {
  await world?.expectSound();
  await world?.close();
});

const LIMIT = 200_00;
/** People and shops are numbers here, so that a failure can be read. */
const PEOPLE = 3;
const who = fc.nat(PEOPLE - 1);
/** Mostly possible amounts, the edges of the limit among them, and some that must be refused. */
const amount = fc.oneof(
  { weight: 8, arbitrary: fc.integer({ min: 1, max: 260_00 }) },
  { weight: 2, arbitrary: fc.constantFrom(LIMIT, LIMIT + 1, LIMIT / 2) },
  { weight: 1, arbitrary: fc.constantFrom(0, -1, 0.5) },
);
const approver = fc.constantFrom('nobody', 'nobody', 'somebody', 'the maker');

const content = fc.oneof(
  {
    weight: 3,
    arbitrary: fc.record({ do: fc.constant('top up' as const), captain: who, agent: who, amount }),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      do: fc.constant('commission' as const),
      payer: fc.constantFrom('captain', 'company'),
      of: who,
      price: amount,
      rate: fc.constantFrom(0, 1, 333, 500, 1000, 10_000),
    }),
  },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('settlement' as const), agent: who, amount }) },
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant('adjustment' as const),
      owner: fc.constantFrom('captain', 'agent', 'company'),
      of: who,
      amount,
      takes: fc.boolean(),
      maker: who,
      approver,
      reason: fc.constantFrom('Goodwill', 'Goodwill', 'Goodwill', ' '),
    }),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      do: fc.constant('reversal' as const),
      earlierEntry: fc.nat(20),
      maker: fc.oneof(fc.constant('system'), who),
      approver: fc.constantFrom('nobody', 'somebody'),
    }),
  },
);
type Content = typeof content extends fc.Arbitrary<infer T> ? T : never;
const step = fc.oneof(
  { weight: 6, arbitrary: fc.record({ content }) },
  { weight: 1, arbitrary: fc.record({ repeat: fc.nat(20) }) },
  { weight: 1, arbitrary: fc.record({ repeatWithMore: fc.nat(20) }) },
);

/** An account of the model: what it holds as its owner sees it, and the amounts that led there. */
type Entry = {
  id: string;
  key: string;
  content: Content;
  lines: Map<OwnedAccount, number>;
  reversed: boolean;
};

class Sequence {
  /** Every entry of this sequence has this source, so that sequences can run side by side. */
  readonly id = randomUUID();
  readonly captains = Array.from({ length: PEOPLE }, () => captain());
  readonly agents = Array.from({ length: PEOPLE }, () => agent());
  readonly companies = Array.from({ length: PEOPLE }, () => company());
  readonly support = Array.from({ length: PEOPLE }, () => randomUUID());
  readonly somebody = randomUUID();
  readonly entries: Entry[] = [];
  readonly requests: { key: string; content: Content }[] = [];
  readonly #byHand = new Map<string, number>();

  ownerOf(kind: 'captain' | 'agent' | 'company', index: number): OwnedAccount {
    const list = { captain: this.captains, agent: this.agents, company: this.companies }[kind];
    return list[index] as OwnedAccount;
  }

  /** What a repeated reversal takes back must not change because entries were added since. */
  resolve(wanted: Content): Content | undefined {
    if (wanted.do !== 'reversal') return wanted;
    if (this.entries.length === 0) return undefined;
    return { ...wanted, earlierEntry: wanted.earlierEntry % this.entries.length };
  }

  send(key: string, wanted: Content): Promise<string | null> {
    const source = { type: 'support_case', id: this.id } as const;
    const request = { key };
    return world.post<string | null>((trx) => {
      switch (wanted.do) {
        case 'top up':
          return postTopUp(trx, request, {
            topUpId: this.id,
            captainId: this.ownerOf('captain', wanted.captain).ownerId,
            agentId: this.ownerOf('agent', wanted.agent).ownerId,
            amount: wanted.amount,
          });
        case 'commission':
          return postCommission(trx, request, {
            source: { type: 'ride', id: this.id },
            payer: this.ownerOf(wanted.payer, wanted.of) as ReturnType<typeof captain>,
            price: wanted.price,
            rate: wanted.rate,
          });
        case 'settlement':
          return postSettlement(trx, request, {
            settlementId: this.id,
            agentId: this.ownerOf('agent', wanted.agent).ownerId,
            amount: wanted.amount,
            supportId: this.support[0] as string,
          });
        case 'adjustment':
          return postManualAdjustment(trx, request, {
            supportCaseId: this.id,
            account: this.ownerOf(wanted.owner, wanted.of),
            amount: wanted.takes ? -wanted.amount : wanted.amount,
            supportId: this.support[wanted.maker] as string,
            approverId: this.#approverId(wanted.approver, wanted.maker),
            reason: wanted.reason,
          });
        case 'reversal':
          return postReversal(trx, request, {
            entryId: this.entries[wanted.earlierEntry]?.id as string,
            source,
            maker: this.#maker(wanted.maker),
            approverId:
              wanted.maker === 'system' ? undefined : this.#approverId(wanted.approver, wanted.maker),
            reason: 'Did not take place',
          });
      }
    });
  }

  /** The model: what must happen, without looking at the database. */
  expected(
    key: string,
    wanted: Content,
  ): { id: string } | { refused: string[] } | 'nothing' | Entry['lines'] {
    const earlier = this.entries.find((entry) => entry.key === key);
    if (earlier) {
      const same = JSON.stringify(earlier.content) === JSON.stringify(wanted);
      if (same) return { id: earlier.id };
      // With an impossible amount there are two reasons to refuse, and both are right.
      return { refused: ['idempotency_key_reused', ...(isPossible(wanted) ? [] : ['validation_failed'])] };
    }
    const lines = new Map<OwnedAccount, number>();
    const refused: string[] = [];
    if (wanted.do === 'reversal') {
      const taken = this.entries[wanted.earlierEntry] as Entry;
      if (taken.content.do === 'reversal') refused.push('not_reversible');
      if (taken.reversed) refused.push('already_reversed');
      for (const [account, amount] of taken.lines) lines.set(account, -amount);
      if (
        wanted.maker !== 'system' &&
        wanted.approver === 'nobody' &&
        this.#aboveLimit(wanted.maker, lines)
      ) {
        refused.push('second_person_required');
      }
      return refused.length > 0 ? { refused } : lines;
    }

    const amount = wanted.do === 'commission' ? wanted.price : wanted.amount;
    if (!isPossible(wanted)) return { refused: ['validation_failed'] };
    switch (wanted.do) {
      case 'top up':
        lines.set(this.ownerOf('captain', wanted.captain), amount);
        lines.set(this.ownerOf('agent', wanted.agent), amount);
        return lines;
      case 'commission': {
        const share = Number((BigInt(amount) * BigInt(wanted.rate)) / 10_000n);
        if (share === 0) return 'nothing';
        // It lowers what a captain has, and raises what a company owes.
        return lines.set(this.ownerOf(wanted.payer, wanted.of), wanted.payer === 'captain' ? -share : share);
      }
      case 'settlement':
        return lines.set(this.ownerOf('agent', wanted.agent), -amount);
      case 'adjustment': {
        const given = wanted.takes ? -amount : amount;
        // In favour of the owner: more for a captain, less to pay for an agent or a company.
        lines.set(this.ownerOf(wanted.owner, wanted.of), wanted.owner === 'captain' ? given : -given);
        if (wanted.reason.trim() === '' || wanted.approver === 'the maker') refused.push('validation_failed');
        if (wanted.approver === 'nobody' && this.#aboveLimit(wanted.maker, lines)) {
          refused.push('second_person_required');
        }
        return refused.length > 0 ? { refused } : lines;
      }
    }
  }

  remember(entry: Entry): void {
    const { content: wanted } = entry;
    if (wanted.do === 'reversal') (this.entries[wanted.earlierEntry] as Entry).reversed = true;
    this.entries.push(entry);
    if ((wanted.do !== 'reversal' && wanted.do !== 'adjustment') || wanted.maker === 'system') return;
    if (wanted.approver !== 'nobody') return;
    for (const [account, amount] of entry.lines) {
      const name = `${wanted.maker} ${account.ownerId}`;
      this.#byHand.set(name, (this.#byHand.get(name) ?? 0) + Math.abs(amount));
    }
  }

  #aboveLimit(maker: number, lines: Entry['lines']): boolean {
    return [...lines].some(
      ([account, amount]) =>
        (this.#byHand.get(`${maker} ${account.ownerId}`) ?? 0) + Math.abs(amount) > LIMIT,
    );
  }
  #maker = (maker: 'system' | number): Reversal['maker'] =>
    maker === 'system' ? 'system' : { supportId: this.support[maker] as string };
  #approverId = (approver: string, maker: number) =>
    ({ somebody: this.somebody, 'the maker': this.support[maker] })[approver];
}

const syrianDay = async () => {
  const { rows } = await sql<{
    day: string;
  }>`select (now() at time zone 'Asia/Damascus')::date::text as day`.execute(world.db);
  return rows[0]?.day;
};

async function play(steps: (typeof step extends fc.Arbitrary<infer T> ? T : never)[]): Promise<void> {
  const sequence = new Sequence();
  const day = await syrianDay();
  for (const wanted of steps) {
    let request: { key: string; content: Content } | undefined;
    if ('content' in wanted) {
      const resolved = sequence.resolve(wanted.content);
      if (resolved) sequence.requests.push({ key: randomUUID(), content: resolved });
      request = resolved && sequence.requests.at(-1);
    } else {
      const index = 'repeat' in wanted ? wanted.repeat : wanted.repeatWithMore;
      request = sequence.requests[index % sequence.requests.length];
      if (request && 'repeatWithMore' in wanted) request = { ...request, content: withMore(request.content) };
    }
    if (!request) continue;
    const { key, content: asked } = request;
    if (asked.do === 'reversal' && !sequence.entries[asked.earlierEntry]) continue;
    const expected = sequence.expected(key, asked);
    const answer = await sequence.send(key, asked).then(
      (id) => ({ id }),
      (error) => ({ refused: error.code ?? String(error) }),
    );
    const step = JSON.stringify(asked);
    if (expected === 'nothing') expect(answer, step).toEqual({ id: null });
    else if (expected instanceof Map) {
      expect(answer, step).toEqual({ id: expect.any(String) });
      const { id } = answer as { id: string };
      expect(sequence.entries.map((entry) => entry.id)).not.toContain(id);
      sequence.remember({ id, key, content: asked, lines: expected, reversed: false });
    } else if ('id' in expected) expect(answer, step).toEqual(expected);
    else {
      expect(answer, step).toEqual({ refused: expect.any(String) });
      expect(expected.refused, step).toContain((answer as { refused: string }).refused);
    }
  }
  // The limit starts again at midnight, which the model does not know.
  if ((await syrianDay()) !== day) return;

  // A refused or repeated entry left nothing behind: there are exactly the entries of the model.
  const { rows } = await sql<{ id: string; total: string; lines: number }>`
    select e.id, coalesce(sum(l.amount), 0)::text as total, count(l.*)::int as lines
    from ledger_entries e left join ledger_lines l on l.entry_id = e.id
    where e.source_id = ${sequence.id} group by e.id order by e.number`.execute(world.db);
  expect(rows.map(({ id }) => id)).toEqual(sequence.entries.map(({ id }) => id));
  for (const row of rows) {
    expect(row.total).toBe('0');
    expect(row.lines).toBeGreaterThanOrEqual(2);
  }
  await Promise.all(
    [...sequence.captains, ...sequence.agents, ...sequence.companies].map(async (account) => {
      let balance = 0;
      const amounts = sequence.entries.flatMap(({ id, lines }) => {
        const amount = lines.get(account);
        if (amount === undefined) return [];
        balance += amount;
        return [{ entryId: id, amount, balance }];
      });
      const statement = await statementOf(world.db, account);
      expect(statement.map(({ entryId, amount, balance }) => ({ entryId, amount, balance }))).toEqual(
        amounts,
      );
      expect(await balanceOf(world.db, account)).toBe(balance);
    }),
  );
}

/** A price of zero is a free ride, and an adjustment below zero is one against the owner. */
function isPossible(wanted: Content): boolean {
  if (wanted.do === 'reversal') return true;
  const amount = wanted.do === 'commission' ? wanted.price : wanted.amount;
  if (!Number.isInteger(amount)) return false;
  return amount > 0 || (amount === 0 ? wanted.do === 'commission' : wanted.do === 'adjustment');
}

/** The same request, one minor unit higher; a reversal of another entry. */
function withMore(wanted: Content): Content {
  if (wanted.do === 'reversal') {
    return { ...wanted, earlierEntry: wanted.earlierEntry === 0 ? 1 : wanted.earlierEntry - 1 };
  }
  if (wanted.do === 'commission') return { ...wanted, price: wanted.price + 1 };
  return { ...wanted, amount: wanted.amount + 1 };
}

// Four at a time, 1,000 together. A failure prints the shortest sequence that causes it.
test.concurrent.each([1, 2, 3, 4])(
  'INV-4 INV-11 random sequences agree with the model (%d of 4)',
  { timeout: 240_000 },
  async () => {
    await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 25 }), play), {
      numRuns: 250,
    });
  },
);
