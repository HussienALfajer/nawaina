import 'reflect-metadata';
import { ConsoleLogger, Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CityModule } from './city/city.module.ts';
import { DatabaseModule } from './database/database.ts';
import { HealthModule } from './health/health.ts';
import { ProblemFilter } from './http/problem.filter.ts';
import { ProblemError } from './http/problem.ts';
import { requestId } from './http/request-id.ts';
import { LedgerModule } from './ledger/daily-check.ts';
import { PhoneModule } from './phone/sign-in.ts';
import { RidesModule } from './rides/rides.module.ts';
import { SettingsModule } from './settings/settings.module.ts';
import { StaffModule } from './staff/staff.ts';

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
  ],
})
class AppModule {}

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({ json: true, logLevels: ['log', 'warn', 'error', 'fatal'] }),
  });
  app.disable('x-powered-by');
  // Only a program on this computer reaches the server (main.ts), so the address of a person is the one
  // that this program names last. The limits of the sign-in count by it.
  app.set('trust proxy', 'loopback');
  app.use(requestId);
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
