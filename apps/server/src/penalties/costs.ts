// What a ride costs that a captain accepted and nobody drove (F013). The database works it out and keeps the amount;
// here it goes with the step that ends the ride.
import { sql } from 'kysely';
import { ProblemError } from '../http/problem.ts';
import { clockOf, closeOffers, type Moment, move, pointIn, type Ride, type Trx } from '../rides/ride.ts';

type Costs = {
  penalty: string | null;
  costs: string | null;
  why: string | null;
  accepted_at: Date;
  promised_at: Date;
  arrived_at: Date | null;
  metres: number | null;
};
/** What goes with the last step, so that the paper of this ride says the same for ever. */
const detailsOf = ({ costs, why }: Costs) => ({ costs: Number(costs), why });

async function record(trx: Trx, ride: Ride, why: 'cancelled' | 'no_show', found: Costs): Promise<void> {
  if (Number(found.costs) === 0) return;
  await trx
    .insertInto('ride_penalties')
    .values({
      ...{ ride_id: ride.id, why, accepted_at: found.accepted_at, promised_at: found.promised_at },
      ...{ arrived_at: found.arrived_at, metres: found.metres },
      // The database writes these from the ride, whatever stands here.
      ...{
        customer_id: ride.customer_id,
        captain_id: ride.captain_id as string,
        amount: Number(found.costs),
      },
    })
    .execute();
}

/** Without a captain, and for prices from before S-028, nothing. */
export async function costOfCancelling(trx: Trx, rideId: string, moment: Date): Promise<number> {
  const { rows } = await sql<Costs>`select * from cancelling_of(${rideId}, ${moment})`.execute(trx);
  return Number(rows[0]?.costs ?? 0);
}

/**
 * For the customer, or by the team for a customer who called some minutes ago. Whoever presses has read `shown`, and
 * nobody pays more than that (sentence 2 of the spec). What has become cheaper meanwhile costs less.
 */
export async function cancelRide(
  trx: Trx,
  ride: Ride,
  { shown, moment, byTeam }: { shown: number; moment?: Date; byTeam?: true },
): Promise<number> {
  const now = await clockOf(trx);
  const { rows } = await sql<Costs>`select * from cancelling_of(${ride.id}, ${moment ?? now})`.execute(trx);
  const found = rows[0]?.penalty ? rows[0] : undefined;
  const costs = Number(found?.costs ?? 0);
  if (costs > shown) {
    throw new ProblemError(409, 'cancel_costs_more', 'Cancelling costs more than was shown', { costs });
  }
  await closeOffers(trx, ride.id, 'cancelled');
  await move(trx, ride, 'cancelled', {
    ...{ kind: 'cancelled', by: 'customer', happenedAt: now },
    details: { ...(found ? detailsOf(found) : byTeam && { costs: 0 }), ...(byTeam && { byTeam }) },
  });
  if (found) await record(trx, ride, 'cancelled', found);
  return costs;
}

/** The captain leaves. Whether that is possible was decided before; here it is only about the amount. */
export async function leaveWithoutThem(
  trx: Trx,
  ride: Ride,
  when: Required<Moment>,
  marks: string[],
): Promise<void> {
  const place = when.place ? pointIn(when.place) : sql`null::geography`;
  const { rows } = await sql<Costs>`
    select * from no_show_of(${ride.id}, ${when.happenedAt}, ${place}, ${when.accuracy}::real)`.execute(trx);
  const found = rows[0]?.penalty ? rows[0] : undefined;
  await move(trx, ride, 'no_show', {
    ...{ by: 'captain', ...when, kind: 'no_show', set: { marks } },
    ...(found && { details: detailsOf(found) }),
  });
  if (found) await record(trx, ride, 'no_show', found);
}
