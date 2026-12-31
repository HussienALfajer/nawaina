import { Module } from '@nestjs/common';
import { AboutController } from '../phone/about.ts';
import { LeavingController } from '../phone/leaving.controller.ts';
import { PhoneModule } from '../phone/sign-in.ts';
import { Secrets } from '../staff/secrets.ts';
import { StaffModule } from '../staff/staff.ts';
import { RideAdminController } from './admin.ts';
import { CaptainRideController } from './captain.controller.ts';
import { CaptainRides } from './captain-rides.ts';
import { CustomerRideController } from './customer.controller.ts';
import { CustomerRides } from './customer-rides.ts';
import { Live } from './live.ts';
import { Search } from './search.ts';

/** From the order to the cash (S-012). */
@Module({
  imports: [PhoneModule, StaffModule],
  controllers: [
    AboutController,
    LeavingController,
    CustomerRideController,
    CaptainRideController,
    RideAdminController,
  ],
  providers: [Secrets, CustomerRides, CaptainRides, Live, Search],
  exports: [Live],
})
export class RidesModule {}
