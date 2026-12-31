// What the acceptance tests of S-027 about signals share: an Azaz with prices, and a team of three.
import { openAccount } from '@nawaina/test-environment/staff';
import { startRides } from '../rides/world.ts';

export async function startSignals() {
  const world = await startRides();
  return {
    ...world,
    support: await openAccount(world.nawaina, 'support', 'ريم الأحمد'),
    reviewer: await openAccount(world.nawaina, 'captainReviewer', 'جمال المجرّب'),
  };
}
export type Signals = Awaited<ReturnType<typeof startSignals>>;
