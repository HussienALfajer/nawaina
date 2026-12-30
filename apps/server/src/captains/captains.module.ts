import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { StaffModule } from '../staff/staff.ts';
import { ApplicationController, DocumentController } from './application.controller.ts';
import { Applications } from './applications.ts';
import { CaptainController } from './captain.controller.ts';
import { Erasing } from './erasing.ts';
import { JoiningController } from './joining.controller.ts';
import { JoiningOnPhone } from './joining.ts';
import { WatchController } from './watch.controller.ts';
import { Watch } from './watch.ts';
import { WorkingController } from './working.controller.ts';
import { WorkingOnPhone } from './working.ts';

@Module({
  imports: [StaffModule, PhoneModule],
  controllers: [
    ApplicationController,
    DocumentController,
    CaptainController,
    WatchController,
    JoiningController,
    WorkingController,
  ],
  providers: [Applications, Erasing, JoiningOnPhone, Watch, WorkingOnPhone],
})
export class CaptainsModule {}
