// S-013: what a customer sees and what the app sends, from the home page to the receipt, with every way in
// which a ride and a connection end. The real server and a real phone are in customer_ride.dart.
import 'dart:convert';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_world.dart';
import 'pictures.dart';

/// Khaled has been to the hospital before, and orders a car there.
World beenBefore() {
  final world = World();
  world.rides = [world.past(1038, hospital, at: DateTime.now().subtract(const Duration(days: 1)))];
  return world;
}

Future<Customer> ordered(WidgetTester tester, {World? world}) async {
  final customer = await open(tester, world: world ?? beenBefore());
  await press(tester, 'مستشفى الحكمة التخصصي');
  await pull(tester);
  await wait(tester, 1500);
  expect(customer.world.ride, isNotNull);
  return customer;
}

void main() {
  setUpAll(loadFont);

  group('ordering', () {
    testWidgets('AC-1 to a place of before: the place, then the pull', (tester) async {
      final handle = tester.ensureSemantics();
      final Customer(:world) = await open(tester, world: beenBefore());
      expect(screen(tester), contains('إلى أين يا خالد؟'));
      await press(tester, 'مستشفى الحكمة التخصصي');
      for (final text in ['من', 'إلى', 'مستشفى الحكمة التخصصي', 'تكسي أصفر', 'سيارة خاصة']) {
        expect(screen(tester), contains(text));
      }
      expect(says(tester, '160'), isTrue);
      expect(says(tester, '150'), isTrue);
      expect(world.to('POST rides'), isEmpty);
      await pull(tester);
      final order = world.to('POST rides').single;
      final quote = world
          .to('POST quotes')
          .map(world.bodyOf)
          .firstWhere((quote) => quote['vehicleType'] == 'taxi');
      expect(world.bodyOf(order)['quoteId'], world.ride!['quoteId']);
      expect(world.ride!['vehicleType'], 'taxi');
      expect((quote['to'] as Map)['longitude'], hospital['longitude']);
      expect(((quote['from'] as Map)['latitude'] as num).toDouble(), closeTo(herePlace.latitude, 1e-6));
      expect(screen(tester), contains('نسأل أقرب 3 كباتن إليك'));
      handle.dispose();
    });

    testWidgets('AC-1 the other car is ordered at its own price', (tester) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      await press(tester, 'سيارة خاصة');
      await pull(tester);
      expect(world.ride!['vehicleType'], 'private');
      expect(world.ride!['price'], 150_00);
    });

    testWidgets('AC-1 somebody new finds the nearest places, home and work', (tester) async {
      await open(tester);
      expect(screen(tester), contains('الأقرب إليك'));
      expect(shows('سوق الخضار'), findsOneWidget);
      // Nothing is saved for home yet, so it is asked for and kept.
      await press(tester, 'البيت');
      expect(screen(tester), contains('أين البيت؟'));
    });

    for (final location in [Location.refused, Location.off]) {
      testWidgets('AC-2 with the location ${location.name} the pickup point is asked for first', (
        tester,
      ) async {
        final Customer(:world, :map) = await open(tester, world: beenBefore(), location: location);
        expect(screen(tester), contains('فلا نعرف مكانك'));
        expect(screen(tester), contains('شغّل الموقع'));
        await press(tester, 'مستشفى الحكمة التخصصي');
        expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
        expect(world.to('POST rides'), isEmpty);
        await map.moveTo(tester, 37.0423, 36.5856);
        await press(tester, 'يلتقيني هنا');
        await pull(tester);
        final from = world.ride!['from'] as Map;
        expect(from['longitude'], closeTo(37.0423, 1e-6));
        expect(from['name'], 'مسجد قباء');
      });
    }

    testWidgets('AC-3 a pin has the name of the nearest place, and a note reaches the captain', (
      tester,
    ) async {
      final Customer(:world, :map) = await open(tester);
      await press(tester, 'على الخريطة');
      expect(screen(tester), contains('حرّك الخريطة تحت الدبوس'));
      // 60 m from the market, and then far from everything that has a name.
      await map.moveTo(tester, 37.047307, 36.5913);
      expect(screen(tester), contains('قرب سوق الخضار'));
      await press(tester, 'هنا وجهتي');
      expect(screen(tester), contains('قرب سوق الخضار'));
      await press(tester, 'ملاحظة للكابتن');
      await tester.enterText(find.byType(EditableText).last, 'أنا عند الباب الخلفي');
      await wait(tester, 300);
      await press(tester, 'تمام');
      expect(screen(tester), contains('أنا عند الباب الخلفي'));
      await pull(tester);
      expect(world.bodyOf(world.to('POST rides').single)['note'], 'أنا عند الباب الخلفي');
      expect((world.ride!['to'] as Map)['name'], 'قرب سوق الخضار');
    });
  });

  group('where it begins', () {
    Json from(World world) => ((world.ride!['from'] as Map).cast<String, dynamic>());
    final azaz = [
      for (final (longitude, latitude) in [(36.92, 36.5), (37.18, 36.5), (37.18, 36.63), (36.92, 36.63)])
        {'longitude': longitude, 'latitude': latitude},
    ];

    testWidgets('AC-2 the next order begins where the phone is then, without the note of before', (
      tester,
    ) async {
      var phone = at(herePlace.longitude, herePlace.latitude);
      final Customer(:world, :map) = await open(tester, world: beenBefore(), phoneSays: () => phone);
      // The meeting point of the first ride was chosen by hand.
      await press(tester, 'ابحث عن مكان أو معلم');
      await press(tester, 'غيّر');
      await map.moveTo(tester, 37.0540614, 36.587);
      await press(tester, 'يلتقيني هنا');
      await press(tester, 'سوق الخضار');
      await press(tester, 'ملاحظة للكابتن');
      await tester.enterText(find.byType(EditableText).last, 'أنا عند الباب الخلفي');
      await press(tester, 'تمام');
      await pull(tester);
      await wait(tester, 1000);
      expect(from(world)['longitude'], closeTo(37.0540614, 1e-6));
      world
        ..accept()
        ..arrive()
        ..start();
      phone = at(37.047307, 36.590766);
      world.finish();
      await wait(tester, 3600);
      await press(tester, 'تمام');
      await wait(tester, 1000);
      await press(tester, 'مستشفى الحكمة التخصصي');
      await pull(tester);
      await wait(tester, 1000);
      expect(from(world)['longitude'], closeTo(37.047307, 1e-6));
      expect(world.ride!['note'], isNull);
    });

    testWidgets('AC-2 after an hour elsewhere the phone looks again', (tester) async {
      var phone = at(herePlace.longitude, herePlace.latitude);
      final Customer(:world) = await open(tester, world: beenBefore(), phoneSays: () => phone);
      await press(tester, 'رحلاتي');
      await wait(tester, 60_000);
      phone = at(37.047307, 36.590766);
      await press(tester, 'الرئيسية');
      await press(tester, 'مستشفى الحكمة التخصصي');
      await pull(tester);
      await wait(tester, 1000);
      expect(from(world)['longitude'], closeTo(37.047307, 1e-6));
    });

    testWidgets('AC-2 nobody orders to the place of before while the phone still looks', (tester) async {
      var phone = at(herePlace.longitude, herePlace.latitude);
      var takes = Duration.zero;
      final Customer(:world) = await open(
        tester,
        world: beenBefore(),
        phoneSays: () async {
          await Future<void>.delayed(takes);
          return phone;
        },
      );
      await wait(tester, 180_000);
      phone = at(37.047307, 36.590766);
      takes = const Duration(seconds: 5);
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(screen(tester), contains('نحدّد مكانك'));
      expect(shows('اسحب لتطلب'), findsNothing);
      await wait(tester, 5000);
      await pull(tester);
      await wait(tester, 1000);
      expect(from(world)['longitude'], closeTo(37.047307, 1e-6));
    });

    testWidgets('AC-2 a phone that does not find itself again asks with the map', (tester) async {
      var phone = at(herePlace.longitude, herePlace.latitude);
      final Customer(:world, :map) = await open(tester, world: beenBefore(), phoneSays: () => phone);
      await wait(tester, 180_000);
      phone = {'state': 'off'};
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
      await map.moveTo(tester, 37.0423, 36.5856);
      await press(tester, 'يلتقيني هنا');
      await pull(tester);
      await wait(tester, 1000);
      expect(from(world)['longitude'], closeTo(37.0423, 1e-6));
      expect((world.ride!['to'] as Map)['name'], hospital['name']);
    });

    testWidgets('AC-2 the middle of the city is nobody\'s pickup point', (tester) async {
      final Customer(:world, :map) = await open(tester, world: beenBefore(), location: Location.off);
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(shows('يلتقيني هنا'), findsNothing);
      await tester.tapAt(const Offset(180, 590));
      await wait(tester, 1000);
      expect(world.to('POST quotes'), isEmpty);
      await map.moveTo(tester, 37.0423, 36.5856);
      await press(tester, 'يلتقيني هنا');
      expect(world.to('POST quotes'), isNotEmpty);
    });

    testWidgets('AC-2 a place that the phone only guesses is shown, and the customer confirms it', (
      tester,
    ) async {
      final Customer(:world) = await open(
        tester,
        world: beenBefore(),
        phoneSays: () => at(herePlace.longitude, herePlace.latitude, accuracy: 1800),
      );
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
      await press(tester, 'يلتقيني هنا');
      expect(world.to('POST quotes'), isNotEmpty);
    });

    testWidgets('AC-4 somebody abroad is asked for the pickup point in the city', (tester) async {
      final world = beenBefore();
      world.home = {...world.home, 'serviceArea': azaz};
      final Customer(:map) = await open(tester, world: world, phoneSays: () => at(37.9, 36.2));
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
      await map.moveTo(tester, 37.0423, 36.5856);
      await press(tester, 'يلتقيني هنا');
      await pull(tester);
      expect(from(world)['name'], 'مسجد قباء');
    });

    testWidgets('AC-4 a pickup point outside is the end that has to change', (tester) async {
      final world = beenBefore();
      world.home = {...world.home, 'serviceArea': azaz};
      final Customer(:map) = await open(tester, world: world, location: Location.off);
      world.refusals['POST quotes'] = (409, {'code': 'outside_service_area'});
      await press(tester, 'مستشفى الحكمة التخصصي');
      await map.moveTo(tester, 37.3, 36.58);
      await press(tester, 'يلتقيني هنا');
      expect(screen(tester), contains('هذا المكان خارج منطقتنا الآن.'));
      expect(shows('غيّر الوجهة'), findsNothing);
      world.refusals.clear();
      await tester.tap(shows('غيّر مكان الالتقاء').first);
      await wait(tester, 1100);
      expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
    });

    testWidgets('AC-2 changing the pickup point in the search orders nothing of before', (tester) async {
      final Customer(:world, :map) = await open(tester, world: beenBefore(), location: Location.off);
      await press(tester, 'مستشفى الحكمة التخصصي');
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 1000);
      await press(tester, 'ابحث عن مكان أو معلم');
      await press(tester, 'غيّر');
      await map.moveTo(tester, 37.0423, 36.5856);
      await press(tester, 'يلتقيني هنا');
      expect(world.to('POST quotes'), isEmpty);
      expect(shows('اسحب لتطلب'), findsNothing);
    });

    testWidgets('AC-8 after a broken car the next one comes to where the customer stands now', (
      tester,
    ) async {
      var phone = at(herePlace.longitude, herePlace.latitude);
      final Customer(:world, :map) = await open(tester, world: beenBefore(), phoneSays: () => phone);
      await press(tester, 'مستشفى الحكمة التخصصي');
      await pull(tester);
      await wait(tester, 1000);
      world
        ..accept()
        ..arrive()
        ..start();
      await wait(tester, 130_000);
      phone = {'state': 'off'};
      world.change({
        ...{'state': 'cancelled', 'endedBy': 'captain', 'price': 0},
        'stop': {'reason': 'car_broken', 'isDisputed': false, 'at': null},
      });
      await wait(tester, 3500);
      await press(tester, 'اطلب سيارة من هنا');
      // The phone does not know, so the start of the last ride is not taken for it.
      expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
      expect(shows('يلتقيني هنا'), findsNothing);
      await map.moveTo(tester, 37.047307, 36.590766);
      await press(tester, 'يلتقيني هنا');
      await pull(tester);
      await wait(tester, 1000);
      expect(from(world)['longitude'], closeTo(37.047307, 1e-6));
      expect((world.ride!['to'] as Map)['name'], hospital['name']);
    });

    testWidgets('AC-3 a pin far from every place has the name of the street', (tester) async {
      final Customer(:world, :map) = await open(tester);
      world.street = 'طريق حلب';
      await press(tester, 'على الخريطة');
      await map.moveTo(tester, 37.09, 36.56);
      expect(screen(tester), contains('طريق حلب'));
      await press(tester, 'هنا وجهتي');
      await pull(tester);
      expect((world.ride!['to'] as Map)['name'], 'طريق حلب');
    });

    testWidgets('AC-3 a note with hidden signs and many emoji is taken', (tester) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      await press(tester, 'ملاحظة للكابتن');
      await tester.enterText(
        find.byType(EditableText).last,
        '\u200fالباب \u2068الخلفي\u2069 ${'👨‍👩‍👧‍👦' * 20}',
      );
      await wait(tester, 300);
      await press(tester, 'تمام');
      await pull(tester);
      await wait(tester, 1000);
      expect(world.ride!['note'], startsWith('الباب الخلفي 👨‍👩‍👧‍👦'));
    });
  });

  group('the search', () {
    for (final (typed, found) in [
      ('مشفى', ['مستشفى الحكمة التخصصي', 'مشفى التوليد']),
      ('مستشفي', ['مستشفى الحكمة التخصصي', 'مشفى التوليد']),
      ('مشفى الحكمه', ['مستشفى الحكمة التخصصي']),
      ('الوطني', ['مستشفى الحكمة التخصصي']),
      ('المدرسه الاولي', ['المدرسة الأولى']),
    ]) {
      testWidgets('AC-2 «$typed» finds the saved places without internet', (tester) async {
        final world = World();
        await open(tester, world: world);
        await close(tester);
        world.isCut = true;
        await open(tester, world: world, again: true);
        await press(tester, 'ابحث عن مكان أو معلم');
        await tester.enterText(find.byType(EditableText).last, typed);
        await wait(tester, 700);
        for (final name in found) {
          expect(screen(tester), contains(name));
        }
        expect(screen(tester), isNot(contains('سوق الخضار')));
        expect(screen(tester), contains('نبحث في الأماكن المحفوظة على هاتفك.'));
      });
    }

    testWidgets('AC-2 what nobody knows leads to the map', (tester) async {
      await open(tester);
      await press(tester, 'ابحث عن مكان أو معلم');
      await tester.enterText(find.byType(EditableText).last, 'قصر القمر');
      await wait(tester, 700);
      expect(screen(tester), contains('لم نجد «قصر القمر»'));
      await press(tester, 'حدّد على الخريطة');
      expect(screen(tester), contains('هنا وجهتي'));
    });
  });

  group('no order', () {
    for (final (problem, sentence) in [
      ({'code': 'outside_service_area'}, 'هذا المكان خارج منطقتنا الآن. نوصل داخل أعزاز وقراها.'),
      ({'code': 'no_route'}, 'لم نحسب السعر. لا نطلب لك سيارة قبل أن تراه.'),
      ({'code': 'orders_paused', 'reason': 'storm'}, 'أوقفنا الطلبات مؤقتًا:'),
    ]) {
      testWidgets('AC-4 ${problem['code']} is said, and the pull does not move', (tester) async {
        final world = beenBefore();
        await open(tester, world: world);
        world.refusals['POST quotes'] = (409, problem);
        await press(tester, 'ابحث عن مكان أو معلم');
        await press(tester, 'سوق الخضار');
        await wait(tester, 1000);
        expect(screen(tester), contains(sentence));
        expect(shows('اسحب لتطلب'), findsNothing);
        await tester.timedDragFrom(
          const Offset(310, 590),
          const Offset(-290, 0),
          const Duration(milliseconds: 300),
        );
        await wait(tester, 700);
        expect(world.to('POST rides'), isEmpty);
      });
    }

    testWidgets('AC-4 a price that ran out: the new one is shown, and only another pull orders', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      world
        ..refusals['POST rides'] = (409, {'code': 'quote_expired'})
        ..price = 170_00;
      await pull(tester);
      expect(screen(tester), contains('تغيّر السعر. راجعه ثم اسحب من جديد.'));
      await wait(tester, 1500);
      expect(says(tester, '170'), isTrue);
      expect(world.to('POST rides'), hasLength(1));
      world.refusals.clear();
      await pull(tester);
      expect(world.ride!['price'], 170_00);
      handle.dispose();
    });

    testWidgets('AC-1 the same place once more within minutes: the first pull orders', (tester) async {
      final Customer(:world) = await ordered(tester);
      world
        ..accept()
        ..arrive()
        ..start()
        ..finish();
      await wait(tester, 3600);
      await press(tester, 'تمام');
      await wait(tester, 1000);
      await press(tester, 'مستشفى الحكمة التخصصي');
      await wait(tester, 1000);
      await pull(tester);
      await wait(tester, 1000);
      expect(screen(tester), isNot(contains('تغيّر السعر')));
      expect(world.ride!['state'], 'searching');
    });

    testWidgets('AC-4 on the page of stopped orders the reason stands before anybody searches', (
      tester,
    ) async {
      final world = World()
        ..home = {
          ...World().home,
          'ordersPaused': {'reason': 'roads_unsafe'},
        };
      await open(tester, world: world);
      expect(screen(tester), contains('أوقفنا الطلبات مؤقتًا:'));
    });

    testWidgets('AC-4 orders that are taken again need no new start of the app', (tester) async {
      final world = beenBefore();
      world.home = {
        ...world.home,
        'ordersPaused': {'reason': 'storm'},
      };
      await open(tester, world: world);
      world.home = {...world.home, 'ordersPaused': null};
      await wait(tester, 62_000);
      expect(screen(tester), isNot(contains('أوقفنا الطلبات مؤقتًا')));
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(shows('اسحب لتطلب'), findsOneWidget);
    });

    testWidgets('AC-4 a second order leads to the ride that is on', (tester) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      // Ordered on another phone a moment ago.
      world
        ..ride = world.newRide(world.quoteOf(quba, market))
        ..refusals['POST rides'] = (409, {'code': 'ride_active', 'rideId': id(1)});
      await pull(tester);
      await wait(tester, 3500);
      expect(screen(tester), contains('عندك رحلة جارية. هذه هي.'));
      expect(screen(tester), contains('سوق الخضار'));
    });
  });

  group('the ride', () {
    testWidgets('AC-5 every state is on the screen within 3 seconds, up to the receipt', (tester) async {
      final handle = tester.ensureSemantics();
      final Customer(:world) = await ordered(tester);
      expect(screen(tester), contains('نسأل أقرب 3 كباتن إليك'));

      world.accept();
      await wait(tester, 3300);
      for (final text in ['يصل خلال 4 دقائق', 'أحمد', 'حلب 123456', 'رمز البدء', '4827']) {
        expect(screen(tester), contains(text));
      }
      world.arrive();
      await wait(tester, 3300);
      expect(screen(tester), contains('وصل الكابتن'));
      expect(screen(tester), contains('4827'));
      world.start();
      await wait(tester, 3300);
      expect(screen(tester), contains('تصل خلال 3 دقائق'));
      expect(screen(tester), isNot(contains('4827')));
      expect(screen(tester), contains('غيّر الوجهة'));
      world.finish();
      await wait(tester, 3600);
      for (final text in ['ووصلنا', 'N-1041', 'استلم الكابتن']) {
        expect(screen(tester), contains(text));
      }
      expect(says(tester, '160'), isTrue);
      await press(tester, 'تمام');
      expect(screen(tester), contains('إلى أين يا خالد؟'));
      handle.dispose();
    });

    testWidgets('AC-5 closing and opening the app leads back to the ride', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      await close(tester);
      await open(tester, world: world, again: true);
      expect(screen(tester), contains('4827'));
      // Also when somebody looked at another page before.
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 1000);
      expect(screen(tester), contains('ارجع إلى رحلتك'));
      await press(tester, 'ارجع إلى رحلتك');
      expect(screen(tester), contains('4827'));
    });

    testWidgets('AC-5 a new destination costs what the customer agreed to', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.start();
      await wait(tester, 3300);
      world.price = 210_00;
      await press(tester, 'غيّر الوجهة');
      await tester.enterText(find.byType(EditableText).last, 'سوق');
      await wait(tester, 600);
      await press(tester, 'سوق الخضار');
      await wait(tester, 1000);
      expect(screen(tester), contains('بدل 160 ل.س'));
      expect(world.ride!['price'], 160_00);
      await press(tester, 'موافق على 210 ل.س');
      await wait(tester, 1000);
      expect(world.ride!['price'], 210_00);
      expect(screen(tester), contains('سوق الخضار'));
    });

    testWidgets('AC-8 a ride that ends while another destination is looked for shows its end', (
      tester,
    ) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.start();
      await wait(tester, 3300);
      await press(tester, 'غيّر الوجهة');
      expect(screen(tester), contains('إلى أين الآن؟'));
      world.finish();
      await wait(tester, 3600);
      expect(screen(tester), isNot(contains('إلى أين الآن؟')));
      expect(screen(tester), contains('ووصلنا'));
    });

    testWidgets('AC-5 a captain who cannot be reached is no new destination', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.start();
      await wait(tester, 3300);
      world.refusals['POST rides/ID/destination'] = (409, {'code': 'captain_unreachable'});
      await press(tester, 'غيّر الوجهة');
      await press(tester, 'سوق الخضار');
      await wait(tester, 1000);
      expect(screen(tester), contains('لا يصل الخبر إلى الكابتن الآن. جرّب بعد قليل.'));
    });
  });

  group('without internet', () {
    testWidgets('AC-6 the order goes again by itself with the same key, and there is one ride', (
      tester,
    ) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      world.losesAnswerTo = 'POST rides';
      await pull(tester);
      await wait(tester, 8000);
      final orders = world.to('POST rides').toList();
      expect(orders.length, greaterThan(1));
      expect(orders.map((order) => order.headers['Idempotency-Key']).toSet(), hasLength(1));
      expect(orders.map((order) => order.body).toSet(), hasLength(1));
      expect(screen(tester), contains('نسأل أقرب 3 كباتن إليك'));
    });

    testWidgets('AC-6 closed while it was sent, the app asks for the same order when it opens', (
      tester,
    ) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      world.losesAnswerTo = 'POST rides';
      await pull(tester);
      world.isCut = true;
      await close(tester);
      world.isCut = false;
      await open(tester, world: world, again: true);
      await wait(tester, 4000);
      expect(world.to('POST rides').map((order) => order.headers['Idempotency-Key']).toSet(), hasLength(1));
      expect(screen(tester), contains('نسأل أقرب 3 كباتن إليك'));
    });

    for (final arrived in [true, false]) {
      testWidgets('AC-6 after 2 minutes the app says that it does not know (arrived: $arrived)', (
        tester,
      ) async {
        final Customer(:world) = await open(tester, world: beenBefore());
        await press(tester, 'مستشفى الحكمة التخصصي');
        if (arrived) {
          world.losesAnswerTo = 'POST rides';
        } else {
          world.isCut = true;
        }
        await pull(tester);
        world.isCut = true;
        await wait(tester, 110_000);
        expect(screen(tester), isNot(contains('لا نعرف هل وصل طلبك')));
        await wait(tester, 30_000);
        expect(screen(tester), contains('لا نعرف هل وصل طلبك. نتأكد حين يعود الإنترنت.'));
        expect(screen(tester), contains('أكمل المحاولة'));
        await press(tester, 'ألغِ الطلب');
        await wait(tester, 2000);
        // The wish is kept, and the key of the order goes with it.
        await close(tester);
        world.isCut = false;
        await open(tester, world: world, again: true);
        await wait(tester, 6000);
        final given = world.to('POST rides/give-up').map(world.bodyOf).single;
        final orders = world.to('POST rides');
        if (arrived) {
          expect(given['orderKey'], orders.first.headers['Idempotency-Key']);
          expect(world.ride!['state'], 'cancelled');
        } else {
          expect(orders, isEmpty);
          expect(world.ride, isNull);
        }
        expect(screen(tester), contains('إلى أين يا خالد؟'));
      });
    }

    testWidgets('AC-6 an order that is given up without internet says so on the home page', (tester) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      world.isCut = true;
      await pull(tester);
      await press(tester, 'ألغِ الطلب');
      expect(screen(tester), contains('سجّلنا الإلغاء على هاتفك، ويصل حين يعود الإنترنت.'));
      world.isCut = false;
      await wait(tester, 7000);
      expect(world.to('POST rides/give-up'), hasLength(1));
      expect(screen(tester), isNot(contains('سجّلنا الإلغاء')));
    });

    testWidgets('AC-6 going on sends the same order for longer', (tester) async {
      final Customer(:world) = await open(tester, world: beenBefore());
      await press(tester, 'مستشفى الحكمة التخصصي');
      world.isCut = true;
      await pull(tester);
      await wait(tester, 140_000);
      await press(tester, 'أكمل المحاولة');
      world.isCut = false;
      await wait(tester, 8000);
      expect(world.to('POST rides'), hasLength(1));
      expect(screen(tester), contains('نسأل أقرب 3 كباتن إليك'));
    });

    testWidgets('AC-6 cancelling without internet says that it does not arrive', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.isCut = true;
      await wait(tester, 8000);
      await press(tester, 'ألغِ الرحلة');
      expect(screen(tester), contains('لا يصل الإلغاء الآن'));
      // S-028: no button that could not do anything.
      expect(shows('نعم، ألغِ الرحلة'), findsNothing);
      await wait(tester, 1000);
      world.isCut = false;
      await wait(tester, 10_000);
      // It is never kept for later.
      expect(world.to('POST rides/ID/cancel'), isEmpty);
      expect(world.ride!['state'], 'accepted');
    });

    testWidgets('AC-7 the ticket, the code and the price stay, and it goes on by itself', (tester) async {
      final handle = tester.ensureSemantics();
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.isCut = true;
      await wait(tester, 125_000);
      expect(screen(tester), contains('4827'));
      expect(says(tester, '160'), isTrue);
      expect(screen(tester), contains('هذا مكان السيارة قبل دقيقتين'));
      world
        ..isCut = false
        ..arrive();
      await wait(tester, 8000);
      expect(screen(tester), contains('وصل الكابتن'));
      expect(screen(tester), isNot(contains('هذا مكان السيارة قبل')));
      handle.dispose();
    });
  });

  group('another end', () {
    testWidgets('AC-8 nobody accepts', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.change({'state': 'no_car', 'endedBy': 'system', 'searchEndsAt': null});
      await wait(tester, 3500);
      expect(screen(tester), contains('لا توجد سيارة الآن'));
      expect(screen(tester), contains('لم تُسجّل عليك أي أجرة'));
      // No number is set, so no button offers a call.
      expect(screen(tester), isNot(contains('اتصل بنا')));
      world.ride = null;
      await press(tester, 'حاول مرة ثانية');
      await wait(tester, 1500);
      expect(world.to('POST rides'), hasLength(2));
    });

    testWidgets('AC-8 a captain withdraws, and the search goes on at the same price', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.change({
        ...{'state': 'searching', 'captain': null, 'code': null},
        'searchEndsAt': DateTime.now().add(const Duration(seconds: 90)).toUtc().toIso8601String(),
      });
      await wait(tester, 3500);
      expect(screen(tester), contains('اعتذر أحمد. نبحث لك عن كابتن آخر بالسعر نفسه.'));
    });

    testWidgets('AC-8 the captain did not find the customer', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.arrive();
      world.clock = () => DateTime.now().add(const Duration(minutes: 7));
      world.change({'state': 'no_show', 'endedBy': 'captain', 'code': null});
      await wait(tester, 3500);
      expect(screen(tester), contains('انتظرك الكابتن ثم ذهب'));
      expect(screen(tester), contains('انتظر 7 دقائق'));
      expect(screen(tester), contains('لا تدفع شيئًا'));
    });

    testWidgets('AC-8 a stop midway costs the driven part, and the customer may object', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.start();
      await wait(tester, 3300);
      world
        ..change({
          'price': 110_00,
          'stop': {'reason': 'customer_wants_out', 'isDisputed': false},
        })
        ..finish();
      await wait(tester, 3600);
      expect(screen(tester), contains('توقفت الرحلة قبل الوجهة'));
      expect(screen(tester), contains('110 ل.س'));
      await press(tester, 'هذا غير صحيح');
      await wait(tester, 1000);
      expect((world.ride!['stop'] as Map)['isDisputed'], isTrue);
      expect(screen(tester), contains('سجّلنا اعتراضك'));
    });

    testWidgets('AC-8 a broken car costs nothing', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.start();
      await wait(tester, 3300);
      world.change({
        ...{'state': 'cancelled', 'endedBy': 'captain'},
        'stop': {'reason': 'car_broken', 'isDisputed': false},
      });
      await wait(tester, 3500);
      expect(screen(tester), contains('توقفت الرحلة، ولا تدفع شيئًا'));
      expect(screen(tester), contains('اطلب سيارة من هنا'));
    });

    for (final (button, answer) in [('نعم، أنا معه', 'yes'), ('لا، لست معه', 'no')]) {
      testWidgets('AC-8 a wrong code that was typed offline: $answer', (tester) async {
        final Customer(:world) = await ordered(tester);
        world.accept();
        await wait(tester, 3300);
        world
          ..start()
          ..change({'question': 'in_his_car'});
        await wait(tester, 3500);
        expect(screen(tester), contains('هل أنت في سيارته؟'));
        await press(tester, button);
        await wait(tester, 1000);
        expect(world.bodyOf(world.to('POST rides/ID/answers').single), {
          'question': 'in_his_car',
          'answer': answer,
        });
        expect(
          screen(tester),
          contains(answer == 'no' ? 'أوقفنا الرحلة، ولا تدفع شيئًا' : 'تصل خلال 3 دقائق'),
        );
      });
    }

    for (final (button, answer) in [('نعم، أنا معه', 'yes'), ('لا، لست معه', 'no')]) {
      testWidgets('RIDE-28 the question of a wrong code stays after the ride has ended: $answer', (
        tester,
      ) async {
        final Customer(:world) = await ordered(tester);
        world.accept();
        await wait(tester, 3300);
        world
          ..start()
          ..finish()
          ..change({'question': 'in_his_car'});
        await wait(tester, 3500);
        await press(tester, button);
        await wait(tester, 1000);
        expect(world.bodyOf(world.to('POST rides/ID/answers').single)['answer'], answer);
        expect(world.ride!['state'], 'completed');
        expect(screen(tester), isNot(contains('هل أنت في سيارته؟')));
        expect(screen(tester).contains('سجّلنا أنك لم تكن في سيارته'), answer == 'no');
      });
    }

    testWidgets('AC-8 the captain wrote another amount than the price', (tester) async {
      final Customer(:world) = await ordered(tester);
      world.accept();
      await wait(tester, 3300);
      world.start();
      await wait(tester, 3300);
      world.finish(received: 200_00);
      await wait(tester, 3600);
      expect(screen(tester), contains('كتب الكابتن مبلغًا مختلفًا عن السعر.'));
      expect(screen(tester), contains('200 ل.س'));
    });

    testWidgets('AC-8 rising prices are announced on the home page', (tester) async {
      final world = World()..home = {...World().home, 'pricesRiseAt': '2099-01-04T03:00:00.000Z'};
      await open(tester, world: world);
      expect(screen(tester), contains('تتغيّر الأسعار'));
      expect(screen(tester), contains('06:00'));
    });
  });

  group('my rides', () {
    World fifty() {
      final world = World();
      final now = DateTime.now();
      world.rides = [
        for (var index = 0; index < 50; index += 1)
          world.past(
            1100 - index,
            index.isEven ? hospital : market,
            at: now.subtract(Duration(days: 1 + index)),
            state: index == 2 ? 'cancelled' : 'completed',
          ),
      ];
      return world;
    }

    testWidgets('AC-9 fifty rides with their receipts open without internet', (tester) async {
      final world = fifty();
      await open(tester, world: world);
      await press(tester, 'رحلاتي');
      await wait(tester, 1000);
      await close(tester);
      world.isCut = true;
      await open(tester, world: world, again: true);
      await press(tester, 'رحلاتي');
      expect(screen(tester), contains('هذه رحلاتك المحفوظة على هاتفك.'));
      expect(screen(tester), contains('160 ل.س'));
      await tester.scrollUntilVisible(
        find.byKey(ValueKey('ride ${id(1051)}')),
        400,
        scrollable: find.byType(Scrollable).hitTestable().first,
        maxScrolls: 200,
      );
      await wait(tester, 300);
      await tester.tap(find.byKey(ValueKey('ride ${id(1051)}')));
      await wait(tester, 1200);
      for (final text in ['N-1051', 'أحمد', 'استلم الكابتن', '160 ل.س']) {
        expect(screen(tester), contains(text));
      }
      // It is paid.
      expect(screen(tester), isNot(contains('ادفع')));
    });

    testWidgets('AC-9 one press orders it again at the price of today', (tester) async {
      final handle = tester.ensureSemantics();
      final world = fifty();
      await open(tester, world: world);
      world.price = 190_00;
      await press(tester, 'رحلاتي');
      // The first of them: a long list builds more rows while it scrolls to its last one.
      await tester.tap(shows('مستشفى الحكمة التخصصي').hitTestable().first);
      await wait(tester, 1100);
      await press(tester, 'اطلبها مرة ثانية');
      await wait(tester, 1000);
      expect(says(tester, '190'), isTrue);
      // It begins where that ride began, not where the phone is.
      expect(
        (world.bodyOf(world.to('POST quotes').last)['from'] as Map)['longitude'],
        closeTo(quba['longitude'] as double, 1e-6),
      );
      expect(shows('اسحب لتطلب'), findsOneWidget);
      handle.dispose();
    });

    testWidgets('AC-9 without a ride the page says what will be there', (tester) async {
      await open(tester);
      await press(tester, 'رحلاتي');
      expect(screen(tester), contains('لا رحلات بعد'));
    });
  });

  group('the account', () {
    testWidgets('AC-10 the name and the gender are changed', (tester) async {
      final Customer(:world) = await open(tester);
      await press(tester, 'حسابي');
      await press(tester, 'خالد الحسن');
      await tester.enterText(find.byType(EditableText).first, 'سامر');
      await wait(tester, 300);
      await press(tester, 'احفظ');
      await wait(tester, 1000);
      expect(world.bodyOf(world.to('PUT me').single), containsPair('firstName', 'سامر'));
      expect(screen(tester), contains('سامر الحسن'));
    });

    testWidgets('AC-10 a new number needs its own code', (tester) async {
      final Customer(:world) = await open(tester);
      await press(tester, 'حسابي');
      await press(tester, 'خالد الحسن');
      await press(tester, '+963 944 000 123');
      await press(tester, 'اكتب الرقم الجديد');
      await tester.enterText(find.byType(EditableText).last, '0933000456');
      await wait(tester, 600);
      await press(tester, 'أرسل الرمز');
      await wait(tester, 1000);
      expect(world.bodyOf(world.to('POST sign-in/codes').single), {
        'number': '+963933000456',
        'app': 'customer',
      });
      expect(world.me['number'], '+963944000123');
      for (final digit in '123456'.split('')) {
        await tester.ensureVisible(find.byKey(ValueKey('key-$digit')));
        await tester.tap(find.byKey(ValueKey('key-$digit')));
        await tester.pump(const Duration(milliseconds: 30));
      }
      await wait(tester, 2000);
      expect(world.me['number'], '+963933000456');
      expect(screen(tester), contains('+963 933 000 456'));
    });

    testWidgets('AC-10 home is set on the map, and one press goes there', (tester) async {
      final Customer(:world, :map) = await open(tester);
      await press(tester, 'حسابي');
      await press(tester, 'أماكني');
      await press(tester, 'البيت');
      await map.moveTo(tester, 37.0423, 36.5856);
      await press(tester, 'هنا');
      await wait(tester, 1000);
      final place = (world.about['places'] as List).single as Map;
      expect(place['kind'], 'home');
      expect((place['place'] as Map)['longitude'], closeTo(37.0423, 1e-6));
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 1000);
      await press(tester, 'الرئيسية');
      await press(tester, 'البيت');
      await wait(tester, 1000);
      expect(shows('اسحب لتطلب'), findsOneWidget);
      expect(
        world.to('POST quotes').map(world.bodyOf).map((quote) => (quote['to'] as Map)['longitude']),
        contains(closeTo(37.0423, 1e-6)),
      );
    });

    testWidgets('AC-10 the app names the licences of the map, the font and the icons', (tester) async {
      await open(tester);
      await press(tester, 'حسابي');
      await press(tester, 'حول التطبيق');
      for (final text in ['مساهمو OpenStreetMap', 'Solar من 480 Design']) {
        expect(screen(tester), contains(text));
      }
      expect(screen(tester), contains('Alexandria'));
      await press(tester, 'الخريطة');
      await wait(tester, 1500);
      expect(screen(tester), contains('Open Database License'));
    });

    testWidgets('AC-10 help calls only when there is a number', (tester) async {
      final world = World();
      await open(tester, world: world);
      await press(tester, 'المساعدة');
      expect(screen(tester), contains('كيف يُحسب السعر؟'));
      expect(screen(tester), isNot(contains('اتصل بنا')));
      await close(tester);
      world.home = {...world.home, 'supportPhone': '+963944000999'};
      await open(tester, world: world, again: true);
      await press(tester, 'المساعدة');
      expect(screen(tester), contains('اتصل بنا'));
    });
  });

  group('everybody', () {
    /// Each page of the app, one after the other, and what brings the ride there.
    Future<void> everyPage(WidgetTester tester, World world, Future<void> Function(String page) look) async {
      await look('home');
      await press(tester, 'ابحث عن مكان أو معلم');
      await look('search');
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 900);
      await press(tester, 'على الخريطة');
      await look('pin');
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 900);
      if (shows('إلى أين يا خالد؟').evaluate().isEmpty) {
        await tester.tap(find.bySemanticsLabel('رجوع').first);
        await wait(tester, 900);
      }
      for (final (tab, name) in [('رحلاتي', 'rides'), ('المساعدة', 'help'), ('حسابي', 'account')]) {
        await press(tester, tab);
        await look(name);
      }
      await press(tester, 'الرئيسية');
      await press(tester, 'مستشفى الحكمة التخصصي');
      await look('order');
      await pull(tester);
      await wait(tester, 1500);
      await look('searching');
      world.accept();
      await wait(tester, 3500);
      await look('accepted');
      world.arrive();
      await wait(tester, 3500);
      await look('arrived');
      world.start();
      await wait(tester, 3500);
      await look('in progress');
      world.finish();
      await wait(tester, 4500);
      await look('receipt');
    }

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-12 by ${setting.name}, text × $textSize: nothing is cut or hidden', (tester) async {
          final world = beenBefore();
          await open(tester, world: world, setting: setting, textSize: textSize, still: true);
          await everyPage(tester, world, (page) async {
            expect(tester.takeException(), isNull, reason: page);
            await complete(tester, page);
          });
        });
      }
    }

    testWidgets('AC-12 a screen reader finds a name on everything that can be pressed', (tester) async {
      final handle = tester.ensureSemantics();
      final world = beenBefore();
      await open(tester, world: world, still: true);
      await everyPage(tester, world, (page) async {
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline), reason: page);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline), reason: page);
      });
      handle.dispose();
    });

    testWidgets('AC-12 with the largest text the start code is seen without scrolling', (tester) async {
      final Customer(:world) = await open(tester, world: beenBefore(), textSize: 1.3);
      await press(tester, 'مستشفى الحكمة التخصصي');
      await pull(tester);
      await wait(tester, 1000);
      world
        ..accept()
        ..arrive();
      await wait(tester, 4500);
      final code = find.text(world.ride!['code'] as String);
      expect(tester.getRect(code).bottom, lessThan(640));
      expect(code.hitTestable(), findsOneWidget);
    });

    testWidgets('AC-12 a page comes once: it is not built anew when the page change ends', (tester) async {
      await open(tester);
      await tester.tap(shows('ابحث عن مكان أو معلم'));
      await wait(tester, 120);
      final coming = tester.state(find.byType(EditableText).last);
      await wait(tester, 1500);
      expect(tester.state(find.byType(EditableText).last), same(coming));
    });

    testWidgets('AC-12 with "reduce motion" a page is there at once', (tester) async {
      await open(tester, world: beenBefore(), still: true);
      await tester.tap(shows('مستشفى الحكمة التخصصي').last);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 20));
      expect(shows('إلى أين يا خالد؟').hitTestable(), findsNothing);
      expect(screen(tester), contains('ل.س نقدًا'));
    });

    testWidgets('AC-11 the home page is usable before anything was answered', (tester) async {
      final world = beenBefore();
      await open(tester, world: world);
      await close(tester);
      world.isCut = true;
      await open(tester, world: world, again: true);
      expect(shows('مستشفى الحكمة التخصصي'), findsOneWidget);
      expect(shows('ابحث عن مكان أو معلم'), findsOneWidget);
    });

    testWidgets('INV-12 whoever signs out leaves no ride, place or code on the phone', (tester) async {
      await open(tester, world: beenBefore());
      await press(tester, 'حسابي');
      await press(tester, 'تسجيل الخروج');
      await press(tester, 'تسجيل الخروج');
      await wait(tester, 1500);
      final left = jsonEncode(await keptOnThePhone());
      for (final personal in ['خالد', '944000123', 'a-token', 'N-1038']) {
        expect(left, isNot(contains(personal)));
      }
    });
  });
}

