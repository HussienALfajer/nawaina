import { Module } from '@nestjs/common';
import { AleppoPriceController } from '../prices/aleppo.ts';
import { AreaController } from '../prices/areas.ts';
import { TariffController } from '../prices/tariffs.ts';
import { StaffModule } from '../staff/staff.ts';
import { DoorController } from './doors.ts';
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
    AleppoPriceController,
    DoorController,
  ],
})
export class CityModule {}
