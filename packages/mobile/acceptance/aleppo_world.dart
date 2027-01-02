// S-029: the road between Azaz and Aleppo, and places with doors, in the invented Nawaina of the phones. The places are
// real ones, the prices are invented.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_world.dart';

final garage = landmark(place('كراجات حلب', 37.1366, 36.2387), 'bus_station');
final university = landmark(place('جامعة حلب', 37.1183, 36.2093), 'university');
final clinic = landmark(place('مشفى الجامعة', 37.1209, 36.2122), 'hospital');
final emergency = {'id': id(71), ...place('باب الإسعاف', 37.0525, 36.5861)};
final mainDoor = {'id': id(70), ...place('المدخل الرئيسي', 37.0517, 36.5842)};
final clinics = {'id': id(72), ...place('باب العيادات', 37.0509, 36.5853)};

/// Nobody has drawn a road to these. Somewhere in Aleppo, 3 km behind the garage.
const brother = (longitude: 37.1601, latitude: 36.2271);
const atTheGarage = (longitude: 37.1368, latitude: 36.2389);

List<Json> _corners(double west, double south, double east, double north) => [
  for (final (longitude, latitude) in [(west, south), (east, south), (east, north), (west, north)])
    {'longitude': longitude, 'latitude': latitude},
];
final areaOfAzaz = _corners(36.92, 36.5, 37.18, 36.63);
final areaOfAleppo = _corners(37.0, 36.1, 37.3, 36.28);

Json _point(Json of, {required int metres, required int taxi, required int private}) => {
  for (final part in const ['name', 'longitude', 'latitude']) part: of[part],
  ...{'landmarkId': of['id'], 'metres': metres, 'taxi': taxi, 'private': private},
};
final published = [
  _point(garage, metres: 46_200, taxi: 900_00, private: 760_00),
  _point(university, metres: 49_100, taxi: 950_00, private: 800_00),
];

Json termsOf({required int penalty, int? rest}) => {
  ...{'freeMinutes': 5, 'minutePrice': 5_00, 'mostMinutes': 15, 'mostWaiting': 70_00},
  ...{'freeCancelMinutes': 2, 'lateMinutes': 5, 'penalty': penalty},
  'stopRestPercent': ?rest,
};

bool isInAleppo(Json point) => (point['latitude'] as num) < 36.28;

/// What the real server says to these places: a point of the table has its price, and everything else in Aleppo is 3 km
/// behind the garage.
Json roadPrice(Json quote, {required Json to}) {
  final from = quote['from'] as Json;
  final goes = isInAleppo(to);
  if (!goes && !isInAleppo(from)) return {'way': 'azaz', 'terms': termsOf(penalty: 50_00)};
  final isTaxi = quote['vehicleType'] == 'taxi';
  final door = goes ? to : from;
  final itself = published.where((point) => metresOf(point, door) < 60).firstOrNull;
  final point = itself ?? published.first;
  final further = itself == null ? 3000 : 0;
  final costs = point[isTaxi ? 'taxi' : 'private'] as int;
  return {
    ...{
      'way': goes ? 'to_aleppo' : 'from_aleppo',
      'metres': (point['metres'] as int) + further,
      'minutes': 55,
    },
    ...{'price': costs + further * 3, 'terms': termsOf(penalty: 200_00, rest: 50)},
    'aleppo': {
      ...{'point': point['name'], 'pointPrice': costs},
      ...{'furtherMetres': further, 'furtherPrice': further * 3},
    },
  };
}

double metresOf(Json a, Json b) {
  final x = ((a['longitude'] as num) - (b['longitude'] as num)) * 89_500;
  final y = ((a['latitude'] as num) - (b['latitude'] as num)) * 111_000;
  return (x.abs() + y.abs()).toDouble();
}

/// Khaled can order to Aleppo, and the hospital of Azaz has three doors.
World roadWorld({bool hasBeen = false, bool isSold = true}) {
  final world = World();
  world
    ..home = {
      ...world.home,
      ...{'serviceArea': areaOfAzaz, 'supportPhone': '+963212345678'},
      if (isSold) 'aleppo': {'area': areaOfAleppo, 'points': published},
    }
    ..aleppo = isSold ? [garage, university, clinic] : []
    ..landmarks = [
      for (final one in world.landmarks)
        one['name'] == hospital['name']
            ? {
                ...one,
                'doors': [mainDoor, emergency, clinics],
              }
            : one,
    ]
    ..priced = roadPrice;
  if (hasBeen) {
    final door = {...emergency, 'name': '${emergency['name']}، ${hospital['name']}'}..remove('id');
    world.rides = [world.past(1038, door, at: DateTime.now().subtract(const Duration(days: 1)))];
  }
  return world;
}

/// The last price that was asked for a yellow taxi.
Json askedOf(World world) =>
    world.to('POST quotes').map(world.bodyOf).lastWhere((quote) => quote['vehicleType'] == 'taxi');

/// Scrolls the list of the search until it stands there, as a thumb does.
Future<void> reach(WidgetTester tester, String words) async {
  await tester.scrollUntilVisible(
    shows(words),
    120,
    scrollable: find
        .byWidgetPredicate((one) => one is Scrollable && one.axisDirection == AxisDirection.down)
        .last,
  );
  await wait(tester, 600);
}

Future<void> search(WidgetTester tester) => press(tester, 'ابحث عن مكان أو معلم');
