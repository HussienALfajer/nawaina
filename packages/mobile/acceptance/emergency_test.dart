// S-023: the button of emergencies on both apps, the ride that the family follows, and a captain who leaves a
// dangerous street. The real server is in apps/server/acceptance/safety, a real phone in the walk of the owner.
import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_world.dart' as captain;
import 'customer_world.dart';
import 'pictures.dart';
import 'safety_world.dart';

const _team = 'وصل مكانك إلى فريق نوينا';
const _unheard = 'لا إنترنت، فلم يصل مكانك بعد';

/// Khaled waits for Ahmad, or sits in his car.
Future<Customer> onRide(
  WidgetTester tester, {
  bool isRiding = true,
  bool still = false,
  double textSize = 1,
  Brightness setting = Brightness.light,
  Location location = Location.on,
}) async {
  final world = World();
  world.ride = world.newRide(world.quoteOf(quba, hospital));
  world.accept();
  if (isRiding) {
    world
      ..arrive()
      ..start();
  }
  final app = await open(
    tester,
    world: world,
    still: still,
    textSize: textSize,
    setting: setting,
    location: location,
  );
  expect(hasHelp(), isTrue, reason: screen(tester));
  return app;
}

/// A place of the first alarm that is sent.
Json pressOf(World world) => world.bodyOf(world.to('POST alarms').first);

/// Ahmad is at work or not, and nobody orders.
Future<captain.CaptainApp> asCaptain(
  WidgetTester tester, {
  bool works = true,
  captain.CaptainWorld? world,
}) async {
  final app = await captain.open(tester, world: world);
  if (works) await press(tester, 'ابدأ العمل');
  await app.phone.standAt(market);
  await wait(tester, 600);
  return app;
}

Future<captain.CaptainApp> toKhaled(WidgetTester tester) async {
  final app = await asCaptain(tester);
  app.world.order();
  await wait(tester, 1500);
  await press(tester, 'أقبل الرحلة');
  await wait(tester, 1200);
  return app;
}

