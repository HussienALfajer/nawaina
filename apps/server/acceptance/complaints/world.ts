// What the acceptance tests of S-026 share: rides that cost a commission, a team of three, and customers who paid too
// much on one ride and have a discount on the next.
import { type Complaint, complained, refunded } from '@nawaina/test-environment/complaints';
import { close } from '@nawaina/test-environment/corrections';
import { type Customer, good, newCaptain } from '@nawaina/test-environment/rides';
import { startCorrections } from '../corrections/world.ts';

export async function startComplaints() {
  const world = await startCorrections();
  const { nawaina, support, accountant } = world;
  /** A ride for `price`, for which the customer says to have paid `paid`. */
  async function complaint(price: number, paid: number, both?: Awaited<ReturnType<typeof world.both>>) {
    const ride = await world.ride(price, price, both);
    const about = await complained(nawaina, ride.customer, ride.rideId, { paid });
    return { ...ride, complaint: about as Complaint };
  }
  return {
    ...world,
    complaint,
    /** A discount of so much, from the balance of a captain who took it too much. Whoever that was comes back. */
    async discount(customer: Customer, amount: number) {
      const captain = await newCaptain(nawaina);
      const one = await complaint(100_00, 100_00 + amount, { captain, customer });
      const { state, correctionId } = await refunded(nawaina, support, one.complaint.id, 100_00 + amount);
      if (state === 'waiting') good(await close(nawaina, accountant, correctionId, 'approve'));
      return { captain, complaintId: one.complaint.id };
    },
  };
}
export type Complaints = Awaited<ReturnType<typeof startComplaints>>;
