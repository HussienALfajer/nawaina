import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { StaffModule } from '../staff/staff.ts';
import { PanelCaseController } from './panel.controller.ts';
import { PhoneCaseController } from './phone.controller.ts';

/** Complaints, forgotten things and warnings (S-026). */
@Module({
  imports: [PhoneModule, StaffModule],
  controllers: [PhoneCaseController, PanelCaseController],
})
export class ComplaintsModule {}
