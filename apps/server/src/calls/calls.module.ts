import { Module } from '@nestjs/common';
import { PhoneModule } from '../phone/sign-in.ts';
import { CallsController } from './calls.controller.ts';
import { Calls } from './calls.ts';

/** Customer and captain call each other inside the app (S-025). */
@Module({ imports: [PhoneModule], controllers: [CallsController], providers: [Calls] })
export class CallsModule {}
