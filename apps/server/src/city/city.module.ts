import { Module } from '@nestjs/common';
import { AreaController } from '../prices/areas.ts';
import { TariffController } from '../prices/tariffs.ts';
import { StaffModule } from '../staff/staff.ts';
import { HomeController } from './home.ts';
import { LandmarkController, LandmarkReviewController } from './landmarks.ts';
import { MapController } from './map.ts';

/** The map of a city, its places, its borders and what a ride in it costs (S-010). */
@Module({
  imports: [StaffModule],
  controllers: [
    HomeController,
    MapController,
    LandmarkController,
    LandmarkReviewController,
    TariffController,
    AreaController,
  ],
})
export class CityModule {}
