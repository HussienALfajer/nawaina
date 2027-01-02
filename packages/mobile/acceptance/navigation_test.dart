// S-015: the captain is led turn by turn over the recorded streets of Azaz, with everything that goes wrong on the
// way: another street, no internet, a weak position, an app that was closed. The routing server itself is asked in
// apps/server/acceptance/rides/navigation.test.ts, and the frames and the sound of a phone are in the slice.
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_test.dart' show onTheWay, typeCode;
import 'captain_world.dart';
import 'customer_world.dart' show landmark;
import 'navigation_world.dart';

const _weak = 'إشارة الموقع ضعيفة';
const _back = 'ارجع إلى الطريق المحفوظ';
const _new = 'طريق جديد';

/// Where a car is drawn.
({double longitude, double latitude}) carOn(CaptainApp app) => app.map.scene!.car!.spot;

void main() {
  setUpAll(loadFont);

  group('the next turn', () {
    testWidgets(
      'AC-1 the turn, its distance and the one after it are right during the whole drive',
      (tester) async {
        final app = await atTheStart(tester);
        final seen = <int>{};
        for (final (:at, :accuracy, :metres) in drive) {
          await second(tester, app, at, accuracy: accuracy);
          final now = bar(tester);
          final where = 'after ${metres.round()} m: $now';
          final index = indexAt(metres);
          if (index < 0) {
            expect(now, contains('سيجراز'), reason: where);
            continue;
          }
          final turn = way.told[index];
          final next = way.told.elementAtOrNull(index + 1);
          // In the last metres before a junction the bar may already say what comes behind it. Never the other way.
          final mayBeNext = turn.until - metres < 15;
          final says = barOf(tester);
          // Two turns one after the other may have the same words. Then the metres say which one is meant.
          final isTheNext =
              mayBeNext && next?.word == turn.word && ((metresIn(now) ?? 0) - (next!.at - metres)).abs() < 50;
          final isNow = says.contains(turn.word) && !isTheNext;
          if (!isNow) {
            expect(mayBeNext, isTrue, reason: 'the turn at ${turn.at.round()} is missing $where');
            // Two turns five metres apart: the second is told before the first is passed.
            if (next != null && says.contains(next.word)) seen.add(index + 1);
            continue;
          }
          seen.add(index);
          final far = turn.at - metres;
          final shown = metresIn(now);
          expect(shown, isNotNull, reason: where);
          if (shown == 0) {
            expect(far, lessThan(80), reason: 'too early $where');
          } else {
            expect(far, greaterThan(15), reason: 'too late $where');
            expect(
              (shown! - far).abs(),
              lessThan(shown >= 1000 ? 100 : 50),
              reason: 'the turn is $far m away $where',
            );
          }
          // What follows at once is said with it.
          if (next != null && next.at - turn.until < 100) {
            expect(now, contains('ثم ${next.word}'), reason: where);
          }
          if (next == null || next.at - turn.until > 150) {
            expect(now, isNot(contains('ثم ')), reason: where);
          }
        }
        // The first stands where the car starts.
        expect(seen, containsAll([for (var index = 1; index < way.told.length; index += 1) index]));
        expect(
          app.world,
          isA<NavigationWorld>().having((world) => world.asked.length, 'new ways', lessThan(2)),
        );
      },
      timeout: const Timeout(Duration(minutes: 4)),
    );

    testWidgets('AC-1 the way to the customer has its turns too', (tester) async {
      final world = NavigationWorld()
        ..landmarks = [...landmarksOfAzaz]
        ..ways = [way];
      final app = await onTheWay(tester, world: world);
      expect(world.asked, isNotEmpty, reason: 'the way with its turns was never asked for');
      expect(world.asked.first['place'], {'longitude': market['longitude'], 'latitude': market['latitude']});
      await second(tester, app, way.placeAt(100));
      expect(barOf(tester), contains('يمينًا'));
      expect(metresIn(bar(tester)), 100);
      await second(tester, app, way.placeAt(way.length - 120));
      await driveOn(tester, app, way, way.length - 110, way.length - 1);
      expect(bar(tester), contains('خالد'));
    });

    testWidgets('AC-2 an approved landmark within 30 m of a turn is named, and one further away is not', (
      tester,
    ) async {
      final near = way.placeAt(way.told[1].at, beside: -22);
      final far = way.placeAt(way.told[2].at, beside: -45);
      final world = NavigationWorld()
        ..landmarks = [
          landmark(place('مسجد قباء', near['longitude'] as double, near['latitude'] as double), 'mosque'),
          landmark(place('مدرسة النور', far['longitude'] as double, far['latitude'] as double), 'school'),
        ];
      final app = await atTheStart(tester, world: world);
      await driveOn(tester, app, way, 12, 30);
      expect(barOf(tester), contains('يمينًا، قرب مسجد قباء'));
      await driveOn(tester, app, way, 40, 120);
      expect(barOf(tester), contains('يمينًا'));
      expect(bar(tester), isNot(contains('مدرسة النور')));
    });
  });

  group('another street', () {
    testWidgets('AC-3 60 m beside the way a new one is there within 3 seconds, at the same price', (
      tester,
    ) async {
      final app = await atTheStart(tester);
      final world = app.world as NavigationWorld;
      await second(tester, app, way.placeAt(asideMetres - 60));
      await driveOn(tester, app, way, asideMetres - 50, asideMetres);
      final before = world.asked.length;
      final asked = world.requests.length;
      expect(screen(tester), contains('160 ل.س'));
      var saysNew = false;
      for (var passed = 1; passed <= 3; passed += 1) {
        await second(tester, app, asideAt);
        saysNew = saysNew || bar(tester).contains(_new);
      }
      expect(world.asked, hasLength(before + 1));
      expect(world.asked.last['place'], asideAt);
      expect(saysNew, isTrue, reason: 'nobody told the captain');
      final route = app.map.scene!.route;
      expect(route.first.longitude, closeTo(newWay.line.first['longitude'] as double, 1e-9));
      expect(route, hasLength(newWay.line.length));
      // From here on it leads along the new one.
      await second(tester, app, newWay.placeAt(30));
      await driveOn(tester, app, newWay, 40, 60);
      final next = newWay.told.firstWhere((turn) => turn.until > 60);
      expect(barOf(tester), contains(next.word));
      expect((metresIn(bar(tester))! - (next.at - 60)).abs(), lessThan(100));
      expect(world.asked, hasLength(before + 1), reason: 'one new way is enough');
      expect(screen(tester), contains('160 ل.س'));
      expect(
        world.requests.skip(asked).where((request) => request.url.path.contains('quote')),
        isEmpty,
        reason: 'a price was asked for',
      );
    });

    testWidgets('AC-3 whoever drives the way back gets a new one too', (tester) async {
      final app = await atTheStart(tester);
      final world = app.world as NavigationWorld;
      await second(tester, app, way.placeAt(1500));
      await driveOn(tester, app, way, 1510, 1600);
      final before = world.asked.length;
      for (var metres = 1600.0; metres > 1500; metres -= 10) {
        await second(tester, app, way.placeAt(metres));
      }
      expect(world.asked.length, greaterThan(before));
      // So that the new way does not begin with turning around when it can be avoided.
      expect(world.asked.last['heading'], isA<num>());
    });

    testWidgets('AC-3 without internet the app leads back to the saved way and says so', (tester) async {
      final app = await atTheStart(tester);
      final world = app.world as NavigationWorld;
      await second(tester, app, way.placeAt(asideMetres - 60));
      await driveOn(tester, app, way, asideMetres - 50, asideMetres);
      world.cut();
      for (var passed = 0; passed < 9; passed += 1) {
        await second(tester, app, asideAt);
      }
      expect(bar(tester), contains(_back));
      expect(metresIn(bar(tester)), inInclusiveRange(50, 100));
      expect(app.map.scene!.route, hasLength(way.line.length), reason: 'the saved way is gone');
      // Back on it the turns go on.
      await second(tester, app, way.placeAt(asideMetres + 60));
      await second(tester, app, way.placeAt(asideMetres + 70));
      final next = way.told[indexAt(asideMetres + 70)];
      expect(barOf(tester), contains(next.word));
      expect(bar(tester), isNot(contains(_back)));
    });

    testWidgets('AC-3 whoever turns round without internet is told to turn around', (tester) async {
      final app = await atTheStart(tester);
      await second(tester, app, way.placeAt(1500));
      await driveOn(tester, app, way, 1510, 1600);
      app.world.cut();
      for (var metres = 1600.0; metres > 1460; metres -= 10) {
        await second(tester, app, way.placeAt(metres));
        if (metres < 1550) expect(bar(tester), contains('استدر للخلف'), reason: 'at $metres m');
      }
      expect(bar(tester), allOf(contains('استدر للخلف'), contains(_back)));
      expect(
        metresIn(bar(tester)),
        isNull,
        reason: 'the car is on the saved way: no distance leads back to it',
      );
      await driveOn(tester, app, way, 1470, 1540);
      expect(bar(tester), isNot(contains(_back)));
    });

    testWidgets(
      'AC-3 no way is asked for while the server does not know yet that the customer sits in the car',
      (tester) async {
        final world = NavigationWorld();
        final app = await onTheWay(tester, world: world);
        await app.phone.standAt(meeting);
        world.cut();
        await press(tester, 'وصلت');
        await wait(tester, 1000);
        await typeCode(tester, world.code);
        expect(shows('توقفنا قبل الوجهة'), findsOneWidget, reason: screen(tester));
        final before = world.asked.length;
        final aside = {
          'longitude': (meeting['longitude'] as double) + .01,
          'latitude': (meeting['latitude'] as double) + .01,
        };
        for (var metres = 0; metres < 12; metres += 1) {
          await second(tester, app, {...aside, 'latitude': (aside['latitude'] as double) + metres * .0001});
        }
        world.restore();
        for (var passed = 0; passed < 600 && world.asked.length == before; passed += 1) {
          await app.phone.standAt(aside);
          await tester.pump(const Duration(milliseconds: 50));
        }
        expect(world.asked.length, greaterThan(before), reason: 'afterwards it has to ask');
        expect(world.askedIn.skip(before), everyElement('in_progress'));
        await wait(tester, 1000);
      },
    );

    testWidgets('AC-1 of a new way that begins with two turns close together both are told at once', (
      tester,
    ) async {
      List<double> pair(Json spot) => [spot['longitude'] as double, spot['latitude'] as double];
      final [first, second_, ...rest] = newWay.turns;
      final close = KnownWay({
        ...newWay.answer,
        'line': [for (final spot in newWay.line) pair(spot)],
        'turns': [
          {...first, 'at': pair(first['at'] as Json)},
          {...second_, 'at': pair(second_['at'] as Json), 'metres': 20},
          {
            ...second_,
            ...{'modifier': 'left', 'metres': (second_['metres'] as int) - 20},
            'at': pair(newWay.placeAt((first['metres'] as int) + 20)),
          },
          for (final turn in rest) {...turn, 'at': pair(turn['at'] as Json)},
        ],
      });
      final app = await atTheStart(tester, world: NavigationWorld()..ways = [close]);
      final world = app.world as NavigationWorld;
      await second(tester, app, way.placeAt(asideMetres - 20));
      await second(tester, app, way.placeAt(asideMetres));
      final before = world.asked.length;
      for (var passed = 0; passed < 9 && !bar(tester).contains('ثم يسارًا'); passed += 1) {
        await second(tester, app, asideAt);
        // Whatever the bar says of the new way, it never stands where the second turn has to stand.
        if (barOf(tester).length > 2) expect(bar(tester), isNot(contains('طريق جديد')));
      }
      expect(world.asked.length, greaterThan(before));
      expect(bar(tester), allOf(contains('يمينًا'), contains('ثم يسارًا')));
    });

    testWidgets('AC-3 when the internet is back the new way comes by itself', (tester) async {
      final app = await atTheStart(tester);
      final world = app.world as NavigationWorld;
      await second(tester, app, way.placeAt(asideMetres - 20));
      await second(tester, app, way.placeAt(asideMetres));
      world.cut();
      for (var passed = 0; passed < 9; passed += 1) {
        await second(tester, app, asideAt);
      }
      world.restore();
      for (var passed = 0; passed < 9; passed += 1) {
        await second(tester, app, asideAt);
      }
      expect(app.map.scene!.route, hasLength(newWay.line.length));
      expect(bar(tester), isNot(contains(_back)));
    });

    for (final (name, after) in [('5 seconds late', const Duration(seconds: 5)), ('never', null)]) {
      testWidgets('AC-3 the answer comes $name, and the captain is not left without a word', (tester) async {
        final app = await atTheStart(tester);
        final world = (app.world as NavigationWorld)..answersAfter = after;
        await second(tester, app, way.placeAt(asideMetres - 20));
        await second(tester, app, way.placeAt(asideMetres));
        for (var passed = 1; passed <= 20; passed += 1) {
          await second(tester, app, asideAt);
          // The turns of a way that the car has left would be wrong ones.
          if (passed >= 3 && app.map.scene!.route.length == way.line.length) {
            expect(bar(tester), anyOf(contains(_new), contains(_back)), reason: 'after $passed s');
          }
        }
        expect(world.asked, isNotEmpty);
        if (after == null) {
          expect(bar(tester), contains(_back));
          // The question that is still open ends by itself.
          await close(tester);
          await tester.pump(const Duration(seconds: 16));
        } else {
          expect(app.map.scene!.route, hasLength(newWay.line.length));
        }
      });
    }
  });

  testWidgets('AC-4 a weak position does not move the car to the next street, and no turn is said', (
    tester,
  ) async {
    final app = await atTheStart(tester);
    final world = app.world as NavigationWorld;
    final turn = way.told.firstWhere((turn) => turn.at > 3000);
    await second(tester, app, way.placeAt(turn.at - 330));
    await driveOn(tester, app, way, turn.at - 320, turn.at - 250);
    expect(barOf(tester), contains(turn.word));
    final before = world.asked.length;
    var last = turn.at - 250;
    for (var passed = 0; passed < 20; passed += 1) {
      final metres = turn.at - 240 + passed * 8;
      // Between the houses the phone finds itself once in this street and once in the next one.
      final found = way.placeAt(metres, beside: passed.isEven ? 45 : -45);
      await second(tester, app, found, accuracy: 60);
      final car = carOn(app);
      final (:away, :along) = way.nearest(car.longitude, car.latitude);
      expect(away, lessThan(6), reason: 'the car left its street after $passed s');
      expect(along - last, inInclusiveRange(-3, 40), reason: 'the car jumped after $passed s');
      last = along;
      if (passed < 8) continue;
      expect(bar(tester), contains(_weak), reason: 'after $passed s');
      expect(bar(tester), isNot(contains(turn.word)), reason: 'after $passed s');
    }
    expect(world.asked, hasLength(before), reason: 'a guess is no reason for a new way');
    await second(tester, app, way.placeAt(turn.at - 80));
    await second(tester, app, way.placeAt(turn.at - 70));
    expect(bar(tester), isNot(contains(_weak)));
    expect(barOf(tester), contains(turn.word));
  });

  testWidgets('AC-4 a phone that finds itself nowhere says that too', (tester) async {
    final app = await atTheStart(tester);
    await second(tester, app, way.placeAt(100));
    await second(tester, app, way.placeAt(110));
    expect(barOf(tester), contains('يمينًا'));
    await wait(tester, 15000);
    expect(bar(tester), contains(_weak));
    expect(bar(tester), isNot(contains('يمينًا')));
  });

  group('the app was closed', () {
    testWidgets('AC-5 it goes on from the present place, without internet', (tester) async {
      final app = await atTheStart(tester);
      await second(tester, app, way.placeAt(100));
      await driveOn(tester, app, way, 110, 200);
      app.world.cut();
      await close(tester);
      final again = await open(tester, world: app.world, phone: app.phone, again: true);
      await second(tester, again, way.placeAt(3000));
      await second(tester, again, way.placeAt(3010));
      final turn = way.told[indexAt(3010)];
      expect(barOf(tester), contains(turn.word));
      expect((metresIn(bar(tester))! - (turn.at - 3010)).abs(), lessThan(50));
    });

    testWidgets('AC-5 a way that came on the drive is still there', (tester) async {
      final app = await atTheStart(tester);
      await second(tester, app, way.placeAt(asideMetres - 10));
      await second(tester, app, way.placeAt(asideMetres));
      for (var passed = 0; passed < 3; passed += 1) {
        await second(tester, app, asideAt);
      }
      expect(app.map.scene!.route, hasLength(newWay.line.length));
      app.world.cut();
      await close(tester);
      final again = await open(tester, world: app.world, phone: app.phone, again: true);
      await second(tester, again, newWay.placeAt(200));
      await second(tester, again, newWay.placeAt(210));
      expect(again.map.scene!.route, hasLength(newWay.line.length));
      final turn = newWay.told.firstWhere((turn) => turn.until > 210);
      expect(barOf(tester), contains(turn.word));
    });
  });

  testWidgets('AC-6 the turn and its distance change with the next picture, without rolling', (tester) async {
    final app = await atTheStart(tester);
    await second(tester, app, way.placeAt(2700));
    await second(tester, app, way.placeAt(2710));
    final before = barOf(tester);
    await app.phone.standAt(way.placeAt(2905));
    final after = barOf(tester);
    expect(after, isNot(before));
    final frames = <List<String>>{};
    for (var frame = 0; frame < 20; frame += 1) {
      await tester.pump(const Duration(milliseconds: 16));
      frames.add(barOf(tester));
    }
    expect({for (final frame in frames) frame.join('|')}, {after.join('|')}, reason: 'something still moves');
  });

  testWidgets('AC-7 the whole way and the own car can be chosen, and the choice survives a new way', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    final app = await atTheStart(tester);
    await second(tester, app, way.placeAt(asideMetres - 10));
    await second(tester, app, way.placeAt(asideMetres));
    bool sees(Json place) {
      final view = app.map.scene!.view;
      final xs = [for (final spot in view) spot.longitude];
      final ys = [for (final spot in view) spot.latitude];
      double least(List<double> of) => of.reduce((a, b) => a < b ? a : b);
      double most(List<double> of) => of.reduce((a, b) => a > b ? a : b);
      final (x, y) = (place['longitude'] as double, place['latitude'] as double);
      return x >= least(xs) - 1e-6 && x <= most(xs) + 1e-6 && y >= least(ys) - 1e-6 && y <= most(ys) + 1e-6;
    }

    expect(sees(way.line.last), isFalse, reason: 'at first the map follows the car');
    await tester.tap(button('أظهر الطريق كله'));
    await wait(tester, 400);
    expect(sees(way.line.last), isTrue);
    expect(sees(way.line.first), isTrue);
    for (var passed = 0; passed < 4; passed += 1) {
      await second(tester, app, asideAt);
    }
    expect(app.map.scene!.route, hasLength(newWay.line.length));
    expect(sees(newWay.line.last), isTrue, reason: 'the choice is gone after a new way');
    await tester.tap(button('اتبع سيارتي'));
    await wait(tester, 400);
    expect(sees(newWay.line.last), isFalse);
    await driveOn(tester, app, newWay, 10, 40);
    expect(button('أظهر الطريق كله'), findsOneWidget);
    handle.dispose();
  });

  for (final (name, setting, textSize) in [
    ('by day', Brightness.light, 1.0),
    ('by night with the largest text', Brightness.dark, 2.0),
  ]) {
    testWidgets('AC-9 the bar can be read at arm\'s length $name', (tester) async {
      final app = await atTheStart(tester);
      tester.platformDispatcher
        ..platformBrightnessTestValue = setting
        ..textScaleFactorTestValue = textSize;
      await second(tester, app, way.placeAt(200));
      await second(tester, app, way.placeAt(205));
      expect(bar(tester), contains('ثم '));
      for (final paragraph in tester.renderObjectList<RenderParagraph>(
        find.descendant(of: nextTurn.last, matching: find.byType(RichText)),
      )) {
        final size = paragraph.text.style!.fontSize!;
        expect(size, greaterThanOrEqualTo(18), reason: paragraph.text.toPlainText());
        expect(paragraph.didExceedMaxLines, isFalse, reason: paragraph.text.toPlainText());
      }
      final box = tester.getRect(nextTurn.last);
      expect(box.left, greaterThanOrEqualTo(0));
      expect(box.right, lessThanOrEqualTo(360));
      // Nothing lies on it: neither the paper below the map nor a button.
      for (final place in [box.topLeft, box.topRight, box.bottomLeft, box.bottomRight, box.center]) {
        final inside = Offset.lerp(place, box.center, .1)!;
        expect(
          tester.hitTestOnBinding(inside).path.map((entry) => entry.target),
          contains(tester.renderObject(nextTurn.last)),
          reason: 'the bar is covered at $inside',
        );
      }
    });
  }
}
