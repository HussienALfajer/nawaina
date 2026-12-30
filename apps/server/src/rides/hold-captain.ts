// A decision about a captain meets the ride or the offer that they have at this moment. The locks are taken
// in the order of everybody (ride.ts): the ride, the work, and then the captain.
import { sql } from 'kysely';
import { DRIVEN, lockCaptains, lockRide, notFound, type Trx } from './ride.ts';

/** Another ride or offer came in between the look and the lock. Nothing was done yet. */
class CameBetween extends Error {}
const TRIES = 5;

/** Begins the whole transaction again when `holdCaptain` found that something came in between. */
export async function withCaptain<Result>(attempt: () => Promise<Result>): Promise<Result> {
  for (let left = TRIES; ; left -= 1) {
    try {
      return await attempt();
    } catch (error) {
      if (!(error instanceof CameBetween) || left === 1) throw error;
    }
  }
}

/** The ride that this captain drives, and the one that they are asked for. */
async function around(trx: Trx, captainId: string): Promise<{ driven?: string; asked?: string }> {
  const [driven, asked] = [
    await trx
      .selectFrom('rides')
      .select('id')
      .where('captain_id', '=', captainId)
      .where('state', 'in', DRIVEN)
      .executeTakeFirst(),
    await trx
      .selectFrom('ride_offers')
      .select('ride_id')
      .where('captain_id', '=', captainId)
      .where('answer', 'is', null)
      .executeTakeFirst(),
  ];
  return { ...(driven && { driven: driven.id }), ...(asked && { asked: asked.ride_id }) };
}

/** Holds everything that a decision about this captain touches, until the end of the transaction. */
export async function holdCaptain(trx: Trx, captainId: string): Promise<{ isOnRide: boolean }> {
  const before = await around(trx, captainId);
  for (const ride of new Set(Object.values(before).sort())) await lockRide(trx, ride);
  await trx
    .insertInto('captain_work')
    .values({ captain_id: captainId })
    .onConflict((conflict) => conflict.column('captain_id').doNothing())
    .execute()
    .catch((error: { constraint?: string }) => {
      throw error.constraint?.endsWith('_fkey') ? notFound() : error;
    });
  await lockCaptains(trx, [captainId]);
  const now = await around(trx, captainId);
  const isHeld = (ride?: string) => !ride || ride === before.driven || ride === before.asked;
  if (!isHeld(now.driven) || !isHeld(now.asked)) throw new CameBetween();
  await lockCaptain(trx, captainId);
  return { isOnRide: now.driven !== undefined };
}

/** Enough for what changes no work: papers, a draft of another car, an appeal. */
export async function lockCaptain(trx: Trx, captainId: string): Promise<void> {
  const found = await trx
    .selectFrom('captains')
    .select('id')
    .where('id', '=', captainId)
    .modifyEnd(sql`for no key update`)
    .executeTakeFirst();
  if (!found) throw notFound();
}
