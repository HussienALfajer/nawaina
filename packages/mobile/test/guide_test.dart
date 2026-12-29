// The guide on ways that the recorded drive does not have.
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/captain/guide.dart';
import 'package:nawaina_mobile/src/captain/way.dart';
import 'package:nawaina_mobile/src/customer/map_scene.dart';

/// Metres to the east and to the north of a point.
Spot at(double east, double north) => (longitude: 37 + east / 89110, latitude: 36.5 + north / 111195);

Map<String, dynamic> step(String type, String modifier, Spot spot, int metres, {int? exit}) => {
  'type': type,
  'modifier': modifier,
  'exit': exit,
  'metres': metres,
  'at': {'longitude': spot.longitude, 'latitude': spot.latitude},
};

void main() {
  final start = DateTime(2026, 12, 29, 9);

  test('of two turns a few metres apart both are shown before the car is there', () {
    final way = Way(
      line: [at(0, 0), at(0, 200), at(6, 200), at(6, 500)],
      seconds: 60,
      turns: [
        step('depart', '', at(0, 0), 200),
        step('turn', 'right', at(0, 200), 6),
        step('turn', 'left', at(6, 200), 300),
        step('arrive', '', at(6, 500), 0),
      ],
    );
    final guide = Guide(way, since: start);
    final shown = <int>{};
    for (var second = 0; second < 30; second += 1) {
      final now = start.add(Duration(seconds: second));
      final along = second * 8.0;
      guide.found(way.spotAt(along), 5, now);
      final next = guide.nextAt(now);
      shown.add(next);
      if (next < 2) expect(way.turns[next].at, greaterThan(along - 1), reason: 'at $along m');
      if (next == 2) expect(along, greaterThan(200), reason: 'the left turn is gone before the car is there');
    }
    expect(shown, {0, 1, 2});
  });

  for (final (exit, end, leaves) in [
    (1, at(100, 210), 90.0),
    (2, at(0, 320), 0.0),
    (3, at(-100, 210), 270.0),
  ]) {
    test('exit $exit of a roundabout is drawn where it leads', () {
      final way = Way(
        line: [at(0, 0), at(0, 200), at(0, 210), end],
        seconds: 60,
        turns: [
          step('depart', '', at(0, 0), 200),
          step('roundabout', 'right', at(0, 200), 10, exit: exit),
          step('exit roundabout', 'right', at(0, 210), 100, exit: exit),
          step('arrive', '', end, 0),
        ],
      );
      expect(way.turns.single.exit, exit);
      expect(turnedBy(way.turns.single.leaves!, leaves), lessThan(20));
    });
  }

  test('a car that stands has no speed, whatever the phone finds around it', () {
    final way = Way(line: [at(0, 0), at(0, 500)], seconds: 60);
    final guide = Guide(way, since: start);
    for (var second = 0; second < 20; second += 1) {
      guide.found(at(second.isEven ? 1 : -1, 100 + (second % 3)), 8, start.add(Duration(seconds: second)));
    }
    expect(guide.speed, 0);
    expect(guide.along, closeTo(101, 4));
  });

  group('a way on which the car has not been yet', () {
    final way = Way(line: [at(0, 0), at(0, 2000)], seconds: 200);

    test('whoever drives another street far away is not on it', () {
      final guide = Guide(way, since: start);
      for (var second = 0; second < 9; second += 1) {
        guide.found(at(400, 300 + second * 11), 5, start.add(Duration(seconds: second)));
      }
      expect(guide.courseAt(start.add(const Duration(seconds: 8))), Course.off);
    });

    test('whoever stands in a yard, or drives out of it towards the street, has not left it', () {
      final guide = Guide(way, since: start);
      for (var second = 0; second < 60; second += 1) {
        final now = start.add(Duration(seconds: second));
        guide.found(at(second < 30 ? 120 : max(0, 120 - (second - 30) * 6), 5), 5, now);
        expect(guide.courseAt(now), Course.on, reason: 'after $second s');
      }
    });
  });
}
