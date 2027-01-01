import 'reflect-metadata';
import { ConsoleLogger, Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import { CallsModule } from './calls/calls.module.ts';
import { CaptainsModule } from './captains/captains.module.ts';
import { CityModule } from './city/city.module.ts';
import { ComplaintsModule } from './complaints/complaints.module.ts';
import { DatabaseModule } from './database/database.ts';
import { HealthModule } from './health/health.ts';
import { ProblemFilter } from './http/problem.filter.ts';
import { ProblemError } from './http/problem.ts';
import { requestId } from './http/request-id.ts';
import { LedgerModule } from './ledger/daily-check.ts';
import { MoneyModule } from './money/money.module.ts';
import { PenaltiesModule } from './penalties/penalties.module.ts';
import { PhoneModule } from './phone/sign-in.ts';
import { RidesModule } from './rides/rides.module.ts';
import { SafetyModule } from './safety/safety.module.ts';
import { SettingsModule } from './settings/settings.module.ts';
import { SignalsModule } from './signals/signals.module.ts';
import { StaffModule } from './staff/staff.ts';
import { WritingModule } from './writing/writing.module.ts';

@Module({
  imports: [
    DatabaseModule,
    HealthModule,
    LedgerModule,
    PhoneModule,
    StaffModule,
    CityModule,
    SettingsModule,
    RidesModule,
    SafetyModule,
    WritingModule,
    CallsModule,
    ComplaintsModule,
    PenaltiesModule,
    SignalsModule,
    CaptainsModule,
    MoneyModule,
  ],
})
class AppModule {}

/** Where a captain who works sends pictures: newer papers, those of another car, and with an appeal. */
const CAPTAIN_PICTURES = ['captain/documents', 'captain/car-change', 'captain/appeals'];

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Below, because one address takes more than the others.
    bodyParser: false,
    logger: new ConsoleLogger({ json: true, logLevels: ['log', 'warn', 'error', 'fatal'] }),
  });
  app.disable('x-powered-by');
  // Only a program on this computer reaches the server (main.ts), so the address of a person is the one
  // that this program names last. The limits of the sign-in count by it.
  app.set('trust proxy', 'loopback');
  app.use(requestId);
  // A picture of 600 KB, in Base64. Everybody else sends at most 100 KB.
  for (const address of ['admin/documents', 'joining/documents', ...CAPTAIN_PICTURES]) {
    app.use(`/v1/${address}`, json({ limit: '1mb' }));
  }
  app.use(json({ limit: '100kb' }));
  app.useGlobalFilters(new ProblemFilter());
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) => {
        const fields = issues.map(({ path = [], message }) => [...path, message].join(': '));
        return new ProblemError(400, 'validation_failed', fields.join('; '));
      },
    }),
  );
  app.enableShutdownHooks();
  return app;
}
