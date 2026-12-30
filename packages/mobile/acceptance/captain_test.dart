// S-014: what a captain sees and hears and what the app sends, from the start of work to the cash, with every way
// in which an offer, a ride and a connection end. The real server and a real phone are in captain_ride.dart.
import 'dart:convert';

import 'package:clock/clock.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_world.dart';
import 'customer_test.dart' show complete;
import 'customer_world.dart' show keptOnThePhone;

const _waiting = 'تنتظر الطلب التالي';
const _noMatter = 'هذا لا يؤثر عليك.';

/// Ahmad is at work and stands at the market, some minutes from the mosque.
Future<CaptainApp> atWork(WidgetTester tester, {CaptainWorld? world, bool still = false}) async {
  final app = await open(tester, world: world, still: still);
  await press(tester, 'ابدأ العمل');
  await app.phone.standAt(market);
  await wait(tester, 600);
  expect(app.world.atWork, isTrue);
  return app;
}

/// He accepted the ride of Khaled and is on the way to him.
Future<CaptainApp> onTheWay(WidgetTester tester, {CaptainWorld? world}) async {
  final app = await atWork(tester, world: world);
  app.world.order();
  await wait(tester, 1500);
  await press(tester, 'أقبل الرحلة');
  await wait(tester, 1200);
  expect(screen(tester), contains('لا أستطيع الوصول'), reason: 'after the acceptance');
  return app;
}

/// He stands at the mosque and asks for the code.
Future<CaptainApp> arrived(WidgetTester tester, {bool isCut = false}) async {
  final app = await onTheWay(tester);
  await app.phone.standAt(meeting);
  if (isCut) app.world.cut();
  await press(tester, 'وصلت');
  await wait(tester, 1000);
  expect(screen(tester), contains('اطلب الرمز من خالد'));
  return app;
}

/// Four digits on the keys of the app.
Future<void> typeCode(WidgetTester tester, String code) => typeKeys(tester, code, 1800);
Future<void> typeKeys(WidgetTester tester, String digits, [int then = 300]) async {
  for (final digit in digits.split('')) {
    final key = find.byKey(ValueKey('key-$digit')).last;
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pump(const Duration(milliseconds: 30));
  }
  await wait(tester, then);
}

/// Khaled sits in the car.
Future<CaptainApp> riding(WidgetTester tester, {bool isCut = false}) async {
  final app = await arrived(tester, isCut: isCut);
  await typeCode(tester, app.world.code);
  expect(screen(tester), contains('مستشفى الحكمة التخصصي'));
  expect(shows('توقفنا قبل الوجهة'), findsOneWidget, reason: screen(tester));
  return app;
}

/// The cash of Khaled is asked for.
Future<CaptainApp> atTheEnd(WidgetTester tester, {bool isCut = false}) async {
  final app = await riding(tester, isCut: isCut);
  await app.phone.standAt(hospital);
  await press(tester, 'وصلنا');
  await wait(tester, 900);
  expect(screen(tester), contains('استلم من خالد'));
  return app;
}

/// When a step happened and when it was sent, by the clock of the phone.
({DateTime happened, DateTime sent}) timesOf(Json step) =>
    (happened: DateTime.parse(step['happenedAt'] as String), sent: DateTime.parse(step['sentAt'] as String));

