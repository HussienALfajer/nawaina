/// The invented people, places and coaches of the page of pieces.
library;

import 'package:nawaina_mobile/src/generated/look.dart';
import 'package:nawaina_mobile/src/seat.dart';
import 'package:nawaina_mobile/src/seat_look.dart';
import 'package:nawaina_mobile/src/ticket.dart';

const _d = DoorPlace();
const _a = FreePlace();

/// A row of a coach from left to right: a number is a seat.
List<CoachPlace> _row(List<Object> places) => [
  for (final place in places)
    if (place is int) SeatPlace(place) else place as CoachPlace,
];

/// Three invented coaches (COACH-7), the same as in packages/web/pieces/examples.ts.
final Map<int, SeatPlanRows> coaches = {
  30: [
    _row([1, _a, _a, _d, _d]),
    _row([2, 3, _a, 4, 5]),
    _row([6, 7, _a, 8, 9]),
    _row([10, 11, _a, 12, 13]),
    _row([14, 15, _a, _d, _d]),
    _row([16, 17, _a, _d, _d]),
    _row([18, 19, _a, 20, 21]),
    _row([22, 23, _a, 24, 25]),
    _row([26, 27, 28, 29, 30]),
  ],
  35: [
    _row([1, 2, _a, 3, 4]),
    _row([5, 6, _a, 7, 8]),
    _row([9, 10, _a, 11, 12]),
    _row([13, 14, _a, 15, 16]),
    _row([17, 18, _a, _d, _d]),
    _row([19, 20, _a, 21, 22]),
    _row([23, 24, _a, 25, 26]),
    _row([27, 28, _a, 29, 30]),
    _row([31, 32, 33, 34, 35]),
  ],
  45: [
    _row([1, 2, _a, 3, 4]),
    _row([5, 6, _a, 7, 8]),
    _row([9, 10, _a, 11, 12]),
    _row([13, 14, _a, 15, 16]),
    _row([17, 18, _a, 19, 20]),
    _row([21, 22, _a, _d, _d]),
    _row([23, 24, _a, _d, _d]),
    _row([25, 26, _a, 27, 28]),
    _row([29, 30, _a, 31, 32]),
    _row([33, 34, _a, 35, 36]),
    _row([37, 38, _a, 39, 40]),
    _row([41, 42, 43, 44, 45]),
  ],
};

/// The front of a coach, for the states that need no whole one.
final SeatPlanRows front = coaches[45]!.sublist(0, 3);

const _taken = {
  1: SeatLook.man,
  2: SeatLook.woman,
  3: SeatLook.man,
  5: SeatLook.man,
  9: SeatLook.held,
  10: SeatLook.woman,
  12: SeatLook.unsold,
  19: SeatLook.woman,
  20: SeatLook.man,
  27: SeatLook.held,
  33: SeatLook.man,
  34: SeatLook.woman,
  45: SeatLook.unsold,
};

SeatLook lookOf(int seat) => _taken[seat] ?? SeatLook.free;

const placeTypes = {
  'bus_station': 'كراج',
  'airport': 'مطار',
  'landmark': 'قلعة أو أثر',
  'public_office': 'دائرة حكومية',
  'university': 'جامعة',
  'school': 'مدرسة',
  'hospital': 'مشفى',
  'pharmacy': 'صيدلية',
  'mosque': 'جامع',
  'church': 'كنيسة',
  'park': 'حديقة',
  'market': 'سوق',
  'restaurant': 'مطعم',
  'hotel': 'فندق',
  'street': 'شارع',
  'unknown': 'مكان آخر',
  'from_the_future': 'نوع لا نعرفه بعد',
};

final services = [
  (LookIcons.taxi, 'تكسي'),
  (LookIcons.coach, 'بولمان'),
  (LookIcons.tour, 'رحلة سياحية'),
  (LookIcons.umrah, 'عمرة'),
  (LookIcons.seat, 'مقعد'),
  (LookIcons.captain, 'كابتن'),
  (LookIcons.home, 'الرئيسية'),
  (LookIcons.tickets, 'تذاكر'),
  (LookIcons.messages, 'رسائل'),
  (LookIcons.account, 'حسابك'),
  (LookIcons.cash, 'نقدًا'),
  (LookIcons.time, 'الوقت'),
  (LookIcons.emergency, 'طوارئ'),
];

Journey journeyWith(String company) =>
    Journey(company: company, from: 'حلب', to: 'دمشق', day: 'الخميس', time: '07:30');