/// Every text is inside the screen or can be scrolled there, and none is cut.
Future<void> complete(WidgetTester tester, String state) async {
  await picture(tester, state);
  for (final element in find.byType(RichText).evaluate().toList()) {
    if (!element.mounted) continue;
    await Scrollable.ensureVisible(element, alignment: 0.5);
    await tester.pump();
    if (!element.mounted) continue;
    if (find.byElementPredicate((one) => one == element).hitTestable().evaluate().isEmpty) continue;
    final paragraph = element.renderObject! as RenderParagraph;
    final text = plain(paragraph.text.toPlainText());
    if (text.trim().isEmpty) continue;
    final reason = '$state: «$text»';
    if (RegExp('[\u0621-\u064a]').hasMatch(text)) {
      expect(paragraph.textDirection, TextDirection.rtl, reason: reason);
    }
    expect(paragraph.didExceedMaxLines, isFalse, reason: reason);
    final wanted = paragraph.getMaxIntrinsicHeight(paragraph.size.width);
    expect(paragraph.size.height, greaterThanOrEqualTo(wanted - 0.5), reason: reason);
    final transform = paragraph.getTransformTo(null);
    final box = MatrixUtils.transformRect(transform, Offset.zero & paragraph.size);
    expect(box.left, greaterThanOrEqualTo(-0.5), reason: reason);
    expect(box.right, lessThanOrEqualTo(360.5), reason: reason);
  }
}
