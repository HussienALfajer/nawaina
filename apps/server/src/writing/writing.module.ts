import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { StaffModule } from '../staff/staff.ts';
import { ByTime } from './by-time.ts';
import { PanelChatController } from './panel.controller.ts';
import { PhoneChatController } from './phone.controller.ts';
import { RatingController } from './rating.controller.ts';

/** Customer, captain and team write to each other, and both sides rate (S-024). */
@Module({
  imports: [PhoneModule, StaffModule],
  controllers: [PhoneChatController, RatingController, PanelChatController],
  providers: [ByTime],
})
export class WritingModule {}
