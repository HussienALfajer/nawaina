// S-029, AC-4: without a table, or without «حدود حلب», nobody sells this road.
import {
  addPlace,
  announced,
  chosen,
  drawAleppo,
  GARAGE,
  homeOf,
  PRICES,
  priceOf,
  quoteOf,
} from '@nawaina/test-environment/aleppo';
import { newCustomer } from '@nawaina/test-environment/rides';
import { expect, test } from 'vitest';
import { startRides } from '../rides/world.ts';

test('AC-4 the road opens with both the border and the table, and the app reads whether it is open', async () => {
  const world = await startRides();
  try {
    const { nawaina, owner } = world;
    const khaled = await newCustomer(nawaina);
    const garage = await addPlace(nawaina, owner, 'كراجات حلب', GARAGE, 'bus_station');
    const isClosed = async () => {
      expect((await homeOf(nawaina)).aleppo).toBeNull();
      expect(await quoteOf(nawaina, khaled, { to: GARAGE })).toMatchObject({
        status: 409,
        body: { code: 'outside_service_area' },
      });
    };
    await isClosed();
    expect((await drawAleppo(nawaina, owner)).status).toBe(201);
    await isClosed();
    await announced(nawaina, owner, {
      points: [{ landmarkId: garage.id, ...PRICES.garage }],
      ...{ furtherKm: 30_00, penalty: 200_00 },
    });
    expect((await homeOf(nawaina)).aleppo?.points).toMatchObject([
      { landmarkId: garage.id, name: 'كراجات حلب', ...PRICES.garage },
    ]);
    expect((await priceOf(nawaina, khaled, { to: chosen(garage) })).price).toBe(PRICES.garage.taxi);
  } finally {
    await world.close();
  }
}, 120_000);
