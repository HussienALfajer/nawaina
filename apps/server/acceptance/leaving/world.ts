// What the acceptance tests of S-027 about deleted accounts share: rides that cost a commission, agents, and a team.
import { fadi, good as gave, office, setWords } from '@nawaina/test-environment/captains';
import { good } from '@nawaina/test-environment/rides';
import { press } from '@nawaina/test-environment/safety';
import { openAccount } from '@nawaina/test-environment/staff';
import { newWorking } from '@nawaina/test-environment/working';
import { startComplaints } from '../complaints/world.ts';

/** Two names that no other table, place or test holds. */
export const NAMES = { firstName: 'سنمار', lastName: 'العجيب' };
/** In everything that the person who leaves has written. */
export const MARK = 'كلمةسرّي';

export async function startLeaving() {
  const world = await startComplaints();
  const { nawaina } = world;
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال المجرّب');
  await setWords(nawaina, 'officeAddress', 'شارع مخترع 1');
  return {
    ...world,
    reviewer,
    /** With every paper and a photo, as the office lets somebody work. */
    working: (names = NAMES) => newWorking(nawaina, reviewer, { ...fadi(), ...names }),
    /** Pressed, and closed by the team. */
    async closedAlarm(phone: { token: string }, about: Parameters<typeof press>[2]) {
      const { id } = good(await press(nawaina, phone, about));
      gave(await office(nawaina, world.support, 'POST', `alarms/${id}/follow`, {}));
      gave(await office(nawaina, world.support, 'POST', `alarms/${id}/close`, { reason: 'ضغط بالخطأ' }));
    },
  };
}
export type Leaving = Awaited<ReturnType<typeof startLeaving>>;
