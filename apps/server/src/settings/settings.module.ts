import { Module } from '@nestjs/common';
import { StaffModule } from '../staff/staff.ts';
import { SettingsController } from './page.ts';

@Module({ imports: [StaffModule], controllers: [SettingsController] })
export class SettingsModule {}
