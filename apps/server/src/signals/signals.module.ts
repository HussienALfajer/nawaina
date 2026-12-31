import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { StaffModule } from '../staff/staff.ts';
import { CustomerFileController } from './customers.controller.ts';
import { Looking } from './looking.ts';
import { SignalController } from './signals.controller.ts';

/** Signals of fraud, suspended customers and lost phones (S-027). */
@Module({
  imports: [PhoneModule, StaffModule],
  controllers: [SignalController, CustomerFileController],
  providers: [Looking],
})
export class SignalsModule {}
