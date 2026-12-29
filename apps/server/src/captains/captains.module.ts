import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { StaffModule } from '../staff/staff.ts';
import { ApplicationController, DocumentController } from './application.controller.ts';
import { Applications } from './applications.ts';
import { CaptainController } from './captain.controller.ts';
import { Erasing } from './erasing.ts';

@Module({
  imports: [StaffModule, PhoneModule],
  controllers: [ApplicationController, DocumentController, CaptainController],
  providers: [Applications, Erasing],
})
export class CaptainsModule {}
