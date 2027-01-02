// What the acceptance tests of S-029 share: an Azaz with prices, «حدود حلب» with its table, and phones on both sides.
import { addPlace, type Chosen, openAleppo, priceOf, savedDoors } from '@nawaina/test-environment/aleppo';
import {
  type Captain,
  type Customer,
  good,
  HERE,
  newCaptain,
  newCustomer,
  order,
  type Point,
  ring,
  type VehicleType,
  works,
} from '@nawaina/test-environment/rides';
import { startRides } from '../rides/world.ts';

export async function startAleppo() {
  const world = await startRides();
  const { nawaina, owner } = world;
  const aleppo = await openAleppo(nawaina, owner);

  /** A customer and a captain whom no other test knows. */
  async function two(vehicleType: VehicleType = 'taxi') {
    const [customer, captain] = await Promise.all([
      newCustomer(nawaina),
      newCaptain(nawaina, { vehicleType }),
    ]);
    return { customer, captain };
  }
  return {
    ...world,
    aleppo,
    two,
    /** An order on this road, and the captain standing at its beginning rings for it. */
    async ordered(
      { customer, captain }: { customer: Customer; captain: Captain },
      { from = HERE, to, stands = from }: { from?: Chosen; to: Chosen; stands?: Point },
    ) {
      await works(nawaina, captain, stands);
      const quote = await priceOf(nawaina, customer, { from, to, vehicleType: captain.vehicleType });
      const ride = good(await order(nawaina, customer, quote.id)) as { id: string; price: number };
      return { quote, ride, offer: await ring(nawaina, captain) };
    },
    /** A hospital in Azaz with three doors. Every call makes another one. */
    async hospital(name: string, place: Point, doors: { name: string; place: Point }[]) {
      const made = await addPlace(nawaina, owner, name, place, 'hospital');
      return savedDoors(nawaina, owner, made.id, {
        place,
        doors: doors.map((door) => ({ name: door.name, ...door.place })),
      });
    },
  };
}
export type AleppoWorld = Awaited<ReturnType<typeof startAleppo>>;
