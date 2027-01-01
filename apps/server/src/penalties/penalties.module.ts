import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { StaffModule } from '../staff/staff.ts';
import { PanelPenaltyController } from './panel.controller.ts';
import { PhonePenaltyController } from './phone.controller.ts';

/** What a captain who was let down is owed, and who decides about it (S-028). */
@Module({
  imports: [PhoneModule, StaffModule],
  controllers: [PhonePenaltyController, PanelPenaltyController],
})
export class PenaltiesModule {}
