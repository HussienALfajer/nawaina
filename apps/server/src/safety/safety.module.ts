import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { RidesModule } from '../rides/rides.module.ts';
import { StaffModule } from '../staff/staff.ts';
import { Alarms } from './alarms.ts';
import { DutyController } from './duty.ts';
import { AlarmPanelController } from './panel.controller.ts';
import { PhoneAlarmController } from './phone.controller.ts';
import { Sharing, SharingController } from './sharing.ts';

/** The family follows, the emergency button reaches somebody, and the team sees the streets (S-023). */
@Module({
  imports: [PhoneModule, StaffModule, RidesModule],
  controllers: [SharingController, PhoneAlarmController, DutyController, AlarmPanelController],
  providers: [Alarms, Sharing],
})
export class SafetyModule {}
