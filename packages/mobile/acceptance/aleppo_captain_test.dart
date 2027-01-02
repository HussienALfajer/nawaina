// S-029: the road to Aleppo and doors with names, on the phone of the captain.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'aleppo_world.dart' show emergency, garage, termsOf;
import 'captain_test.dart' show typeCode;
import 'captain_world.dart';
import 'customer_test.dart' show complete;
import 'customer_world.dart' as customer show loadFont;

final Json toGarage = place('كراجات حلب', garage['longitude'] as double, garage['latitude'] as double);
final Json atDoor = place(
  'باب الإسعاف، مستشفى الحكمة التخصصي',
  emergency['longitude'] as double,
  emergency['latitude'] as double,
);

/// Ahmad is at work and stands at the market.
Future<CaptainApp> atWork(
  WidgetTester tester, {
  Brightness setting = Brightness.light,
  double textSize = 1,
}) async {
  final app = await open(tester, setting: setting, textSize: textSize);
  await press(tester, 'ابدأ العمل');
  await app.phone.standAt(market);
  await wait(tester, 600);
  return app;
}

const road = {'metres': 46_200, 'minutes': 55};
final rules = termsOf(penalty: 200_00, rest: 50);

void main() {
  setUpAll(customer.loadFont);

  testWidgets('AC-6 an offer to Aleppo says so, on the locked screen too, and lasts 30 seconds', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    final CaptainApp(:world, :phone) = await atWork(tester);
    world.order(seconds: 30, to: toGarage, price: 900_00, more: {...road, 'way': 'to_aleppo'});
    await wait(tester, 1500);
    for (final text in ['طلب إلى حلب', 'كراجات حلب', '46.2 كم']) {
      expect(screen(tester), contains(text));
    }
    expect(says(tester, '900'), isTrue);
    expect(screen(tester), isNot(contains('طلب جديد')));
    expect(phone.ringing.toString(), contains('طلب إلى حلب، 900 ل.س نقدًا'));
    // Twice as long as inside Azaz.
    await wait(tester, 20000);
    expect(shows('أقبل الرحلة'), findsOneWidget);
    await press(tester, 'أقبل الرحلة');
    expect(screen(tester), contains('لا أستطيع الوصول'));
    handle.dispose();
  });

  testWidgets('AC-6 an offer from Aleppo says that, and one inside Azaz stays as it was', (tester) async {
    final CaptainApp(:world) = await atWork(tester);
    world.order(from: toGarage, to: meeting, price: 900_00, more: {...road, 'way': 'from_aleppo'});
    await wait(tester, 1500);
    expect(screen(tester), contains('طلب من حلب'));
    await press(tester, 'لا، شكرًا');
    await wait(tester, 800);
    world.order(more: {'way': 'azaz'});
    await wait(tester, 1500);
    expect(screen(tester), contains('طلب جديد'));
  });

  testWidgets('AC-7 without internet a stop on the road costs what the server said for this part of it', (
    tester,
  ) async {
    final CaptainApp(:world, :phone) = await atWork(tester);
    world.order(to: toGarage, price: 900_00, more: {...road, 'way': 'to_aleppo', 'terms': rules});
    await wait(tester, 1500);
    await press(tester, 'أقبل الرحلة');
    await wait(tester, 1000);
    await phone.standAt(meeting);
    await press(tester, 'وصلت');
    await wait(tester, 1000);
    Json on(double part) => {
      for (final side in const ['longitude', 'latitude'])
        side: (meeting[side] as double) + ((toGarage[side] as double) - (meeting[side] as double)) * part,
    };
    world.change({
      'priceAlong': [
        for (final (part, price) in [(0.0, 200_00), (.1, 200_00), (.3, 580_00), (.4, 630_00), (1.0, 900_00)])
          {...on(part), 'price': price},
      ],
    });
    await wait(tester, 600);
    await typeCode(tester, world.code);
    await phone.standAt(on(.31));
    world.cut();
    await press(tester, 'توقفنا قبل الوجهة');
    expect(
      screen(tester),
      contains(
        'داخل حلب السعر كاملًا، وعلى الطريق سعر الجزء المقطوع ونصف الباقي. ونسأل الزبون إن كان هذا صحيحًا',
      ),
    );
    await press(tester, 'الزبون يريد النزول هنا');
    await wait(tester, 900);
    expect(screen(tester), contains('580'));
    expect(screen(tester), contains('نزل الزبون قبل الوجهة. هذا السعر بحسب قاعدة طريق حلب.'));
    expect(screen(tester), isNot(contains('900')));
  });

  testWidgets('AC-10 the captain reads the door, drives to it and arrives there', (tester) async {
    final CaptainApp(:world, :phone) = await atWork(tester);
    world.order(to: atDoor);
    await wait(tester, 1500);
    expect(screen(tester), contains('باب الإسعاف، مستشفى الحكمة التخصصي'));
    await press(tester, 'أقبل الرحلة');
    await wait(tester, 1000);
    await phone.standAt(meeting);
    await press(tester, 'وصلت');
    await wait(tester, 1000);
    await typeCode(tester, world.code);
    expect(screen(tester), contains('باب الإسعاف، مستشفى الحكمة التخصصي'));
    await phone.standAt(atDoor);
    await press(tester, 'وصلنا');
    await wait(tester, 900);
    expect(screen(tester), contains('استلم من خالد'));
  });

  // Every state on the smallest phone, in the four looks that `pnpm pictures` draws.
  for (final (setting, textSize) in [
    (Brightness.light, 1.0),
    (Brightness.light, 2.0),
    (Brightness.dark, 1.0),
    (Brightness.dark, 1.3),
  ]) {
    testWidgets('AC-12 the offer and the way, ${setting.name}, text × $textSize', (tester) async {
      final CaptainApp(:world, :phone) = await atWork(tester, setting: setting, textSize: textSize);
      world.order(
        seconds: 30,
        from: toGarage,
        to: meeting,
        price: 900_00,
        more: {...road, 'way': 'from_aleppo'},
      );
      await wait(tester, 1500);
      await complete(tester, 'offer from Aleppo');
      await press(tester, 'لا، شكرًا');
      world.order(
        seconds: 30,
        from: atDoor,
        to: toGarage,
        price: 900_00,
        more: {...road, 'way': 'to_aleppo', 'terms': rules},
      );
      await wait(tester, 1500);
      await complete(tester, 'offer to Aleppo');
      await press(tester, 'أقبل الرحلة');
      await wait(tester, 1000);
      await complete(tester, 'to the customer at a door');
      await phone.standAt(atDoor);
      await press(tester, 'وصلت');
      await wait(tester, 1000);
      await typeCode(tester, world.code);
      await complete(tester, 'driving to Aleppo');
      await press(tester, 'توقفنا قبل الوجهة');
      await complete(tester, 'why we stopped on the road');
      await press(tester, 'الزبون يريد النزول هنا');
      await wait(tester, 900);
      await complete(tester, 'got out on the road');
    });
  }
}
