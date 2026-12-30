// What the acceptance tests of S-016 about captains share: an office with an address and a reviewer.
import { startTestEnvironment } from '@nawaina/test-environment';
import { setWords } from '@nawaina/test-environment/captains';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount } from '@nawaina/test-environment/staff';
import { startRides } from '../rides/world.ts';

export async function startOffice() {
  const nawaina = await startTestEnvironment({ development: true });
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال');
  await withoutSharedLimits(nawaina);
  await setWords(nawaina, 'officeAddress', 'شارع مخترع 1');
  return { nawaina, reviewer };
}

/** The server cannot write this line, as if the log were full. Returns how to let it write again. */
export async function withoutLine(
  { query }: Awaited<ReturnType<typeof startOffice>>['nawaina'],
  action: string,
): Promise<() => Promise<unknown>> {
  await query(`create function no_line() returns trigger language plpgsql as
    $$ begin raise exception 'no room for this line'; end $$`);
  await query(`create trigger no_line before insert on audit_log for each row
    when (new.action = '${action}') execute function no_line()`);
  return () => query('drop function no_line cascade');
}

/** S-018: the same office in an Azaz with prices, for what happens to captains who drive already. */
export async function startWorkingOffice() {
  const rides = await startRides();
  const reviewer = await openAccount(rides.nawaina, 'captainReviewer', 'جمال');
  await setWords(rides.nawaina, 'officeAddress', 'شارع مخترع 1');
  return { ...rides, reviewer };
}
