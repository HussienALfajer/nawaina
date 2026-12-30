import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { RidesModule } from '../rides/rides.module.ts';
import { StaffModule } from '../staff/staff.ts';
import { AgentController } from './agent.controller.ts';
import { CaptainMoneyController } from './captain.controller.ts';
import { CorrectionsController } from './corrections.controller.ts';
import { MoneyController } from './office.controller.ts';

@Module({
  imports: [PhoneModule, StaffModule, RidesModule],
  controllers: [AgentController, CaptainMoneyController, MoneyController, CorrectionsController],
})
export class MoneyModule {}