void main() {
  setUpAll(loadFont);

  group('going to work', () {
    testWidgets('AC-1 a new phone is prepared first: location, notifications and the battery', (
      tester,
    ) async {
      final phone = CaptainPhone(tester)
        ..location = 'refused'
        ..notifications = false
        ..battery = false;
      final CaptainApp(:world) = await open(tester, phone: phone, isPrepared: false);
      expect(screen(tester), contains('جهّز هاتفك للعمل'));
      for (final row in ['الموقع، دائمًا', 'الإشعارات', 'العمل في الخلفية']) {
        expect(shows(row), findsOneWidget);
      }
      expect(shows('هاتفي جاهز'), findsNothing);
      expect(screen(tester), contains('اسمح بالموقع والإشعارات'));
      for (var asked = 1; asked <= 3; asked += 1) {
        await tester.ensureVisible(shows('اسمح').first);
        await tester.tap(shows('اسمح').first);
        await wait(tester, 700);
        expect(phone.asked, hasLength(asked));
      }
      expect(phone.asked.toSet(), {'location', 'notifications', 'battery'});
      await press(tester, 'هاتفي جاهز');
      expect(screen(tester), contains('أنت خارج العمل'));
      expect(world.atWork, isFalse);
    });

    testWidgets('AC-1 the page about the phone comes once, and stays reachable', (tester) async {
      await open(tester);
      await close(tester);
      await open(tester, again: true);
      expect(screen(tester), contains('أنت خارج العمل'));
      await press(tester, 'حسابي');
      await press(tester, 'هاتفي جاهز للعمل؟');
      expect(screen(tester), contains('العمل في الخلفية'));
    });

    testWidgets('AC-1 without the location nobody goes to work, and the app leads to it', (tester) async {
      final phone = CaptainPhone(tester);
      final CaptainApp(:world) = await open(tester, phone: phone);
      await phone.setLocation('off');
      expect(screen(tester), contains('الموقع مغلق'));
      expect(shows('ابدأ العمل'), findsNothing);
      await press(tester, 'شغّل الموقع');
      if (phone.asked.isEmpty) await press(tester, 'شغّله');
      expect(phone.asked, ['location']);
      await wait(tester, 600);
      await press(tester, 'ابدأ العمل');
      expect(world.atWork, isTrue);
      expect(phone.isWorking, isTrue);
    });

    testWidgets('AC-1 the location goes off and on again at work, and nobody has to open the app', (
      tester,
    ) async {
      final CaptainApp(:phone) = await atWork(tester);
      await phone.setLocation('off');
      // The phone goes on listening: only from there it can start again by itself.
      expect(phone.isWorking, isTrue);
      await phone.setLocation('always');
      expect(phone.isWorking, isTrue);
      expect(screen(tester), isNot(contains('الموقع مغلق')));
    });

    testWidgets('AC-1 a phone that will not ring says so before the work begins', (tester) async {
      final phone = CaptainPhone(tester);
      await open(tester, phone: phone);
      await close(tester);
      phone.notifications = false;
      await open(tester, phone: phone, again: true);
      expect(screen(tester), contains('الإشعارات'));
    });

    testWidgets('AC-1 the server gets positions at work, and none off work', (tester) async {
      final CaptainApp(:world, :phone) = await open(tester);
      for (var step = 0; step < 5; step += 1) {
        await phone.standAt(market);
        await wait(tester, 4000);
      }
      expect(world.to('POST captain/position'), isEmpty);
      expect(phone.isWorking, isFalse);

      await press(tester, 'ابدأ العمل');
      expect(screen(tester), contains(_waiting));
      for (var step = 0; step < 15; step += 1) {
        await phone.standAt(market);
        await wait(tester, 1900);
      }
      final sent = world.to('POST captain/position').toList();
      // Every 10 seconds, over 30 seconds.
      expect(sent.length, inInclusiveRange(3, 5));
      expect(world.bodyOf(sent.last)['place'], containsPair('longitude', market['longitude']));

      await press(tester, 'أوقف العمل');
      expect(world.atWork, isFalse);
      expect(phone.isWorking, isFalse);
      expect(screen(tester), contains('أنت خارج العمل'));
      final before = world.to('POST captain/position').length;
      for (var step = 0; step < 6; step += 1) {
        await phone.standAt(market);
        await wait(tester, 4000);
      }
      expect(world.to('POST captain/position').length, before);
    });

    testWidgets('AC-1 whoever stops without internet sends nothing any more, and the server hears it later', (
      tester,
    ) async {
      final CaptainApp(:world, :phone) = await atWork(tester);
      world.cut();
      await press(tester, 'أوقف العمل');
      expect(screen(tester), contains('أنت خارج العمل'));
      expect(phone.isWorking, isFalse);
      world.restore();
      final before = world.to('POST captain/position').length;
      for (var step = 0; step < 8; step += 1) {
        await phone.standAt(market);
        await wait(tester, 4000);
      }
      expect(world.to('POST captain/position').length, before);
      expect(world.atWork, isFalse);
      expect(screen(tester), contains('أنت خارج العمل'));
    });

    testWidgets('AC-1 the location switched off at work is said at once', (tester) async {
      final CaptainApp(:phone) = await atWork(tester);
      await phone.setLocation('off');
      expect(screen(tester), contains('الموقع مغلق، فلا تصلك طلبات.'));
      await phone.setLocation('always');
      await phone.standAt(market);
      expect(screen(tester), isNot(contains('الموقع مغلق')));
    });
  });

  group('an offer', () {
    testWidgets('AC-2 rings within 2 seconds with the destination, the fare, the distance and cash', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final CaptainApp(:world, :phone) = await atWork(tester);
      expect(phone.ringing, isNull);
      expect(phone.standing, contains('أنت في العمل'));
      world.order();
      await wait(tester, 2000);
      for (final part in ['طلب جديد', 'مستشفى الحكمة التخصصي', '160', 'نقدًا', '850 متر']) {
        expect(phone.ringing, contains(part));
      }
      expect(screen(tester), contains('طلب جديد'));
      expect(says(tester, '160'), isTrue);
      final seen = ['مسجد قباء', 'مستشفى الحكمة التخصصي', 'معي أغراض كثيرة', '12 رحلة معنا', '850 متر'];
      for (final part in seen) {
        expect(screen(tester), contains(part));
      }
      // One order rings once, however often the server repeats it.
      world.tell();
      await wait(tester, 1000);
      expect(phone.rings, 1);
      handle.dispose();
    });

    testWidgets('AC-2 the ring empties with the clock of the server, not with that of the phone', (
      tester,
    ) async {
      final world = CaptainWorld()..ahead = const Duration(minutes: 10);
      final CaptainApp(:phone) = await atWork(tester, world: world);
      world.order(seconds: 15);
      await wait(tester, 5000);
      // The digits of an amount that rolls stand alone too, but none of them is as large.
      final numbers = RegExp(r'^\d{1,2}$', multiLine: true).allMatches(screen(tester));
      expect(numbers.map((number) => int.parse(number.group(0)!)), contains(inInclusiveRange(9, 11)));
      // Nothing more is heard: the phone does not ring for something that is over.
      world.cut();
      await wait(tester, 14000);
      expect(phone.ringing, isNull);
      expect(shows('أقبل الرحلة'), findsNothing);
    });

    for (final (how, text) in [
      ('taken', 'أخذ الطلب كابتن آخر. هذا لا يؤثر عليك.'),
      ('expired', 'انتهى وقت الطلب. هذا لا يؤثر عليك.'),
      ('cancelled', 'ألغى الزبون الطلب. هذا لا يؤثر عليك.'),
    ]) {
      testWidgets('AC-3 an offer that was $how is read at once', (tester) async {
        final CaptainApp(:world, :phone) = await atWork(tester);
        world.order();
        await wait(tester, 2000);
        world.loseOffer(how);
        await wait(tester, 1000);
        expect(screen(tester), contains(text));
        expect(screen(tester), contains(_waiting));
        expect(phone.ringing, isNull);
      });
    }

    testWidgets('AC-3 whoever just accepted reads that another was first, and waits again by himself', (
      tester,
    ) async {
      final CaptainApp(:world) = await atWork(tester);
      world.order();
      await wait(tester, 2000);
      world.refusals['POST captain/offers/ID/accept'] = (409, {'code': 'offer_gone', 'reason': 'taken'});
      await press(tester, 'أقبل الرحلة');
      world.loseOffer('taken');
      await wait(tester, 800);
      expect(screen(tester), contains('سبقك كابتن آخر'));
      expect(screen(tester), contains(_noMatter));
      await wait(tester, 6000);
      expect(screen(tester), isNot(contains('سبقك كابتن آخر')));
      expect(screen(tester), contains(_waiting));
    });

    testWidgets('AC-3 «لا، شكرًا» asks for no reason and leaves at once, however slow the answer is', (
      tester,
    ) async {
      final CaptainApp(:world, :phone) = await atWork(tester);
      world
        ..slow['POST captain/offers/ID/refuse'] = const Duration(seconds: 5)
        ..order();
      await wait(tester, 2000);
      expect(screen(tester), contains('الرفض لا يؤثر عليك أبدًا.'));
      await press(tester, 'لا، شكرًا');
      expect(screen(tester), contains(_waiting));
      expect(phone.ringing, isNull);
      // Also when the line repeats what was before the refusal.
      world.tell();
      await wait(tester, 6000);
      expect(screen(tester), contains(_waiting));
      expect(phone.rings, 1);
      expect(world.to('POST captain/offers/ID/refuse'), hasLength(1));
      expect(world.to('POST captain/offers/ID/accept'), isEmpty);
    });

    testWidgets('AC-2 a slow acceptance shows that it is under way and is sent once', (tester) async {
      final CaptainApp(:world, :phone) = await atWork(tester);
      world
        ..slow['POST captain/offers/ID/accept'] = const Duration(seconds: 5)
        ..order();
      await wait(tester, 2000);
      await press(tester, 'أقبل الرحلة');
      expect(screen(tester), contains('نتأكد أنك الأول'));
      expect(phone.ringing, isNull);
      await tester.tap(shows('نتأكد أنك الأول'), warnIfMissed: false);
      await wait(tester, 6000);
      expect(world.to('POST captain/offers/ID/accept'), hasLength(1));
      expect(screen(tester), contains('ينتظرك عند مسجد قباء'));
    });

    testWidgets('INV-11 the answer to the acceptance is lost, and the ride is there all the same', (
      tester,
    ) async {
      final CaptainApp(:world) = await atWork(tester);
      world
        ..losesAnswerTo = 'POST captain/offers/ID/accept'
        ..order();
      await wait(tester, 2000);
      await press(tester, 'أقبل الرحلة');
      await wait(tester, 5000);
      expect(screen(tester), contains('ينتظرك عند مسجد قباء'));
      expect(world.to('POST captain/offers/ID/accept').map(world.keyOf).toSet(), hasLength(1));
    });

    testWidgets('AC-2 an acceptance without internet is not kept for later, and that is said', (
      tester,
    ) async {
      final CaptainApp(:world) = await atWork(tester);
      world.order(seconds: 60);
      await wait(tester, 2000);
      world.cut();
      await press(tester, 'أقبل الرحلة');
      await wait(tester, 1000);
      expect(screen(tester), contains('بلا إنترنت'));
      expect(screen(tester), contains('طلب جديد'));
      world.restore();
      await wait(tester, 8000);
      expect(world.ride, isNull);
      expect(shows('أقبل الرحلة'), findsOneWidget);
    });
  });

  group('the ride', () {
    testWidgets('AC-4 from the way there to the cash, and to the next order', (tester) async {
      final handle = tester.ensureSemantics();
      final CaptainApp(:world, :phone, :map) = await onTheWay(tester);
      expect(screen(tester), contains('ينتظرك عند مسجد قباء'));
      expect(screen(tester), contains('معي أغراض كثيرة'));
      expect(map.scene!.route.length, greaterThan(1));
      // Not from the market: that is 700 m away.
      expect(shows('وصلت'), findsNothing);
      expect(screen(tester), contains('اقترب من المكان أولًا'));
      await phone.standAt(meeting);
      await wait(tester, 400);
      await press(tester, 'وصلت');
      final arrival = world.bodyOf(world.to('POST captain/rides/ID/arrive').single);
      expect(arrival['place'], containsPair('longitude', meeting['longitude']));
      await wait(tester, 5000);
      expect(screen(tester), contains('اطلب الرمز من خالد'));
      expect(screen(tester), matches(RegExp('تنتظره منذ 0:0[4-9]')));

      await typeCode(tester, '1111');
      expect(screen(tester), contains('ليس هذا الرمز'));
      expect(screen(tester), contains('4 محاولات'));
      await typeCode(tester, world.code);
      expect(world.ride!['state'], 'in_progress');
      expect(screen(tester), contains('مستشفى الحكمة التخصصي'));
      expect(shows('وصلنا'), findsNothing);
      await phone.standAt(CaptainWorld.onTheWay(.5));
      await wait(tester, 3500);
      expect(shows('وصلنا'), findsNothing);
      await phone.standAt(hospital);
      await wait(tester, 400);
      await press(tester, 'وصلنا');
      expect(screen(tester), contains('استلم من خالد'));
      expect(says(tester, '160'), isTrue);
      expect(world.to('POST captain/rides/ID/finish'), isEmpty);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 2500);
      final end = world.bodyOf(world.to('POST captain/rides/ID/finish').single);
      expect(end['received'], 160_00);
      expect(end['place'], containsPair('longitude', hospital['longitude']));
      expect(screen(tester), contains('اكتملت الرحلة'));
      await press(tester, 'أكمل العمل');
      await wait(tester, 800);
      expect(screen(tester), contains(_waiting));
      expect(world.atWork, isTrue);
      handle.dispose();
    });

    testWidgets('AC-4 while driving nothing is written small, and one thumb reaches the main button', (
      tester,
    ) async {
      void readable(String page, String button) {
        for (final paragraph in tester.renderObjectList<RenderParagraph>(
          find.byType(RichText).hitTestable(),
        )) {
          final text = plain(paragraph.text.toPlainText());
          // The licence of the map asks for this line, and nobody has to read it on the way.
          if (text.trim().isEmpty || text.contains('OpenStreetMap')) continue;
          paragraph.text.visitChildren((span) {
            final size = span.style?.fontSize ?? paragraph.text.style?.fontSize;
            expect(size, greaterThanOrEqualTo(18), reason: '$page: «$text»');
            return true;
          });
        }
        final box = tester.getRect(
          find.ancestor(of: shows(button), matching: find.bySubtype<GestureDetector>()).first,
        );
        expect(box.center.dy, greaterThan(640 * .6), reason: page);
        expect(box.bottom, lessThanOrEqualTo(640), reason: page);
        expect(box.height, greaterThanOrEqualTo(56), reason: page);
        expect(box.width, greaterThanOrEqualTo(300), reason: page);
      }

      final CaptainApp(:world, :phone) = await onTheWay(tester);
      await phone.standAt(meeting);
      await wait(tester, 400);
      readable('the way there', 'وصلت');
      await press(tester, 'وصلت');
      await wait(tester, 800);
      await typeCode(tester, world.code);
      await phone.standAt(hospital);
      await wait(tester, 400);
      readable('the ride', 'وصلنا');
    });

    testWidgets('AC-4 positions go every 3 seconds during the ride', (tester) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      final before = world.to('POST captain/position').length;
      for (var step = 0; step < 20; step += 1) {
        await phone.standAt(CaptainWorld.onTheWay(step / 100));
        await wait(tester, 900);
      }
      expect(world.to('POST captain/position').length - before, inInclusiveRange(5, 8));
    });

    testWidgets('AC-4 closing and opening the app leads back to the ride', (tester) async {
      final CaptainApp(:world) = await riding(tester);
      await close(tester);
      await open(tester, world: world, again: true);
      expect(screen(tester), contains('مستشفى الحكمة التخصصي'));
      expect(shows('توقفنا قبل الوجهة'), findsOneWidget);
    });

    testWidgets('AC-4 after five wrong codes the customer gets another one, and that is said', (
      tester,
    ) async {
      final CaptainApp(:world) = await arrived(tester);
      for (final code in ['1111', '2222', '3333', '4444', '5555']) {
        await typeCode(tester, code);
      }
      expect(screen(tester), contains('توقف الرمز بعد 5 محاولات. يظهر الآن رمز جديد عند الزبون.'));
      world.code = '9063';
      await wait(tester, 6000);
      await typeCode(tester, '9063');
      expect(world.ride!['state'], 'in_progress');
    });

    testWidgets('AC-4 what the phone does not know keeps nobody back: no position, no refusal', (
      tester,
    ) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      await phone.standAt(market, accuracy: 900);
      await wait(tester, 30000);
      await press(tester, 'وصلت');
      expect(world.steps, ['arrive']);
    });

    testWidgets('AC-4 the server says that the car is too far, and the captain reads what to do', (
      tester,
    ) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      await phone.standAt(meeting);
      world.refusals['POST captain/rides/ID/arrive'] = (409, {'code': 'too_far'});
      await press(tester, 'وصلت');
      await wait(tester, 1000);
      expect(screen(tester), contains('اقترب من المكان أولًا'));
      expect(screen(tester), isNot(contains('اطلب الرمز من خالد')));
    });
  });

  group('without internet', () {
    testWidgets('AC-5 from «وصلت» to the cash, and then everything arrives in order', (tester) async {
      final CaptainApp(:world, :phone) = await atTheEnd(tester, isCut: true);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 2000);
      expect(screen(tester), contains('اكتملت الرحلة'));
      expect(world.steps, isEmpty);
      await wait(tester, 60000);
      final cutAt = world.requests.length;
      world.restore();
      await phone.standAt(hospital);
      await wait(tester, 12000);
      expect(world.steps, ['arrive', 'start', 'finish']);
      expect(world.ride!['state'], 'completed');
      final sent = [
        for (final request in world.requests)
          if (request.url.path.contains('/captain/rides/')) world.bodyOf(request),
      ];
      expect(sent[1]['code'], world.code);
      expect(sent[2]['received'], 160_00);
      for (final (index, step) in sent.indexed) {
        final (:happened, sent: now) = timesOf(step);
        expect(now.difference(happened), greaterThan(const Duration(seconds: 50)));
        if (index > 0) expect(happened.isAfter(timesOf(sent[index - 1]).happened), isTrue);
      }
      // A position before them would tell the server that the phone was never away.
      final after = [for (final request in world.requests.skip(cutAt)) request.url.path];
      final position = after.indexWhere((path) => path.endsWith('/position'));
      if (position >= 0) {
        expect(position, greaterThan(after.lastIndexWhere((path) => path.endsWith('/finish'))));
      }
    });

    testWidgets('AC-5 the system closes the app at every step in between', (tester) async {
      Future<void> again(CaptainApp app) async {
        await close(tester);
        await open(tester, world: app.world, phone: app.phone, again: true);
      }

      final app = await arrived(tester, isCut: true);
      final CaptainApp(:world, :phone) = app;
      await again(app);
      expect(screen(tester), contains('اطلب الرمز من خالد'));
      await typeCode(tester, world.code);
      await again(app);
      expect(shows('توقفنا قبل الوجهة'), findsOneWidget);
      await phone.standAt(hospital);
      await press(tester, 'وصلنا');
      await again(app);
      expect(screen(tester), contains('استلم من خالد'));
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 1500);
      await close(tester);
      world.restore();
      await open(tester, world: world, phone: phone, again: true);
      await wait(tester, 6000);
      expect(world.steps, ['arrive', 'start', 'finish']);
      expect(world.ride!['receipt'], containsPair('received', 160_00));
    });

    testWidgets('AC-5 a stop midway costs what the phone shows', (tester) async {
      final handle = tester.ensureSemantics();
      final CaptainApp(:world, :phone) = await riding(tester, isCut: true);
      await phone.standAt(CaptainWorld.onTheWay(.5));
      await press(tester, 'توقفنا قبل الوجهة');
      await press(tester, 'الزبون يريد النزول هنا');
      await wait(tester, 1000);
      expect(screen(tester), contains('سعر الطريق المقطوع'));
      expect(says(tester, '130'), isTrue);
      await press(tester, 'استلمت 130 ل.س');
      await wait(tester, 1500);
      world.restore();
      await wait(tester, 10000);
      expect(world.steps, ['arrive', 'start', 'stop', 'finish']);
      final stop = world.bodyOf(world.to('POST captain/rides/ID/stop').single);
      expect(stop['shownPrice'], 130_00);
      expect(stop['reason'], 'customer_wants_out');
      expect(world.bodyOf(world.to('POST captain/rides/ID/finish').single)['received'], 130_00);
      handle.dispose();
    });

    testWidgets('AC-5 AC-7 the customer had cancelled before the steps arrived, and the captain hears it', (
      tester,
    ) async {
      final CaptainApp(:world) = await atTheEnd(tester, isCut: true);
      world.cancel();
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 2500);
      await press(tester, 'أكمل العمل');
      world.restore();
      await wait(tester, 12000);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
      expect(screen(tester), contains('كان الإلغاء قبل أن يصلنا ما سجّلته'));
      await press(tester, 'أكمل العمل');
      expect(screen(tester), contains(_waiting));
    });

    testWidgets('AC-7 a ride that was cancelled long ago is told all the same', (tester) async {
      final CaptainApp(:world) = await onTheWay(tester);
      world.cut();
      await wait(tester, 20000);
      final id = world.ride!['id'];
      world
        ..rides = [
          {
            ...world.past(1041, hospital, at: clock.now(), state: 'cancelled'),
            'id': id,
            'endedBy': 'customer',
          },
        ]
        ..ride = null
        ..restore();
      await wait(tester, 9000);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
    });

    testWidgets('AC-6 the wrong code is told also where the cash is taken', (tester) async {
      final CaptainApp(:world, :phone) = await arrived(tester, isCut: true);
      await typeCode(tester, '1111');
      await wait(tester, 20000);
      await phone.standAt(hospital);
      await press(tester, 'وصلنا');
      world.restore();
      await wait(tester, 8000);
      expect(screen(tester), contains('سألنا خالد إن كان معك'));
      expect(screen(tester), contains('استلم من خالد'));
    });

    testWidgets('AC-7 a new destination on the way to the customer is told', (tester) async {
      final CaptainApp(:world) = await onTheWay(tester);
      world.changeDestination(market, 210_00);
      await wait(tester, 1500);
      expect(screen(tester), contains('غيّر خالد الوجهة'));
      await press(tester, 'فهمت');
      expect(screen(tester), isNot(contains('غيّر خالد الوجهة')));
    });

    testWidgets('AC-5 after the work the phone stays awake until the cash has arrived', (tester) async {
      final CaptainApp(:world, :phone) = await atTheEnd(tester, isCut: true);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 2500);
      await press(tester, 'أوقف العمل');
      expect(phone.isWorking, isTrue);
      expect(phone.standing, contains('نرسل رحلتك الأخيرة'));
      world.restore();
      await wait(tester, 12000);
      expect(world.steps.last, 'finish');
      expect(world.atWork, isFalse);
      expect(phone.isWorking, isFalse);
    });

    testWidgets('AC-2 AC-5 an order comes while the end of a ride made without internet still stands there', (
      tester,
    ) async {
      final CaptainApp(:world) = await atTheEnd(tester, isCut: true);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 30000);
      world.restore();
      await wait(tester, 20000);
      expect(world.steps.last, 'finish');
      expect(screen(tester), contains('اكتملت الرحلة'));
      world.order();
      await wait(tester, 2000);
      expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
      await press(tester, 'أقبل الرحلة');
      await wait(tester, 1500);
      expect(screen(tester), contains('لا أستطيع الوصول'));
    });

    testWidgets('AC-7 an order comes before the captain has read that the ride was cancelled', (
      tester,
    ) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      world.cancel();
      await wait(tester, 1500);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
      world.order();
      await wait(tester, 2000);
      expect(phone.ringing, isNotNull);
      expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
      await press(tester, 'لا، شكرًا');
      await wait(tester, 1500);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
      await press(tester, 'أكمل العمل');
      expect(screen(tester), contains(_waiting));
    });

    testWidgets('AC-6 whoever is not in the car: no order covers it before the captain has read it', (
      tester,
    ) async {
      final CaptainApp(:world) = await arrived(tester, isCut: true);
      await typeCode(tester, '1111');
      await wait(tester, 20000);
      world.restore();
      await wait(tester, 8000);
      world
        ..sayInHisCar(isIn: false)
        ..order();
      await wait(tester, 2000);
      expect(screen(tester), contains('أوقفنا هذه الرحلة'));
      expect(shows('أقبل الرحلة'), findsNothing);
      await press(tester, 'أكمل العمل');
      expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
    });

    testWidgets('AC-3 AC-10 over the end of a ride: how an order ended, and «هل ما زلت هنا؟»', (
      tester,
    ) async {
      final CaptainApp(:world) = await atTheEnd(tester);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 2000);
      world.order();
      await wait(tester, 2000);
      world.loseOffer('taken');
      await wait(tester, 1500);
      expect(screen(tester), contains('اكتملت الرحلة'));
      expect(screen(tester), contains('أخذ الطلب كابتن آخر. هذا لا يؤثر عليك.'));
      world.askIfHere();
      await wait(tester, 1500);
      expect(screen(tester), contains('هل ما زلت هنا؟'));
    });

    testWidgets('AC-7 the end of a ride is asked for again until the answer has come', (tester) async {
      final CaptainApp(:world) = await onTheWay(tester);
      final id = world.ride!['id'];
      world
        ..rides = [
          {
            ...world.past(1041, hospital, at: clock.now(), state: 'cancelled'),
            'id': id,
            'endedBy': 'customer',
          },
        ]
        ..refusals['GET captain/rides'] = (503, {})
        ..ride = null
        ..tell();
      await wait(tester, 6000);
      world.refusals.clear();
      world.tell();
      await wait(tester, 4000);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
    });

    testWidgets('AC-5 nobody signs out while the cash of a ride waits on the phone', (tester) async {
      final CaptainApp(:world) = await atTheEnd(tester, isCut: true);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 2500);
      await press(tester, 'أكمل العمل');
      await press(tester, 'حسابي');
      await press(tester, 'تسجيل الخروج');
      expect(screen(tester), contains('رحلتك الأخيرة ومبلغها ما زالا على هذا الهاتف'));
      expect(shows('تسجيل الخروج'), findsOneWidget);
      world.restore();
      await wait(tester, 12000);
      expect(world.steps.last, 'finish');
      expect(shows('تسجيل الخروج'), findsNWidgets(2));
    });

    testWidgets('AC-4 «وصلنا» pressed too early leads back to the way', (tester) async {
      final CaptainApp(:world) = await atTheEnd(tester);
      await press(tester, 'لم نصل بعد، أعد الطريق');
      expect(screen(tester), contains('توقفنا قبل الوجهة'));
      expect(world.steps, isNot(contains('finish')));
    });

    testWidgets('AC-4 a code that was refused for another reason can be typed again', (tester) async {
      final CaptainApp(:world) = await arrived(tester);
      world.refusals['POST captain/rides/ID/start'] = (409, {'code': 'refused'});
      await typeCode(tester, world.code);
      world.refusals.clear();
      await wait(tester, 1000);
      await typeCode(tester, world.code);
      expect(screen(tester), contains('توقفنا قبل الوجهة'));
    });

    testWidgets('AC-2 the trouble of an earlier ride is not shown on the next order', (tester) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      await phone.standAt(meeting);
      world.refusals['POST captain/rides/ID/arrive'] = (409, {'code': 'refused'});
      await press(tester, 'وصلت');
      world
        ..refusals.clear()
        ..ride = null
        ..tell();
      await wait(tester, 4000);
      world.order();
      await wait(tester, 1500);
      expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
      expect(screen(tester), isNot(contains('لم يصل قبولك')));
    });

    testWidgets('INV-11 a start whose answer was lost does not swallow the next one', (tester) async {
      final world = CaptainWorld()..losesAnswerTo = 'POST captain/work';
      await open(tester, world: world);
      await press(tester, 'ابدأ العمل');
      await wait(tester, 8000);
      expect(world.atWork, isTrue);
      await press(tester, 'أوقف العمل');
      await wait(tester, 1000);
      expect(world.atWork, isFalse);
      await press(tester, 'ابدأ العمل');
      await wait(tester, 1500);
      expect(world.atWork, isTrue);
      expect(screen(tester), contains('أوقف العمل'));
    });

    testWidgets('INV-11 a step whose answer was lost goes again with its key and its time', (tester) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      await phone.standAt(meeting);
      world.losesAnswerTo = 'POST captain/rides/ID/arrive';
      await press(tester, 'وصلت');
      await wait(tester, 10000);
      final sent = world.to('POST captain/rides/ID/arrive').toList();
      expect(sent.length, greaterThan(1));
      expect(sent.map(world.keyOf).toSet(), hasLength(1));
      expect(sent.map((one) => world.bodyOf(one)['happenedAt']).toSet(), hasLength(1));
      expect(screen(tester), contains('اطلب الرمز من خالد'));
      expect(world.ride!['version'], 2);
    });

    testWidgets('AC-5 on a slow line the captain goes on, and no step is sent twice', (tester) async {
      final CaptainApp(:world, :phone) = await onTheWay(tester);
      await phone.standAt(meeting);
      world.slow['POST captain/rides/ID/arrive'] = const Duration(seconds: 5);
      await press(tester, 'وصلت');
      await wait(tester, 6000);
      expect(screen(tester), contains('اطلب الرمز من خالد'));
      expect(world.to('POST captain/rides/ID/arrive'), hasLength(1));
    });

    testWidgets('AC-5 what the work does not need may fail, and the captain works all the same', (
      tester,
    ) async {
      final world = CaptainWorld();
      for (final what in ['home', 'landmarks', 'captain/rides', 'captain/about']) {
        world.refusals['GET $what'] = (503, {});
      }
      await atWork(tester, world: world);
      await wait(tester, 8000);
      expect(screen(tester), isNot(contains('بلا إنترنت')));
      world.order();
      await wait(tester, 1500);
      expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
    });

    testWidgets('AC-5 the lost connection is said, and that it does not stop the ride', (tester) async {
      final CaptainApp(:world) = await riding(tester);
      world.cut();
      await wait(tester, 20000);
      expect(screen(tester), contains('بلا إنترنت. أكمل رحلتك كالعادة.'));
      world.restore();
      await wait(tester, 8000);
      expect(screen(tester), isNot(contains('بلا إنترنت')));
    });

    testWidgets('AC-6 a wrong code: stop somewhere safe while the customer is asked, and he is in the car', (
      tester,
    ) async {
      final CaptainApp(:world) = await arrived(tester, isCut: true);
      await typeCode(tester, '1111');
      expect(screen(tester), contains('نتأكد من الرمز حين يعود الإنترنت. أكمل الرحلة.'));
      await wait(tester, 20000);
      world.restore();
      await wait(tester, 8000);
      expect(screen(tester), contains('قف في مكان آمن'));
      expect(screen(tester), contains('سألنا خالد إن كان معك'));
      world.sayInHisCar(isIn: true);
      await wait(tester, 1500);
      expect(screen(tester), isNot(contains('قف في مكان آمن')));
      expect(shows('توقفنا قبل الوجهة'), findsOneWidget);
    });

    testWidgets('AC-6 a wrong code, and the customer is not in the car', (tester) async {
      final CaptainApp(:world) = await arrived(tester, isCut: true);
      await typeCode(tester, '1111');
      await wait(tester, 20000);
      world.restore();
      await wait(tester, 8000);
      world.sayInHisCar(isIn: false);
      await wait(tester, 1500);
      expect(screen(tester), contains('أوقفنا هذه الرحلة'));
      expect(screen(tester), contains('قال خالد إنه ليس في سيارتك'));
      expect(screen(tester), isNot(contains('اتصل بنا')));
    });

    testWidgets('AC-6 the code is refused as soon as the line is back: the captain types it again', (
      tester,
    ) async {
      final CaptainApp(:world) = await arrived(tester, isCut: true);
      await typeCode(tester, '1111');
      // Back within seconds, so the server treats it like any other wrong code.
      world.restore();
      await wait(tester, 7000);
      expect(world.ride!['state'], 'arrived');
      expect(screen(tester), contains('اطلب الرمز من خالد'));
      expect(screen(tester), contains('ليس هذا الرمز'));
      await typeCode(tester, world.code);
      expect(world.ride!['state'], 'in_progress');
    });
  });

  group('over everything', () {
    testWidgets('AC-7 the customer cancels while a question is open', (tester) async {
      final CaptainApp(:world) = await onTheWay(tester);
      await press(tester, 'لا أستطيع الوصول');
      world.cancel();
      await wait(tester, 1500);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
      expect(shows('أكمل العمل').hitTestable(), findsOneWidget);
      expect(shows('الطريق مغلق'), findsNothing);
      expect(screen(tester), contains('لا تكمل الطريق إليه'));
      await press(tester, 'أكمل العمل');
      expect(screen(tester), contains(_waiting));
    });

    testWidgets('AC-7 a new destination with its price, over an open question', (tester) async {
      final handle = tester.ensureSemantics();
      final CaptainApp(:world, :map) = await riding(tester);
      await press(tester, 'توقفنا قبل الوجهة');
      world.changeDestination(market, 210_00);
      await wait(tester, 1500);
      expect(shows('غيّر خالد الوجهة').hitTestable(), findsOneWidget);
      expect(screen(tester), contains('سوق الخضار'));
      expect(says(tester, '210'), isTrue);
      expect(map.scene!.end?.longitude, market['longitude']);
      await press(tester, 'فهمت');
      expect(screen(tester), isNot(contains('غيّر خالد الوجهة')));
      expect(screen(tester), contains('سوق الخضار'));
      handle.dispose();
    });

    testWidgets('AC-7 a cancelled ride stands over another page of the app', (tester) async {
      final CaptainApp(:world) = await arrived(tester);
      await press(tester, 'الزبون لم يأتِ');
      world.cancel();
      await wait(tester, 1500);
      expect(shows('أكمل العمل').hitTestable(), findsOneWidget);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
    });
  });

  group('the cash', () {
    testWidgets('AC-8 an amount far above the price is asked about once more', (tester) async {
      final CaptainApp(:world) = await atTheEnd(tester);
      await press(tester, 'استلمت مبلغًا آخر');
      expect(screen(tester), contains('كم استلمت؟'));
      expect(screen(tester), contains('اكتب المبلغ أولًا'));
      await typeKeys(tester, '1600');
      expect(screen(tester), contains('هذا أكثر بكثير من السعر 160. هل كتبته صحيحًا؟'));
      expect(screen(tester), contains('يرى الزبون المبلغ على وصله كما تكتبه.'));
      expect(world.to('POST captain/rides/ID/finish'), isEmpty);
      await tester.tap(find.byKey(const ValueKey('key-erase')).last);
      await wait(tester, 300);
      expect(screen(tester), isNot(contains('هل كتبته صحيحًا؟')));
      await press(tester, 'سجّل 160 ل.س');
      await wait(tester, 1500);
      expect(world.bodyOf(world.to('POST captain/rides/ID/finish').single)['received'], 160_00);
    });

    testWidgets('AC-8 another amount is recorded as it was typed, and shown beside the price', (
      tester,
    ) async {
      final CaptainApp(:world) = await atTheEnd(tester);
      await press(tester, 'استلمت مبلغًا آخر');
      await typeKeys(tester, '150');
      expect(screen(tester), contains('أقل من السعر بـ 10'));
      await press(tester, 'سجّل 150 ل.س');
      await wait(tester, 2500);
      expect(world.bodyOf(world.to('POST captain/rides/ID/finish').single)['received'], 150_00);
      expect(screen(tester), contains('اكتملت الرحلة'));
      expect(screen(tester), contains('السعر المقفل'));
    });
  });

  group('ending before', () {
    testWidgets('AC-9 withdrawing says what happens to the customer', (tester) async {
      final CaptainApp(:world) = await onTheWay(tester);
      await press(tester, 'لا أستطيع الوصول');
      expect(world.steps, isEmpty);
      await press(tester, 'الطريق مغلق');
      await wait(tester, 1000);
      expect(world.steps, ['withdraw']);
      expect(screen(tester), contains('نبحث لخالد عن سيارة أخرى.'));
      expect(screen(tester), isNot(contains('سلامتك أولًا')));
      await press(tester, 'تمام');
      expect(screen(tester), contains(_waiting));
    });

    testWidgets('AC-9 withdrawing without internet is not kept for later', (tester) async {
      final CaptainApp(:world) = await onTheWay(tester);
      world.cut();
      await wait(tester, 20000);
      await press(tester, 'لا أستطيع الوصول');
      expect(screen(tester), contains('لا يصل اعتذارك الآن، وخالد ما زال ينتظرك.'));
      expect(shows('الطريق مغلق'), findsNothing);
      world.restore();
      await wait(tester, 8000);
      expect(world.steps, isEmpty);
    });

    testWidgets('AC-9 no-show is possible after five minutes and is asked about', (tester) async {
      final CaptainApp(:world) = await arrived(tester);
      await press(tester, 'الزبون لم يأتِ');
      expect(screen(tester), contains('خالد لم يأتِ؟'));
      expect(shows('لم يأتِ، أذهب'), findsNothing);
      expect(screen(tester), matches(RegExp(r'بقي 4:\d\d')));
      await wait(tester, 300000);
      expect(world.steps, ['arrive']);
      await press(tester, 'لم يأتِ، أذهب');
      await wait(tester, 1000);
      expect(world.steps, ['arrive', 'no-show']);
      expect(screen(tester), contains('انتظرت 5 دقائق ولم يأتِ خالد'));
    });

    testWidgets('AC-9 both kinds of stopping say what the customer pays', (tester) async {
      final CaptainApp(:world) = await riding(tester);
      await press(tester, 'توقفنا قبل الوجهة');
      expect(screen(tester), contains('يدفع سعر الطريق المقطوع'));
      expect(screen(tester), contains('لا يدفع الزبون شيئًا'));
      expect(screen(tester), contains('يرى الزبون السبب الذي تختاره.'));
      expect(world.steps, ['arrive', 'start']);
      await press(tester, 'تعطلت السيارة أو لا أستطيع الإكمال');
      await wait(tester, 1000);
      expect(world.bodyOf(world.to('POST captain/rides/ID/stop').single)['reason'], 'car_broken');
      expect(screen(tester), contains('سلامتك'));
      expect(shows('أوقف العمل حتى أصلحها'), findsOneWidget);
      expect(world.to('POST captain/rides/ID/finish'), isEmpty);
    });
  });

  group('«هل ما زلت هنا؟»', () {
    testWidgets('AC-10 an order that comes meanwhile does not answer the question', (tester) async {
      final CaptainApp(:world) = await atWork(tester);
      world.askIfHere();
      await wait(tester, 1200);
      final before = world.to('POST captain/work').length;
      world.order();
      await wait(tester, 2000);
      expect(screen(tester), contains('أقبل الرحلة'));
      expect(world.to('POST captain/work').length, before);
      world.loseOffer('expired');
      await wait(tester, 1500);
      expect(screen(tester), contains('هل ما زلت هنا؟'));
      expect(world.to('POST captain/work').length, before);
    });

    testWidgets('AC-10 one press says yes', (tester) async {
      final CaptainApp(:world) = await atWork(tester);
      world.askIfHere();
      await wait(tester, 1200);
      expect(screen(tester), contains('هل ما زلت هنا؟'));
      await press(tester, 'نعم، أنا هنا');
      expect(world.bodyOf(world.to('POST captain/work').last), {'atWork': true});
      expect(screen(tester), isNot(contains('هل ما زلت هنا؟')));
      expect(screen(tester), contains(_waiting));
    });

    for (final isCut in [false, true]) {
      testWidgets('AC-10 without an answer the work ends after 2 minutes${isCut ? ', also offline' : ''}', (
        tester,
      ) async {
        final CaptainApp(:world, :phone) = await atWork(tester);
        world.askIfHere();
        await wait(tester, 1200);
        if (isCut) world.cut();
        await wait(tester, 100000);
        expect(screen(tester), contains('هل ما زلت هنا؟'));
        if (!isCut) {
          await wait(tester, 19000);
          world.endWork();
        } else {
          await wait(tester, 24000);
        }
        await wait(tester, 2000);
        expect(screen(tester), contains('أنت خارج العمل'));
        expect(phone.isWorking, isFalse);
        final before = world.to('POST captain/position').length;
        await phone.standAt(market);
        await wait(tester, 11000);
        expect(world.to('POST captain/position').length, before);
      });
    }
  });

  group('the other pages', () {
    CaptainWorld withRides() {
      final world = CaptainWorld();
      final noon = clock.now();
      world.rides = [
        world.past(1040, hospital, at: noon.subtract(const Duration(seconds: 1))),
        world.past(1039, market, at: noon.subtract(const Duration(days: 1)), received: 200_00),
        world.past(1038, quba, at: noon.subtract(const Duration(days: 1, minutes: 5)), state: 'cancelled'),
      ];
      return world;
    }

    testWidgets('AC-12 my rides open without internet', (tester) async {
      final world = withRides();
      await open(tester, world: world);
      await press(tester, 'رحلاتي');
      await close(tester);
      world.cut();
      await open(tester, world: world, again: true);
      await press(tester, 'رحلاتي');
      await wait(tester, 1000);
      expect(screen(tester), contains('هذه رحلاتك المحفوظة على هاتفك.'));
      expect(screen(tester), contains('مستشفى الحكمة التخصصي'));
      expect(screen(tester), contains('ألغاها الزبون'));
      await press(tester, 'سوق الخضار');
      expect(screen(tester), contains('200 ل.س'));
      expect(screen(tester), contains('ليلى'));
    });

    testWidgets('AC-12 the account shows the car as the customer looks for it', (tester) async {
      await open(tester);
      await press(tester, 'حسابي');
      expect(screen(tester), contains('أحمد العلي'));
      await press(tester, 'سيارتي');
      for (final text in ['حلب 123456', 'كيا ريو', 'أصفر']) {
        expect(screen(tester), contains(text));
      }
    });

    testWidgets('INV-12 whoever signs out leaves no ride, person or token on the phone', (tester) async {
      await open(tester, world: withRides());
      await press(tester, 'رحلاتي');
      await press(tester, 'حسابي');
      await press(tester, 'تسجيل الخروج');
      await press(tester, 'تسجيل الخروج');
      await wait(tester, 1500);
      final left = jsonEncode(await keptOnThePhone());
      for (final personal in ['ليلى', '933000456', 'a-token', 'N-1040', '123456']) {
        expect(left, isNot(contains(personal)));
      }
    });
  });

  group('everybody', () {
    /// Each page of the app, one after the other, and what brings a captain there.
    Future<void> everyPage(
      WidgetTester tester,
      CaptainApp app,
      Future<void> Function(String page) look,
    ) async {
      final CaptainApp(:world, :phone) = app;
      await look('prepare');
      await press(tester, 'هاتفي جاهز');
      await look('off work');
      await press(tester, 'ابدأ العمل');
      await phone.standAt(market);
      await look('at work');
      for (final (tab, name) in [('رحلاتي', 'rides'), ('المساعدة', 'help'), ('حسابي', 'account')]) {
        await press(tester, tab);
        await look(name);
      }
      await press(tester, 'سيارتي');
      await look('my car');
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 900);
      await press(tester, 'العمل');
      world.order(seconds: 90);
      await wait(tester, 1500);
      await look('offer');
      await press(tester, 'أقبل الرحلة');
      await wait(tester, 1000);
      await look('the way there');
      await press(tester, 'لا أستطيع الوصول');
      await look('withdrawing');
      await press(tester, 'أكمل الطريق');
      await phone.standAt(meeting);
      await press(tester, 'وصلت');
      await wait(tester, 1000);
      await look('the code');
      await typeCode(tester, '1111');
      await look('a wrong code');
      await press(tester, 'الزبون لم يأتِ');
      await look('no-show');
      await press(tester, 'أنتظر');
      await typeCode(tester, world.code);
      await wait(tester, 1000);
      await look('the ride');
      world.changeDestination(market, 210_00);
      await wait(tester, 1000);
      await look('a new destination');
      await press(tester, 'فهمت');
      await press(tester, 'توقفنا قبل الوجهة');
      await look('stopping');
      await press(tester, 'أكمل الرحلة');
      await phone.standAt(market);
      await press(tester, 'وصلنا');
      await look('the cash');
      await press(tester, 'استلمت مبلغًا آخر');
      await typeKeys(tester, '1600');
      await look('another amount');
      await press(tester, 'سجّل 1,600 ل.س');
      await wait(tester, 3500);
      await look('the end');
      await press(tester, 'أكمل العمل');
      world.askIfHere();
      await wait(tester, 1000);
      await look('still here');
    }

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-12 by ${setting.name}, text × $textSize: nothing is cut or hidden, no balance', (
          tester,
        ) async {
          final app = await open(
            tester,
            setting: setting,
            textSize: textSize,
            still: true,
            isPrepared: false,
          );
          await everyPage(tester, app, (page) async {
            expect(tester.takeException(), isNull, reason: page);
            await complete(tester, page);
            for (final word in ['رصيد', 'عمولة', 'عمولت', 'أرباح', 'يبقى لك']) {
              expect(screen(tester), isNot(contains(word)), reason: page);
            }
          });
        });
      }
    }

    testWidgets('AC-12 a screen reader finds a name on everything that can be pressed', (tester) async {
      final handle = tester.ensureSemantics();
      final app = await open(tester, still: true, isPrepared: false);
      await everyPage(tester, app, (page) async {
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline), reason: page);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline), reason: page);
      });
      handle.dispose();
    });

    testWidgets('AC-12 with the largest text both answers to an offer are seen without scrolling', (
      tester,
    ) async {
      final app = await open(tester, textSize: 2);
      await press(tester, 'ابدأ العمل');
      app.world.order(seconds: 60);
      await wait(tester, 2000);
      for (final button in ['أقبل الرحلة', 'لا، شكرًا']) {
        expect(shows(button).hitTestable(), findsOneWidget);
        expect(tester.getRect(shows(button)).bottom, lessThanOrEqualTo(640));
      }
    });

    testWidgets('AC-12 with "reduce motion" an offer is there at once', (tester) async {
      final CaptainApp(:world) = await atWork(tester, still: true);
      world.order();
      await wait(tester, 100);
      expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
      expect(shows(_waiting).hitTestable(), findsNothing);
    });

    testWidgets('AC-12 with "reduce motion" the word about the lost line comes and goes', (tester) async {
      final CaptainApp(:world) = await atWork(tester, still: true);
      world.order();
      await wait(tester, 100);
      await press(tester, 'أقبل الرحلة');
      world.cut();
      await wait(tester, 12000);
      expect(screen(tester), contains('بلا إنترنت'));
      world.restore();
      await wait(tester, 12000);
      expect(screen(tester), isNot(contains('بلا إنترنت')));
    });
  });
}
