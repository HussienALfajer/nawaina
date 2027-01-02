import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { Problem } from '../http/problem.ts';
import { aleppoForPhones, nextAleppoRise } from '../prices/aleppo.ts';
import { areaInForce, nextDearerBorder, nextOtherAleppo } from '../prices/areas.ts';
import { nextRise } from '../prices/tariffs.ts';
import { PAUSE_REASONS, settingAt } from '../settings/settings.ts';
import { CityPlace } from './place.ts';

const Moment = z.iso.datetime();
const Home = z
  .object({
    now: Moment,
    supportPhone: z.string().nullable(),
    policePhone: z
      .string()
      .nullish()
      .describe('What the emergency button calls. Without it there is no button.'),
    office: z
      .object({ address: z.string(), hours: z.string().nullable() })
      .optional()
      .describe(
        'Where somebody helps whoever wants to become a captain. Absent before the team has written it.',
      ),
    announcement: z.object({ text: z.string(), until: Moment }).nullable(),
    ordersPaused: z.object({ reason: z.enum(PAUSE_REASONS) }).nullable(),
    pricesRiseAt: Moment.nullable().describe(
      'From the approval of a dearer tariff, border or price to Aleppo until it starts (INV-8).',
    ),
    captainsPerRound: z.int().describe('How many captains are asked at once.'),
    serviceArea: z
      .array(CityPlace)
      .nullable()
      .describe('Where rides begin and end, as a closed line. Null before the owner has drawn it.'),
    aleppo: z
      .object({
        area: z.array(CityPlace).describe('«حدود حلب», as a closed line.'),
        points: z.array(
          z
            .object({
              landmarkId: z.uuid(),
              name: z.string(),
              ...CityPlace.shape,
              metres: z.int().describe('By road from the middle of Azaz.'),
              ...{ taxi: z.int().describe('In minor units, for the whole car.'), private: z.int() },
            })
            .meta({ id: 'PublishedPrice' }),
        ),
      })
      .meta({ id: 'RoadToAleppo' })
      .nullish()
      .describe('One published price between Azaz and Aleppo (RIDE-43). Null while nobody sells this road.'),
    resendOrderMinutes: z.int().describe('How long an order without an answer is sent again by itself.'),
  })
  .meta({ id: 'Home' });
type Home = z.infer<typeof Home>;

/** What everybody who opens the customer app is told. Nothing in it is about a person. */
@Controller('v1/home')
export class HomeController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @ApiOperation({ operationId: 'getHome' })
  @ApiResponse({ status: 200, description: 'The news, and what the app needs to know', standardSchema: Home })
  @ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem })
  async read(): Promise<Home> {
    const db = this.#database;
    const [
      supportPhone,
      policePhone,
      address,
      hours,
      announcement,
      ordersPaused,
      resendOrderMinutes,
      captainsPerRound,
      area,
      { now, startsAt },
      border,
      aleppo,
      aleppoRise,
      aleppoBorder,
    ] = await Promise.all([
      settingAt(db, 'supportPhone'),
      settingAt(db, 'policePhone'),
      settingAt(db, 'officeAddress'),
      settingAt(db, 'officeHours'),
      settingAt(db, 'announcement'),
      settingAt(db, 'ordersPaused'),
      settingAt(db, 'resendOrderMinutes'),
      settingAt(db, 'captainsPerRound'),
      areaInForce(db, 'serviceArea'),
      nextRise(db),
      nextDearerBorder(db),
      aleppoForPhones(db),
      nextAleppoRise(db),
      nextOtherAleppo(db),
    ]);
    return {
      ...{ now: now.toISOString(), supportPhone, policePhone, ordersPaused, resendOrderMinutes },
      ...{ captainsPerRound, serviceArea: area, aleppo },
      ...(address ? { office: { address, hours } } : {}),
      announcement: announcement && new Date(announcement.until) > now ? announcement : null,
      // Whichever comes first.
      pricesRiseAt:
        [startsAt, border, aleppoRise, aleppoBorder].filter((at) => at !== null).sort()[0] ?? null,
    };
  }
}
