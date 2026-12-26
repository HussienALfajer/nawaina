// The invented people, places and coaches of the page.
import type { SeatLook, SeatPlanRows } from '../src/index.ts';

const D = 'door';
const A = 'aisle';

/** Three invented coaches (COACH-7). The phone has the same: packages/mobile/lib/src/pieces. */
export const COACHES: Record<30 | 35 | 45, SeatPlanRows> = {
  30: [
    [1, null, A, D, D],
    [2, 3, A, 4, 5],
    [6, 7, A, 8, 9],
    [10, 11, A, 12, 13],
    [14, 15, A, D, D],
    [16, 17, A, D, D],
    [18, 19, A, 20, 21],
    [22, 23, A, 24, 25],
    [26, 27, 28, 29, 30],
  ],
  35: [
    [1, 2, A, 3, 4],
    [5, 6, A, 7, 8],
    [9, 10, A, 11, 12],
    [13, 14, A, 15, 16],
    [17, 18, A, D, D],
    [19, 20, A, 21, 22],
    [23, 24, A, 25, 26],
    [27, 28, A, 29, 30],
    [31, 32, 33, 34, 35],
  ],
  45: [
    [1, 2, A, 3, 4],
    [5, 6, A, 7, 8],
    [9, 10, A, 11, 12],
    [13, 14, A, 15, 16],
    [17, 18, A, 19, 20],
    [21, 22, A, D, D],
    [23, 24, A, D, D],
    [25, 26, A, 27, 28],
    [29, 30, A, 31, 32],
    [33, 34, A, 35, 36],
    [37, 38, A, 39, 40],
    [41, 42, 43, 44, 45],
  ],
};

/** The front of a coach, for the states that need no whole one. */
export const FRONT: SeatPlanRows = COACHES[45].slice(0, 3);

const TAKEN: Record<number, SeatLook> = {
  1: 'man',
  2: 'woman',
  3: 'man',
  5: 'man',
  9: 'held',
  10: 'woman',
  12: 'unsold',
  19: 'woman',
  20: 'man',
  27: 'held',
  33: 'man',
  34: 'woman',
  45: 'unsold',
};

export const lookOf = (seat: number): SeatLook => TAKEN[seat] ?? 'free';

export const PLACE_TYPES: [string, string][] = [
  ['bus_station', 'كراج'],
  ['airport', 'مطار'],
  ['landmark', 'قلعة أو أثر'],
  ['public_office', 'دائرة حكومية'],
  ['university', 'جامعة'],
  ['school', 'مدرسة'],
  ['hospital', 'مشفى'],
  ['pharmacy', 'صيدلية'],
  ['mosque', 'جامع'],
  ['church', 'كنيسة'],
  ['park', 'حديقة'],
  ['market', 'سوق'],
  ['restaurant', 'مطعم'],
  ['hotel', 'فندق'],
  ['street', 'شارع'],
  ['unknown', 'مكان آخر'],
  ['from_the_future', 'نوع لا نعرفه بعد'],
];