void main() {
  setUpAll(loadFont);

  group('the button', () {
    testWidgets('AC-4 AC-13 what to tell the police stands there before the dialler opens, and afterwards', (
      tester,
    ) async {
      final Customer(:world, :phone) = await onRide(tester);
      await pressHelp(tester);
      expect(screen(tester), contains('هل أنت في خطر؟'));
      for (final text in ['قل للشرطة', 'مسجد قباء', 'كيا ريو، أصفر', 'حلب 123456']) {
        expect(screen(tester), contains(text));
      }
      // Whoever only looks has not called for help.
      expect(world.alarmsMade, 0);
      expect(phone.dialled, isEmpty);

      await press(tester, 'اتصل بالشرطة');
      expect(phone.dialled, [policePhone]);
      expect(world.alarmsMade, 1);
      final sent = pressOf(world);
      expect(sent['rideId'], world.ride!['id']);
      expect((sent['place'] as Json)['latitude'], closeTo(herePlace.latitude, 1e-6));
      expect(screen(tester), contains(_team));
      for (final text in ['مسجد قباء', 'كيا ريو، أصفر', 'حلب 123456', 'لا نخبر الكابتن بذلك']) {
        expect(screen(tester), contains(text));
      }
    });

    testWidgets('AC-9 behind the dialler the place goes on moving, every 5 seconds until the end', (
      tester,
    ) async {
      final Customer(:world, :phone) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      await goBehind(tester);
      expect(phone.isFollowed, isTrue);
      expect(phone.standing, isNotEmpty);
      final before = world.alarmPlaces.length;
      await phone.moveTo(37.046, 36.5852);
      await wait(tester, 10500);
      expect(world.alarmPlaces.length - before, inInclusiveRange(2, 4));
      expect(world.alarmPlaces.last!['longitude'], 37.046);
      await phone.moveTo(37.05, 36.585);
      await wait(tester, 5500);
      expect(world.alarmPlaces.last!['longitude'], 37.05);

      world.closeAlarm(DateTime.now().toUtc().toIso8601String());
      await wait(tester, 6000);
      expect(phone.isFollowed, isFalse);
      final atTheEnd = world.alarmPlaces.length;
      await wait(tester, 12000);
      expect(world.alarmPlaces.length, atTheEnd);
      expect(world.to('POST alarms/ID/places').length, lessThan(9));
      await comeBack(tester);
      expect(screen(tester), contains('أُغلق النداء'));
      await press(tester, 'عد إلى الرحلة');
      expect(screen(tester), contains('السعر المقفل'));
    });

    testWidgets('AC-4 without internet the dialler opens at once, and the alarm arrives by itself, once', (
      tester,
    ) async {
      final Customer(:world, :phone) = await onRide(tester);
      world.isCut = true;
      await wait(tester, 4000);
      await pressHelp(tester);
      expect(screen(tester), contains('المكالمة تعمل بلا إنترنت'));
      expect(screen(tester), contains('من مسجد قباء إلى مستشفى الحكمة التخصصي'));
      await tester.tap(shows('اتصل بالشرطة').last);
      // Before a single second has passed.
      await wait(tester, 100);
      expect(phone.dialled, [policePhone]);
      await wait(tester, 1000);
      expect(screen(tester), contains(_unheard));
      expect(screen(tester), contains('حلب 123456'));

      world
        ..isCut = false
        ..losesAnswerTo = 'POST alarms';
      await wait(tester, 11000);
      expect(world.to('POST alarms'), hasLength(2));
      expect(world.alarmsMade, 1);
      expect(screen(tester), contains(_team));
    });

    testWidgets('AC-4 also when the app was closed in between', (tester) async {
      final Customer(:world, :phone) = await onRide(tester);
      world.isCut = true;
      await wait(tester, 4000);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      await close(tester);
      world.isCut = false;
      await wait(tester, 9000);
      expect(world.alarmsMade, 0);

      await open(tester, world: world, again: true, phone: phone);
      await wait(tester, 6000);
      expect(world.alarmsMade, 1);
      expect(phone.isFollowed, isTrue);
      expect(shows('طلبت المساعدة'), findsOneWidget, reason: screen(tester));
      await press(tester, 'افتح');
      expect(screen(tester), contains(_team));
      // Opened once more it is still the same one.
      await close(tester);
      await open(tester, world: world, again: true, phone: phone);
      await wait(tester, 6000);
      expect(world.alarmsMade, 1);
    });

    testWidgets('AC-4 AC-9 nothing waits for a phone that does not know where it is', (tester) async {
      final phone = SafetyPhone(tester);
      final world = World();
      await open(tester, world: world, phone: phone, phoneSays: () => Completer<Json>().future);
      await pressHelp(tester);
      await tester.tap(shows('اتصل بالشرطة').last);
      await wait(tester, 100);
      expect(phone.dialled, [policePhone]);
      await wait(tester, 500);
      expect(world.alarmsMade, 1);
      expect(pressOf(world)['place'], isNull);
      expect(pressOf(world)['noPlace'], 'unknown');
      // It is told as soon as it is known, and not with the next beat.
      await phone.moveTo(37.05, 36.585);
      await wait(tester, 500);
      expect(world.alarmPlaces.last!['longitude'], 37.05);
    });

    testWidgets('AC-9 a phone that does not allow its place: both sides read it', (tester) async {
      final Customer(:world, :phone) = await onRide(tester, location: Location.refused);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      expect(phone.dialled, [policePhone]);
      expect(world.noPlaces.first, 'refused');
      expect(screen(tester), contains('وصل نداؤك، ولا نعرف مكانك'));
      expect(shows('اسمح بمكاني'), findsOneWidget);
    });

    testWidgets('AC-12 without the number of the police there is no button', (tester) async {
      final world = World()..home['policePhone'] = null;
      await open(tester, world: world);
      expect(screen(tester), contains('إلى أين'));
      expect(hasHelp(), isFalse);
      world.home['policePhone'] = policePhone;
      await goBehind(tester);
      await comeBack(tester);
      expect(hasHelp(), isTrue);
    });

    testWidgets('AC-13 outside a ride nothing names a car, and without internet nothing names a place', (
      tester,
    ) async {
      final Customer(:world) = await open(tester);
      await pressHelp(tester);
      expect(screen(tester), contains('مسجد قباء'));
      expect(screen(tester), isNot(contains('السيارة')));
      expect(screen(tester), isNot(contains('أرسل مكاني إلى أهلي')));
      await press(tester, 'اتصل بالشرطة');
      expect(pressOf(world)['rideId'], isNull);
      expect(screen(tester), isNot(contains('السيارة')));
      expect(screen(tester), isNot(contains('لا نخبر')));
      world.isCut = true;
      await wait(tester, 6000);
      expect(screen(tester), isNot(contains('قل للشرطة')));
    });

    testWidgets('AC-13 with no place within 500 metres the ride is named by its ends', (tester) async {
      final world = World();
      world.ride = world.newRide(world.quoteOf(quba, hospital));
      world
        ..accept()
        ..arrive()
        ..start();
      final phone = SafetyPhone(tester);
      await open(tester, world: world, phone: phone, phoneSays: () => at(37.12, 36.62));
      await pressHelp(tester);
      expect(screen(tester), contains('من مسجد قباء إلى مستشفى الحكمة التخصصي'));
      expect(screen(tester), isNot(contains('أنا قرب')));
      await press(tester, 'اتصل بالشرطة');
      // 400 metres from the market.
      await phone.moveTo(37.0518, 36.5908);
      await wait(tester, 6000);
      expect(screen(tester), contains('أنا قرب'));
    });
  });

  group('what is told is still true', () {
    testWidgets('AC-13 a place from long ago is not told to the police', (tester) async {
      var isLost = false;
      final world = World();
      world.ride = world.newRide(world.quoteOf(quba, hospital));
      world
        ..accept()
        ..arrive()
        ..start();
      await open(
        tester,
        world: world,
        phone: SafetyPhone(tester),
        phoneSays: () =>
            isLost ? Completer<Json>().future : at(quba['longitude'] as double, quba['latitude'] as double),
      );
      isLost = true;
      await wait(tester, 70000);
      await pressHelp(tester);
      expect(screen(tester), isNot(contains('أنا قرب')));
      expect(screen(tester), contains('من مسجد قباء إلى مستشفى الحكمة التخصصي'));
    });

    testWidgets('AC-13 opening the sheet looks for the phone again', (tester) async {
      var isAtHospital = false;
      await open(
        tester,
        phone: SafetyPhone(tester),
        phoneSays: () {
          final place = isAtHospital ? hospital : quba;
          return at(place['longitude'] as double, place['latitude'] as double);
        },
      );
      isAtHospital = true;
      await wait(tester, 70000);
      await pressHelp(tester);
      await wait(tester, 500);
      expect(screen(tester), contains('أنا قرب'));
      expect(screen(tester), contains('مستشفى الحكمة التخصصي'));
      expect(screen(tester), isNot(contains('مسجد قباء')));
    });

    testWidgets('AC-13 an alarm stays about the car of its press when another captain takes the ride', (
      tester,
    ) async {
      final Customer(:world, :phone) = await onRide(tester, isRiding: false);
      world.isCut = true;
      await wait(tester, 4000);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      // Ahmad leaves, and somebody else comes.
      world.change({
        'captain': {
          ...world.ride!['captain'] as Json,
          ...{'firstName': 'سامر', 'model': 'هيونداي', 'colour': 'أبيض', 'plate': 'إدلب 654321'},
        },
      });
      world.isCut = false;
      await wait(tester, 11000);
      expect(pressOf(world)['plate'], 'حلب 123456');
      expect(screen(tester), contains(_team));
      expect(screen(tester), contains('حلب 123456'));
      expect(screen(tester), isNot(contains('إدلب 654321')));
      await press(tester, 'أرسل مكاني إلى أهلي');
      expect(plain(phone.shared.single), contains('حلب 123456'));
    });

    testWidgets(
      'AC-4 pressed again before it could leave, the first time counts and a newer place is added',
      (tester) async {
        final phone = SafetyPhone(tester);
        final world = World();
        await open(tester, world: world, phone: phone, phoneSays: () => Completer<Json>().future);
        world.isCut = true;
        await wait(tester, 4000);
        await pressHelp(tester);
        await press(tester, 'اتصل بالشرطة');
        await wait(tester, 20000);
        await phone.moveTo(37.05, 36.585);
        await press(tester, 'اتصل بالشرطة');
        expect(phone.dialled, hasLength(2));
        world.isCut = false;
        await wait(tester, 11000);
        expect(world.alarmsMade, 1);
        final sent = pressOf(world);
        final [pressedAt, sentAt] = [
          for (final name in ['pressedAt', 'sentAt']) DateTime.parse(sent[name] as String),
        ];
        expect(sentAt.difference(pressedAt), greaterThan(const Duration(seconds: 20)));
        expect((sent['place'] as Json)['longitude'], 37.05);
      },
    );

    testWidgets('AC-4 pressed again after an alarm that was closed unseen, it rings anew', (tester) async {
      final Customer(:world) = await onRide(tester);
      await pressHelp(tester);
      world.losesAnswerTo = 'POST alarms';
      await press(tester, 'اتصل بالشرطة');
      world.isCut = true;
      expect(world.alarmsMade, 1);
      world.closeAlarm(DateTime.now().toUtc().toIso8601String());
      await wait(tester, 20000);
      await press(tester, 'اتصل بالشرطة');
      world.isCut = false;
      await wait(tester, 11000);
      expect(world.alarmsMade, 2);
      expect(world.alarm!['state'], 'ringing');
    });

    testWidgets('AC-13 on the next ride the police hear of the car of that ride', (tester) async {
      final Customer(:world) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      expect(screen(tester), contains('حلب 123456'));
      // This ride ended, and another car came. The alarm is still open.
      world.change({
        'id': id(77),
        'captain': {
          ...world.ride!['captain'] as Json,
          ...{'firstName': 'سامر', 'model': 'هيونداي', 'colour': 'أبيض', 'plate': 'إدلب 654321'},
        },
      });
      await wait(tester, 6000);
      expect(screen(tester), contains('إدلب 654321'));
      expect(screen(tester), isNot(contains('حلب 123456')));
    });

    testWidgets(
      'AC-14 the family gets the point where no place has a name, and the way when nobody knows it',
      (tester) async {
        final world = World();
        world.ride = world.newRide(world.quoteOf(quba, hospital));
        world
          ..accept()
          ..arrive()
          ..start();
        final phone = SafetyPhone(tester);
        await open(tester, world: world, phone: phone, phoneSays: () => at(37.12, 36.62));
        await pressHelp(tester);
        await press(tester, 'أرسل مكاني إلى أهلي');
        expect(plain(phone.shared.single), contains('mlat=36.62000&mlon=37.12000'));
        world.isCut = true;
        await wait(tester, 70000);
        await press(tester, 'أرسل مكاني إلى أهلي');
        expect(plain(phone.shared.last), contains('من مسجد قباء إلى مستشفى الحكمة التخصصي'));
      },
    );
  });

  group('while somebody follows', () {
    testWidgets('AC-6 AC-14 a second press opens the page, and whoever follows stays', (tester) async {
      final Customer(:world, :phone) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.follow('ريم');
      await wait(tester, 6000);
      expect(screen(tester), contains('معك الآن ريم'));
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 1100);
      expect(shows('معك الآن ريم'), findsOneWidget);
      await pressHelp(tester);
      expect(screen(tester), isNot(contains('هل أنت في خطر؟')));
      expect(screen(tester), contains('معك الآن ريم'));
      expect(world.to('POST alarms'), hasLength(1));
      expect(world.alarm!['follower'], 'ريم');
      // The police can be called again from here.
      await press(tester, 'اتصل بالشرطة');
      expect(phone.dialled, hasLength(2));
      expect(world.alarmsMade, 1);

      world.loseFollower();
      await wait(tester, 6000);
      expect(screen(tester), contains('انقطع الاتصال مع ريم، ونرن عند الجميع'));
    });

    testWidgets('AC-5 when nobody answers the page says so', (tester) async {
      final Customer(:world) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.ringAtEverybody();
      await wait(tester, 6000);
      expect(screen(tester), contains('وصل مكانك، ولم يجب أحد بعد'));
    });

    testWidgets('AC-7 «أنا بخير» closes nothing, and whoever needs help again is not fine any more', (
      tester,
    ) async {
      final Customer(:world) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      await press(tester, 'أنا بخير الآن');
      expect(world.to('POST alarms/ID/fine'), hasLength(1));
      expect(shows('وصلنا أنك بخير'), findsOneWidget);
      expect(shows('أنا بخير الآن'), findsNothing);
      // Nobody is told to hurry who has just said that all is well.
      world.ringAtEverybody();
      await wait(tester, 6000);
      expect(screen(tester), isNot(contains('لا تنتظرنا')));
      expect(shows('وصلنا أنك بخير'), findsOneWidget);
      // What is true of the team is still said.
      expect(screen(tester), contains('وصل مكانك، ولم يجب أحد بعد'));
      world.follow('ريم');
      await wait(tester, 6000);
      world.loseFollower();
      await wait(tester, 6000);
      expect(shows('وصلنا أنك بخير'), findsOneWidget);
      expect(screen(tester), contains('انقطع الاتصال مع ريم، ونرن عند الجميع'));
      final before = world.alarmPlaces.length;
      await wait(tester, 6000);
      expect(world.alarmPlaces.length, greaterThan(before));
      expect(world.alarm!['state'], 'ringing');

      await press(tester, 'اتصل بالشرطة');
      expect(world.alarm!['fineAt'], isNull);
      expect(world.alarmsMade, 1);
      expect(shows('أنا بخير الآن'), findsOneWidget);
    });

    testWidgets('AC-7 AC-9 whoever is fine still reads that nobody knows the place', (tester) async {
      final Customer(:world) = await onRide(tester, location: Location.refused);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      await press(tester, 'أنا بخير الآن');
      await wait(tester, 6000);
      expect(screen(tester), contains('وصل نداؤك، ولا نعرف مكانك'));
      world.ringAtEverybody();
      await wait(tester, 6000);
      expect(screen(tester), contains('وصل نداؤك، ولم يجب أحد بعد، ولا نعرف مكانك'));
    });

    testWidgets('AC-7 «أنا بخير» without internet arrives later, once', (tester) async {
      final Customer(:world) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.isCut = true;
      await wait(tester, 6000);
      await press(tester, 'أنا بخير الآن');
      expect(screen(tester), contains('نخبر الفريق أنك بخير حين يعود الإنترنت.'));
      world.isCut = false;
      await wait(tester, 11000);
      expect(world.to('POST alarms/ID/fine'), hasLength(1));
      expect(shows('وصلنا أنك بخير'), findsOneWidget);
    });

    testWidgets('AC-14 «أرسل مكاني إلى أهلي» hands over place, car, plate and link', (tester) async {
      final Customer(:world, :phone) = await onRide(tester);
      await pressHelp(tester);
      await press(tester, 'أرسل مكاني إلى أهلي');
      final message = plain(phone.shared.single);
      for (final text in ['أحتاج إلى مساعدة', 'مسجد قباء', 'كيا ريو', 'أصفر', 'حلب 123456', sharedUrl]) {
        expect(message, contains(text));
      }
      expect(world.isShared, isTrue);
      // It neither calls the police nor the team.
      expect(world.alarmsMade, 0);
    });
  });

  group('the family', () {
    testWidgets('AC-1 the ride is shared with a message, and stopped again', (tester) async {
      final Customer(:world, :phone) = await onRide(tester);
      await press(tester, 'شارك رحلتك');
      expect(screen(tester), contains('من يفتح الرابط يرى السيارة حتى تصل'));
      expect(world.isShared, isFalse);
      await press(tester, 'أرسلها');
      final message = plain(phone.shared.single);
      for (final text in ['أحمد', 'كيا ريو', 'حلب 123456', 'مستشفى الحكمة التخصصي', sharedUrl]) {
        expect(message, contains(text));
      }
      for (final secret in ['4827', '160', '0944', '+963', 'العلي', 'الحسن']) {
        expect(message, isNot(contains(secret)));
      }
      await wait(tester, 3500);
      expect(shows('أهلك يرون رحلتك'), findsOneWidget, reason: screen(tester));

      await press(tester, 'أهلك يرون رحلتك');
      await press(tester, 'أوقف المشاركة');
      expect(world.isShared, isFalse);
      await wait(tester, 3500);
      expect(shows('شارك رحلتك'), findsOneWidget);
    });

    testWidgets('AC-1 without internet nothing is promised', (tester) async {
      final Customer(:world, :phone) = await onRide(tester);
      world.isCut = true;
      await wait(tester, 4000);
      await press(tester, 'شارك رحلتك');
      expect(shows('أرسلها'), findsNothing);
      expect(screen(tester), contains('ينتظر الإنترنت'));
      expect(phone.shared, isEmpty);
    });

    testWidgets('AC-15 a car without news for a minute is grey, with the time of its place', (tester) async {
      final Customer(:world, :map) = await onRide(tester);
      expect(map.scene!.isStale, isFalse);
      final captainOf = world.ride!['captain'] as Json;
      world.change({
        'captain': {
          ...captainOf,
          'positionAt': DateTime.now().subtract(const Duration(seconds: 130)).toUtc().toIso8601String(),
        },
      });
      await wait(tester, 4000);
      expect(map.scene!.isStale, isTrue);
      expect(screen(tester), contains('لم يصلنا مكان السيارة منذ دقيقتين.'));
    });
  });

  group('the captain', () {
    testWidgets('AC-4 AC-13 the same button on the way to a customer', (tester) async {
      final captain.CaptainApp(:world, :hands) = await toKhaled(tester);
      await pressHelp(tester);
      for (final text in ['سوق الخضار', 'كيا ريو', 'حلب 123456']) {
        expect(screen(tester), contains(text));
      }
      expect(screen(tester), isNot(contains('أرسل مكاني إلى أهلي')));
      await press(tester, 'اتصل بالشرطة');
      expect(hands.dialled, [policePhone]);
      expect(world.bodyOf(world.to('POST alarms').single)['rideId'], world.ride!['id']);
      expect(screen(tester), contains('لا نخبر الزبون بذلك'));
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await wait(tester, 1100);
      expect(shows('طلبت المساعدة'), findsOneWidget);
      expect(screen(tester), contains('لا أستطيع الوصول'));
    });

    testWidgets('AC-9 off work the phone says where it is as long as the alarm is open', (tester) async {
      final captain.CaptainApp(:world, :phone) = await asCaptain(tester, works: false);
      expect(phone.isWorking, isFalse);
      await pressHelp(tester);
      expect(screen(tester), isNot(contains('السيارة')));
      await press(tester, 'اتصل بالشرطة');
      expect(phone.isWorking, isTrue);
      expect(phone.standing, isNot(contains('في العمل')));
      await phone.standAt(hospital);
      await wait(tester, 5500);
      expect(world.alarmPlaces.last!['longitude'], hospital['longitude']);
      // Nobody works, so the place goes nowhere else.
      expect(world.to('POST captain/position'), isEmpty);
      world.closeAlarm(DateTime.now().toUtc().toIso8601String());
      await wait(tester, 6000);
      expect(phone.isWorking, isFalse);
    });

    testWidgets('AC-9 the button works for somebody who is suspended', (tester) async {
      final world = captain.CaptainWorld()..suspend('وصلتنا شكوى.');
      final captain.CaptainApp(:hands) = await asCaptain(tester, works: false, world: world);
      expect(screen(tester), contains('وصلتنا شكوى.'));
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      expect(hands.dialled, [policePhone]);
      expect(world.alarmsMade, 1);
    });

    testWidgets('AC-4 an order rings over the page of the alarm, which stands there again afterwards', (
      tester,
    ) async {
      final captain.CaptainApp(:world) = await asCaptain(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.order(seconds: 60);
      await wait(tester, 1500);
      expect(screen(tester), contains('أقبل الرحلة'));
      await press(tester, 'لا، شكرًا');
      expect(shows('طلب المساعدة'), findsOneWidget, reason: screen(tester));
      expect(world.alarm!['state'], 'ringing');
    });

    testWidgets('AC-10 whoever leaves a dangerous street reads that it counts for nothing', (tester) async {
      final captain.CaptainApp(:world) = await toKhaled(tester);
      await press(tester, 'لا أستطيع الوصول');
      expect(screen(tester), contains('لماذا لا تستطيع الوصول؟'));
      for (final reason in ['السيارة تعطلت', 'الطريق مغلق', 'ظرف طارئ', 'لا يؤثر عليك أبدًا']) {
        expect(screen(tester), contains(reason));
      }
      await press(tester, 'المنطقة خطرة');
      await wait(tester, 1000);
      expect(world.steps, ['withdraw']);
      final sent = world.requests.lastWhere((one) => one.url.path.endsWith('/withdraw'));
      expect(jsonDecode(sent.body), containsPair('reason', 'unsafe_area'));
      expect(screen(tester), contains('تركت الرحلة'));
      expect(screen(tester), contains('سلامتك أولًا.'));
      expect(screen(tester), contains('نبحث لخالد عن سيارة أخرى.'));
      await press(tester, 'تمام');
      expect(screen(tester), contains('الطلب التالي'));
    });

    testWidgets('AC-10 the next ride stands before the word about the one that was left', (tester) async {
      final captain.CaptainApp(:world) = await toKhaled(tester);
      await press(tester, 'لا أستطيع الوصول');
      await press(tester, 'الطريق مغلق');
      await wait(tester, 1000);
      expect(screen(tester), contains('تركت الرحلة'));
      world.order();
      await wait(tester, 1500);
      await press(tester, 'أقبل الرحلة');
      await wait(tester, 1200);
      expect(screen(tester), isNot(contains('تركت الرحلة')));
      expect(screen(tester), contains('لا أستطيع الوصول'));
    });
  });

  group('AC-16 every screen', () {
    for (final (setting, textSize) in [
      (Brightness.light, 1.0),
      (Brightness.dark, 1.0),
      (Brightness.light, 2.0),
      (Brightness.dark, 2.0),
    ]) {
      testWidgets('of the customer, ${setting.name}, text × $textSize', (tester) async {
        final Customer(:world) = await onRide(tester, setting: setting, textSize: textSize, still: true);
        await press(tester, 'شارك رحلتك');
        expect(shows('أرسلها'), findsOneWidget);
        await picture(tester, 'sharing the ride');
        await tester.tap(find.bySemanticsLabel('أغلق').last);
        await wait(tester, 1100);
        await pressHelp(tester);
        // The first thing to press is seen without scrolling.
        expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
        await picture(tester, 'help');
        await press(tester, 'اتصل بالشرطة');
        expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget, reason: 'on the page');
        for (final (happens, says) in [
          (world.ringAtEverybody, 'وصل مكانك، ولم يجب أحد بعد'),
          (() => world.follow('ريم'), 'معك الآن ريم'),
          (world.loseFollower, 'انقطع الاتصال مع ريم، ونرن عند الجميع'),
          (() => world.isCut = true, 'انقطع الإنترنت بعد أن وصل نداؤك'),
        ]) {
          happens();
          await wait(tester, 6000);
          expect(screen(tester), contains(says));
          expect(tester.takeException(), isNull);
          await picture(tester, says);
        }
        await press(tester, 'أنا بخير الآن');
        world.isCut = false;
        await wait(tester, 6000);
        world.closeAlarm(DateTime.now().toUtc().toIso8601String());
        await wait(tester, 6000);
        expect(screen(tester), contains('أُغلق النداء'));
        await picture(tester, 'closed');
      });

      testWidgets('of the captain, ${setting.name}, text × $textSize', (tester) async {
        final app = await captain.open(tester, setting: setting, textSize: textSize, still: true);
        void fits(String page) {
          expect(tester.takeException(), isNull, reason: page);
          expect(hasHelp(), isTrue, reason: page);
        }

        fits('off work');
        await picture(tester, 'off work');
        await press(tester, 'ابدأ العمل');
        await app.phone.standAt(market);
        await wait(tester, 600);
        fits('at work');
        await picture(tester, 'at work');
        app.world.order();
        await wait(tester, 1500);
        await press(tester, 'أقبل الرحلة');
        await wait(tester, 1200);
        fits('on the way');
        await picture(tester, 'on the way');
        await pressHelp(tester);
        expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
        await press(tester, 'اتصل بالشرطة');
        await wait(tester, 1200);
        expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget, reason: 'on the page');
        await picture(tester, 'the page of the help');
        await tester.tap(find.bySemanticsLabel('رجوع').first);
        await wait(tester, 1200);
        expect(shows('طلبت المساعدة'), findsOneWidget);
        await press(tester, 'لا أستطيع الوصول');
        await press(tester, 'المنطقة خطرة');
        await wait(tester, 1500);
        expect(screen(tester), contains('سلامتك أولًا.'));
        await picture(tester, 'a dangerous place');
        expect(tester.takeException(), isNull);
      });

      testWidgets('of the captain with the customer, ${setting.name}, text × $textSize', (tester) async {
        final app = await captain.open(tester, setting: setting, textSize: textSize, still: true);
        void fits(String page) {
          expect(tester.takeException(), isNull, reason: page);
          expect(hasHelp(), isTrue, reason: page);
        }

        await press(tester, 'ابدأ العمل');
        await app.phone.standAt(market);
        await wait(tester, 600);
        app.world.order();
        await wait(tester, 1500);
        await press(tester, 'أقبل الرحلة');
        await wait(tester, 1200);
        await app.phone.standAt(captain.meeting);
        await press(tester, 'وصلت');
        await wait(tester, 1000);
        expect(shows('اطلب الرمز من خالد'), findsOneWidget);
        fits('at the pickup');
        await picture(tester, 'at the pickup');
        await pressHelp(tester);
        expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
        await tester.tap(find.bySemanticsLabel('أغلق').last);
        await wait(tester, 1100);
        for (final digit in app.world.code.split('')) {
          final key = find.byKey(ValueKey('key-$digit')).last;
          await tester.ensureVisible(key);
          await tester.tap(key);
          await tester.pump(const Duration(milliseconds: 30));
        }
        await wait(tester, 1800);
        fits('with the customer');
        await picture(tester, 'with the customer');
      });
    }
  });
}
