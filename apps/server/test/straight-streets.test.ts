// The stand-in for the routing server, which the virtual iPhone has in place of the real one: the server must be
// able to work with it from the price to the way of the captain.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  accept,
  around,
  good,
  HERE,
  type Json,
  newCaptain,
  newCustomer,
  openCity,
  orderNow,
  rideOf,
  ring,
  sendPosition,
  THERE,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment({ city: 'straight streets', development: true });
  await openCity(nawaina, await openAccount(nawaina, 'owner', 'سليم المجرّب'));
});
afterAll(() => nawaina?.close());

test('without containers a ride has a price, a captain and a way', async () => {
  const [customer, captain] = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
  await works(nawaina, captain, around(0));
  const ride = await orderNow(nawaina, customer, { from: HERE, to: THERE });
  expect(ride.price).toBeGreaterThan(0);
  expect(ride.metres).toBeGreaterThan(500);
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  await until('the way of the captain', async () => {
    good(await sendPosition(nawaina, captain, around(0)));
    const { captain: car } = good(await rideOf(nawaina, customer, ride.id)) as { captain: Json };
    return (car.line as unknown[] | null)?.length;
  });
});
