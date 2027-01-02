// S-029: one published price to Aleppo and back, and the right door, on the phone of the customer.
import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'aleppo_world.dart';
import 'customer_test.dart' show complete;
import 'customer_world.dart';

const hospitalName = 'مستشفى الحكمة التخصصي';
const question = 'نسأل: هل يوجد كابتن قربك في حلب؟';
const nobody = 'لا سيارة قربك في حلب الآن';

/// Khaled stands at the garage in Aleppo and wants to go to the market of Azaz.
Future<Customer> fromAleppo(WidgetTester tester, World world) async {
  final customer = await open(
    tester,
    world: world,
    phoneSays: () => at(atTheGarage.longitude, atTheGarage.latitude),
  );
  await search(tester);
  await press(tester, 'سوق الخضار');
  return customer;
}

/// Khaled rides to the garage and got out in the middle of the road, as the captain says.
Future<World> gotOut(
  WidgetTester tester, {
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) async {
  final Customer(:world) = await open(
    tester,
    world: roadWorld(),
    setting: setting,
    textSize: textSize,
    still: still,
  );
  await search(tester);
  await reach(tester, 'كراجات حلب');
  await press(tester, 'كراجات حلب');
  await pull(tester);
  world
    ..accept()
    ..arrive()
    ..start();
  await wait(tester, 4000);
  world
    ..change({
      'price': 670_00,
      'stop': {'reason': 'customer_wants_out', 'isDisputed': false, 'isAsked': true, 'agreedPrice': 900_00},
    })
    ..finish();
  await wait(tester, 4000);
  return world;
}

void main() {
  setUpAll(loadFont);

  group('to Aleppo', () {
    testWidgets('AC-1 the published price stands in the search, and the price page has the same', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final Customer(:world) = await open(tester, world: roadWorld());
      expect(screen(tester), contains('46 كم، للسيارة كلها'), reason: 'on the first page');
      await search(tester);
      for (final text in ['في أعزاز', 'إلى حلب، السعر للسيارة كلها', 'كراجات حلب', '900 ل.س', '950 ل.س']) {
        expect(screen(tester), contains(text));
      }
      await press(tester, 'كراجات حلب');
      expect((askedOf(world)['to'] as Map)['landmarkId'], garage['id']);
      expect(says(tester, '900'), isTrue);
      expect(screen(tester), contains('تدفع نقدًا'));
      expect(screen(tester), contains('للسيارة كلها'));
      expect(screen(tester), isNot(contains('أبعد')));
      await pull(tester);
      expect(world.ride!['price'], 900_00);
      handle.dispose();
    });

    testWidgets('AC-1 to the door of a house the page says both parts of the price', (tester) async {
      final handle = tester.ensureSemantics();
      final Customer(:world, :map) = await open(tester, world: roadWorld());
      await search(tester);
      await press(tester, 'باب بيت في حلب');
      // The map begins in Aleppo, and not at the customer.
      expect(map.scene!.view.every((spot) => spot.latitude < 36.28), isTrue);
      await map.moveTo(tester, brother.longitude, brother.latitude);
      await press(tester, 'هنا وجهتي');
      expect(says(tester, '990'), isTrue);
      expect(screen(tester), contains('مكان في حلب'));
      expect(screen(tester), contains('للسيارة كلها: 900 إلى كراجات حلب، و90 لـ 3 كم أبعد'));
      await pull(tester);
      expect(world.ride!['price'], 990_00);
      handle.dispose();
    });

    testWidgets('AC-1 a name or the kind «حلب» finds what lies in Aleppo', (tester) async {
      await open(tester, world: roadWorld());
      await search(tester);
      await tester.enterText(find.byType(EditableText).last, 'مشفى الجامعة');
      await wait(tester, 700);
      expect(screen(tester), contains('مشفى الجامعة'));
      await tester.enterText(find.byType(EditableText).last, '');
      await wait(tester, 400);
      await press(tester, 'حلب');
      expect(screen(tester), contains('جامعة حلب'));
      expect(shows('سوق الخضار'), findsNothing);
    });

    testWidgets('AC-1 whoever scrolls to Aleppo and back is not given the keyboard again', (tester) async {
      await open(tester, world: roadWorld(), textSize: 2);
      await search(tester);
      expect(tester.testTextInput.isVisible, isTrue);
      await reach(tester, 'من حلب إلى أعزاز');
      expect(find.byType(EditableText), findsNothing);
      expect(tester.testTextInput.isVisible, isFalse);
      for (var i = 0; i < 9; i++) {
        await tester.dragFrom(const Offset(180, 300), const Offset(0, 300));
        await wait(tester, 400);
      }
      expect(find.byType(EditableText), findsOneWidget);
      expect(tester.testTextInput.isVisible, isFalse);
    });

    testWidgets('AC-4 without a table there is no word about Aleppo', (tester) async {
      final Customer(:world) = await open(tester, world: roadWorld(isSold: false));
      expect(screen(tester), isNot(contains('حلب')));
      await search(tester);
      expect(screen(tester), isNot(contains('حلب')));
      world.refusals['POST quotes'] = (409, {'code': 'outside_service_area'});
      await press(tester, 'سوق الخضار');
      expect(screen(tester), contains('نوصل داخل أعزاز وقراها.'));
    });

    testWidgets('AC-4 what we do not sell is refused with what we do sell', (tester) async {
      final Customer(:world) = await open(tester, world: roadWorld());
      world.refusals['POST quotes'] = (409, {'code': 'outside_service_area'});
      await search(tester);
      await press(tester, 'سوق الخضار');
      expect(screen(tester), contains('نوصل داخل أعزاز وقراها، وبينها وبين حلب.'));
      expect(shows('اسحب لتطلب'), findsNothing);
    });

    testWidgets('AC-6 the page that searches names three minutes', (tester) async {
      await open(tester, world: roadWorld());
      await search(tester);
      await press(tester, 'كراجات حلب');
      await pull(tester);
      await wait(tester, 1200);
      expect(screen(tester), contains('نخبرك خلال 3 دقائق على الأكثر.'));
    });

    testWidgets('AC-9 the rules name the 200 of this road', (tester) async {
      await open(tester, world: roadWorld());
      await search(tester);
      await press(tester, 'كراجات حلب');
      await press(tester, 'متى يزيد السعر؟');
      expect(screen(tester), contains('200'));
      expect(screen(tester), isNot(contains('50 ل.س')));
    });

    testWidgets(
      'AC-7 whoever reads the price reads what getting out early costs, and all of it in the rules',
      (tester) async {
        await open(tester, world: roadWorld());
        await search(tester);
        await press(tester, 'كراجات حلب');
        expect(
          screen(tester),
          contains(
            'إن نزلت قبل وجهتك: داخل حلب تدفع السعر كاملًا، '
            'وعلى الطريق سعر الطريق المقطوع ونصف سعر الطريق الباقي.',
          ),
        );
        // Beside the button, whatever lies below the edge.
        await press(tester, 'السعر إن نزلت قبل الوجهة');
        expect(screen(tester), contains('إن نزلت قبل وجهتك'));
        expect(screen(tester), contains('قبل الخروج من أعزاز: 200 ل.س، أو سعر الطريق المقطوع إن كان أكثر.'));
        expect(screen(tester), contains('على الطريق: سعر الطريق المقطوع ونصف سعر الطريق الباقي.'));
        expect(screen(tester), contains('داخل حلب: السعر كاملًا.'));
        expect(screen(tester), contains('إن تعطلت السيارة لا تدفع شيئًا.'));
        expect(screen(tester), contains('ولا ينقص السعر على هذا الطريق.'));
      },
    );

    testWidgets(
      'AC-7 a part that the owner has changed is read as it is, and inside Azaz there is no such rule',
      (tester) async {
        final world = roadWorld();
        world.priced = (quote, {required to}) {
          final its = roadPrice(quote, to: to);
          return its['way'] == 'azaz'
              ? its
              : {
                  ...its,
                  'terms': {...its['terms'] as Json, 'stopRestPercent': 30},
                };
        };
        await open(tester, world: world);
        await search(tester);
        await press(tester, 'كراجات حلب');
        expect(screen(tester), contains('سعر الطريق المقطوع و30% من سعر الطريق الباقي.'));
        await close(tester);

        await open(tester, world: roadWorld());
        await search(tester);
        await press(tester, 'سوق الخضار');
        expect(screen(tester), contains('متى يزيد السعر؟'));
        expect(screen(tester), isNot(contains('إن نزلت قبل وجهتك')));
      },
    );

    testWidgets('AC-12 without internet the places are there, and a price is not invented', (tester) async {
      final world = roadWorld();
      await open(tester, world: world);
      await close(tester);
      world.isCut = true;
      await open(tester, world: world, again: true);
      await search(tester);
      expect(screen(tester), contains('نبحث في الأماكن المحفوظة على هاتفك.'));
      await reach(tester, 'كراجات حلب');
      await press(tester, 'كراجات حلب');
      expect(screen(tester), contains('لم نحسب السعر.'));
      expect(shows('اسحب لتطلب'), findsNothing);
    });
  });

  group('back from Aleppo', () {
    testWidgets('AC-5 nobody near: it is said before an order, with a call to us and another question', (
      tester,
    ) async {
      final world = roadWorld();
      await fromAleppo(tester, world);
      expect(screen(tester), contains(nobody));
      expect(screen(tester), contains('لم نرسل طلبك.'));
      expect(shows('اتصل بنا لنبحث لك'), findsOneWidget);
      expect(world.to('POST rides'), isEmpty);
      world.isCaptainNear = true;
      await press(tester, 'اسأل مرة ثانية');
      expect(screen(tester), contains('اسحب لتطلب'));
      await pull(tester);
      expect(world.ride!['way'], 'from_aleppo');
      expect(world.ride!['price'], 900_00);
    });

    testWidgets('AC-5 while the answer takes five seconds nothing is ordered, and the page says so', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final world = roadWorld()
        ..isCaptainNear = true
        ..slow['POST quotes/ID/captain-near'] = const Duration(seconds: 5);
      await fromAleppo(tester, world);
      expect(screen(tester), contains(question));
      expect(screen(tester), contains('لم نطلب شيئًا بعد.'));
      expect(screen(tester), contains('السعر للسيارة كلها'));
      expect(says(tester, '900'), isTrue);
      expect(shows('اسحب لتطلب'), findsNothing);
      await wait(tester, 5000);
      expect(screen(tester), contains('اسحب لتطلب'));
      expect(world.to('POST rides'), isEmpty);
      handle.dispose();
    });

    testWidgets('AC-5 whoever goes back while it is asked is not pulled forward again', (tester) async {
      final world = roadWorld()
        ..isCaptainNear = true
        ..slow['POST quotes/ID/captain-near'] = const Duration(seconds: 5);
      await fromAleppo(tester, world);
      await tester.tap(find.bySemanticsLabel('رجوع').last);
      await wait(tester, 6000);
      expect(screen(tester), isNot(contains('اسحب لتطلب')));
    });

    testWidgets('AC-5 an answer that comes while the page still leaves calls nobody back', (tester) async {
      for (final isNear in [true, false]) {
        // From the first page, where nothing lies below the question.
        final world = roadWorld(hasBeen: true)
          ..isCaptainNear = isNear
          ..held['POST quotes/ID/captain-near'] = Completer();
        await open(tester, world: world, phoneSays: () => at(atTheGarage.longitude, atTheGarage.latitude));
        await press(tester, hospitalName);
        await press(tester, 'باب الإسعاف');
        expect(screen(tester), contains(question));
        await tester.tap(find.bySemanticsLabel('رجوع').last);
        await wait(tester, 100);
        world.held['POST quotes/ID/captain-near']!.complete();
        await wait(tester, 2000);
        expect(tester.takeException(), isNull);
        expect(shows('ابحث عن مكان أو معلم'), findsOneWidget);
        expect(screen(tester), isNot(contains(nobody)));
        expect(screen(tester), isNot(contains('اسحب لتطلب')));
        await close(tester);
      }
    });

    testWidgets('AC-5 none of this type: the page names it, its price, and asks for the other one', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final world = roadWorld();
      await fromAleppo(tester, world);
      expect(screen(tester), contains('سألنا عن تكسي أصفر فقط.'));
      expect(screen(tester), contains('السعر للسيارة كلها'));
      expect(says(tester, '900'), isTrue);
      world.isCaptainNear = true;
      await press(tester, 'اسأل عن سيارة خاصة');
      await pull(tester);
      expect(world.ride!['vehicleType'], 'private');
      expect(world.ride!['price'], 760_00);
      handle.dispose();
    });

    testWidgets('AC-5 an order after too many questions says to wait, and is no unknown error', (
      tester,
    ) async {
      final world = roadWorld()..isCaptainNear = true;
      await fromAleppo(tester, world);
      world.refusals['POST rides'] = (429, {'code': 'too_many_tries'});
      await pull(tester);
      await wait(tester, 800);
      expect(screen(tester), contains('سألت مرات كثيرة. انتظر دقيقة'));
      expect(screen(tester), isNot(contains('غير متوقع')));
      expect(shows('اتصل بنا لنبحث لك'), findsOneWidget);
      expect(world.ride, isNull);
    });

    testWidgets('AC-5 without an answer, or after too many questions, the page says what to do', (
      tester,
    ) async {
      final world = roadWorld();
      world.refusals['POST quotes/ID/captain-near'] = (
        429,
        {
          'code': 'too_many_tries',
          'waitsUntil': DateTime.now().add(const Duration(seconds: 40)).toUtc().toIso8601String(),
        },
      );
      await fromAleppo(tester, world);
      expect(screen(tester), contains('سألت مرات كثيرة. انتظر دقيقة'));
      expect(shows('اتصل بنا لنبحث لك'), findsOneWidget);
      expect(shows('اسحب لتطلب'), findsNothing);
      // Over a day there are only so many too, and then a minute is not enough.
      final later = DateTime.now().add(const Duration(hours: 4)).toUtc().toIso8601String();
      world.refusals['POST quotes/ID/captain-near'] = (429, {'code': 'too_many_tries', 'waitsUntil': later});
      await press(tester, 'اسأل مرة ثانية');
      expect(screen(tester), contains('سألت مرات كثيرة اليوم.'));
      world
        ..refusals.clear()
        ..isCut = true;
      await press(tester, 'اسأل مرة ثانية');
      expect(screen(tester), contains('بلا إنترنت'));
      expect(screen(tester), isNot(contains(nobody)), reason: 'nobody knows that');
    });

    testWidgets('AC-5 the last captain went while the price was read: the order says so', (tester) async {
      final world = roadWorld()..isCaptainNear = true;
      await fromAleppo(tester, world);
      world.refusals['POST rides'] = (409, {'code': 'no_captain_near'});
      await pull(tester);
      await wait(tester, 800);
      expect(screen(tester), contains(nobody));
      expect(screen(tester), contains('السعر للسيارة كلها'));
      expect(screen(tester), contains('900 ل.س'));
      expect(world.ride, isNull);
    });

    testWidgets('AC-5 the other type of car is another question', (tester) async {
      final world = roadWorld()..isCaptainNear = true;
      await fromAleppo(tester, world);
      final before = world.to('POST quotes/ID/captain-near').length;
      world.isCaptainNear = false;
      await press(tester, 'سيارة خاصة');
      await wait(tester, 800);
      expect(world.to('POST quotes/ID/captain-near').length, before + 1);
      expect(screen(tester), contains(nobody));
    });

    testWidgets('AC-5 somebody in Azaz who wants to be picked up in Aleppo says where first', (tester) async {
      final world = roadWorld()..isCaptainNear = true;
      final Customer(:map) = await open(tester, world: world);
      await search(tester);
      await press(tester, 'من حلب إلى أعزاز');
      expect(screen(tester), contains('أين يلتقيك الكابتن؟'));
      expect(map.scene!.view.every((spot) => spot.latitude < 36.28), isTrue);
      await map.moveTo(tester, brother.longitude, brother.latitude);
      await press(tester, 'يلتقيني هنا');
      expect(screen(tester), contains('سوق الخضار'));
      expect(screen(tester), isNot(contains('إلى حلب، السعر للسيارة كلها')), reason: 'not inside Aleppo');
      await press(tester, 'سوق الخضار');
      await pull(tester);
      expect(((world.ride!['from'] as Map)['latitude'] as num).toDouble(), closeTo(brother.latitude, 1e-6));
      expect(world.ride!['price'], 990_00);
    });
  });

  group('doors', () {
    testWidgets('AC-10 whoever chooses the hospital is asked for the door, and the order has its name', (
      tester,
    ) async {
      final Customer(:world) = await open(tester, world: roadWorld());
      await search(tester);
      expect(screen(tester), contains('ثلاثة أبواب'));
      await press(tester, hospitalName);
      expect(screen(tester), contains('أي باب؟'));
      expect(screen(tester), contains('يأخذك الكابتن إلى الباب الذي تختاره.'));
      expect(screen(tester), contains('إن لم تكن متأكدًا، اختر هذا'));
      await press(tester, 'باب الإسعاف');
      final to = askedOf(world)['to'] as Map;
      expect(to['landmarkId'], isNotNull);
      expect(to['doorId'], emergency['id']);
      expect(to['longitude'], closeTo(emergency['longitude'] as double, 1e-6));
      expect(screen(tester), contains('باب الإسعاف، $hospitalName'));
      await pull(tester);
      expect((world.ride!['to'] as Map)['name'], 'باب الإسعاف، $hospitalName');
    });

    testWidgets('AC-10 a door that was hidden meanwhile: the page names the one that the price is for', (
      tester,
    ) async {
      final world = roadWorld();
      await open(tester, world: world);
      // Our record knows only the main entrance now, and the phone has the list of before.
      world.priced = (quote, {required to}) => {
        ...roadPrice(quote, to: to),
        if (to['doorId'] == emergency['id'])
          'to': {...mainDoor, 'name': 'المدخل الرئيسي، $hospitalName'}..remove('id'),
      };
      await search(tester);
      await press(tester, hospitalName);
      await press(tester, 'باب الإسعاف');
      expect(screen(tester), contains('اخترنا بدلًا منه: المدخل الرئيسي، $hospitalName.'));
      expect(screen(tester), isNot(contains('باب الإسعاف')));
      await pull(tester);
      expect((world.ride!['to'] as Map)['name'], 'المدخل الرئيسي، $hospitalName');
    });

    testWidgets('AC-10 doors that came while the phone had no internet arrive with it', (tester) async {
      final world = roadWorld();
      final withDoors = world.landmarks;
      world.landmarks = [
        for (final one in withDoors) {...one}..remove('doors'),
      ];
      await open(tester, world: world);
      await close(tester);
      world
        ..landmarks = withDoors
        ..isCut = true;
      await open(tester, world: world, again: true);
      world.isCut = false;
      await wait(tester, 30_000);
      await search(tester);
      await press(tester, hospitalName);
      expect(screen(tester), contains('أي باب؟'));
    });

    testWidgets('AC-10 closing the question orders nothing and goes nowhere', (tester) async {
      final Customer(:world) = await open(tester, world: roadWorld());
      await search(tester);
      await press(tester, hospitalName);
      // The first page asked what the places of before cost. Nothing more is asked than that.
      final asked = world.to('POST quotes').length;
      await tester.tapAt(const Offset(180, 40));
      await wait(tester, 800);
      expect(shows('أي باب؟'), findsNothing);
      expect(world.to('POST quotes'), hasLength(asked));
      expect(screen(tester), contains('إلى أين؟'));
    });

    testWidgets('AC-10 a place of before asks again, and a place without doors does not', (tester) async {
      final Customer(:world) = await open(tester, world: roadWorld(hasBeen: true));
      expect(screen(tester), contains(hospitalName));
      expect(screen(tester), contains('ثلاثة أبواب'));
      await press(tester, hospitalName);
      await press(tester, 'باب العيادات');
      expect((askedOf(world)['to'] as Map)['doorId'], clinics['id']);
      await tester.tap(find.bySemanticsLabel('رجوع').last);
      await wait(tester, 900);
      await search(tester);
      await press(tester, 'سوق الخضار');
      expect(shows('أي باب؟'), findsNothing);
      expect(shows('اسحب لتطلب'), findsOneWidget);
    });

    testWidgets('AC-10 the same ride again goes to the same door without a question', (tester) async {
      final Customer(:world) = await open(tester, world: roadWorld(hasBeen: true));
      await press(tester, 'رحلاتي');
      await press(tester, 'باب الإسعاف، $hospitalName');
      await press(tester, 'اطلبها مرة ثانية');
      expect((askedOf(world)['to'] as Map)['doorId'], emergency['id']);
      expect(shows('اسحب لتطلب'), findsOneWidget);
    });

    testWidgets('AC-10 the meeting point can be a door too', (tester) async {
      final Customer(:world, :map) = await open(tester, world: roadWorld());
      await search(tester);
      await press(tester, 'غيّر');
      // Near the hospital, where nobody knows which side of it is meant.
      await map.moveTo(tester, 37.0516, 36.5855);
      await press(tester, 'اختر بابًا من $hospitalName');
      expect(screen(tester), contains('يلتقيك الكابتن عند الباب الذي تختاره.'));
      await press(tester, 'باب العيادات');
      await tester.enterText(find.byType(EditableText).last, 'سوق');
      await wait(tester, 700);
      await press(tester, 'سوق الخضار');
      expect((askedOf(world)['from'] as Map)['doorId'], clinics['id']);
      expect(screen(tester), contains('باب العيادات، $hospitalName'));
    });

    testWidgets('AC-10 a pin on the place itself is the same question', (tester) async {
      final Customer(:world, :map) = await open(tester, world: roadWorld());
      await press(tester, 'على الخريطة');
      await map.moveTo(tester, hospital['longitude'] as double, hospital['latitude'] as double);
      await press(tester, 'هنا وجهتي');
      expect(screen(tester), contains('أي باب؟'));
      await press(tester, 'المدخل الرئيسي');
      expect((askedOf(world)['to'] as Map)['doorId'], mainDoor['id']);
    });
  });

  group('another destination', () {
    Future<World> riding(WidgetTester tester, String to) async {
      final Customer(:world) = await open(tester, world: roadWorld());
      await search(tester);
      await press(tester, to);
      if (to == hospitalName) await press(tester, 'المدخل الرئيسي');
      await pull(tester);
      world
        ..accept()
        ..arrive()
        ..start();
      await wait(tester, 4000);
      await press(tester, 'غيّر الوجهة');
      return world;
    }

    testWidgets('AC-8 on the way to Aleppo only Aleppo is offered, and nothing changes before the yes', (
      tester,
    ) async {
      final world = await riding(tester, 'كراجات حلب');
      expect(screen(tester), contains('جامعة حلب'));
      expect(shows('سوق الخضار'), findsNothing);
      await press(tester, 'جامعة حلب');
      expect(screen(tester), contains('موافق على'));
      expect((world.ride!['to'] as Map)['name'], 'كراجات حلب');
      await press(tester, 'موافق على 950 ل.س');
      expect((world.ride!['to'] as Map)['name'], 'جامعة حلب');
      expect(world.ride!['price'], 950_00);
    });

    testWidgets('AC-8 a nearer door costs what was agreed, and the sheet says why', (tester) async {
      final world = await riding(tester, 'جامعة حلب');
      await press(tester, 'كراجات حلب');
      expect(screen(tester), contains('السعر نفسه. على هذا الطريق لا ينقص السعر بتغيير الوجهة.'));
      await press(tester, 'موافق على 950 ل.س');
      expect((world.ride!['to'] as Map)['name'], 'كراجات حلب');
      expect(world.ride!['price'], 950_00);
    });

    testWidgets('AC-8 another kind of ride is refused with words', (tester) async {
      final world = await riding(tester, 'كراجات حلب');
      world.refusals['POST rides/ID/destination'] = (409, {'code': 'other_kind_of_ride'});
      await press(tester, 'جامعة حلب');
      expect(screen(tester), contains('هذه رحلة ثانية. أنهِ هذه أولًا، ثم اطلبها.'));
    });

    testWidgets('AC-10 another destination with doors asks which one', (tester) async {
      final world = await riding(tester, 'سوق الخضار');
      await press(tester, hospitalName);
      await press(tester, 'باب الإسعاف');
      final body = world.bodyOf(world.to('POST rides/ID/destination').single);
      expect((body['to'] as Map)['doorId'], emergency['id']);
      await press(tester, 'موافق على 160 ل.س');
      expect((world.ride!['to'] as Map)['name'], 'باب الإسعاف، $hospitalName');
    });
  });

  group('getting out early', () {
    for (final (button, isDisputed, answer) in [
      ('نعم، طلبت النزول', false, 'شكرًا. سجّلنا جوابك.'),
      ('لا، لم أطلب ذلك', true, 'سجّلنا اعتراضك'),
    ]) {
      testWidgets('AC-7 the customer is asked whether they wanted it: «$button»', (tester) async {
        final world = await gotOut(tester);
        expect(screen(tester), contains('توقفت الرحلة قبل الوجهة'));
        expect(screen(tester), contains('قال الكابتن إنك طلبت النزول هنا. هل هذا صحيح؟'));
        expect(says(tester, '670'), isTrue);
        expect(says(tester, '900'), isTrue);
        expect(screen(tester), contains('السعر المتفق عليه'));
        expect(screen(tester), contains('على الطريق: سعر الطريق المقطوع ونصف سعر الطريق الباقي.'));
        // Whoever goes on without an answer does not press a word that sounds like a yes.
        expect(shows('تمام'), findsNothing);
        expect(shows('تخطّي السؤال'), findsOneWidget);
        expect(screen(tester), isNot(contains('سعر الطريق المقطوع فقط')));
        await press(tester, button);
        await wait(tester, 1000);
        final body = world.bodyOf(world.to('POST rides/ID/answers').single);
        expect(body, {'question': 'stop_reason', 'answer': isDisputed ? 'no' : 'yes'});
        expect((world.ride!['stop'] as Map)['isDisputed'], isDisputed);
        expect(screen(tester), contains(answer));
        expect(shows('نعم، طلبت النزول'), findsNothing);
      });
    }

    testWidgets('AC-7 an answer that did not arrive is asked for again', (tester) async {
      final world = await gotOut(tester);
      world.isCut = true;
      await press(tester, 'نعم، طلبت النزول');
      await wait(tester, 1000);
      expect(shows('نعم، طلبت النزول'), findsOneWidget);
      expect(screen(tester), isNot(contains('شكرًا. سجّلنا جوابك.')));
      world.isCut = false;
      await press(tester, 'نعم، طلبت النزول');
      await wait(tester, 1000);
      expect(screen(tester), contains('شكرًا. سجّلنا جوابك.'));
    });
  });

  // Every state on the smallest phone, in the four looks that `pnpm pictures` draws.
  for (final (setting, textSize) in [
    (Brightness.light, 1.0),
    (Brightness.light, 2.0),
    (Brightness.dark, 1.0),
    (Brightness.dark, 1.3),
  ]) {
    Future<void> back(WidgetTester tester) async {
      await tester.tap(find.bySemanticsLabel('رجوع').last);
      await wait(tester, 900);
    }

    testWidgets('AC-12 to Aleppo and to a door, ${setting.name}, text × $textSize', (tester) async {
      final world = roadWorld(hasBeen: true);
      final Customer(:map) = await open(
        tester,
        world: world,
        setting: setting,
        textSize: textSize,
        still: true,
      );
      await complete(tester, 'home');
      await press(tester, hospitalName);
      await complete(tester, 'doors');
      await press(tester, 'باب الإسعاف');
      await complete(tester, 'price to a door of a place');
      await back(tester);
      await search(tester);
      await complete(tester, 'search');
      await reach(tester, 'كراجات حلب');
      await press(tester, 'كراجات حلب');
      await complete(tester, 'price to the garage');
      await back(tester);
      await reach(tester, 'باب بيت في حلب');
      await press(tester, 'باب بيت في حلب');
      await complete(tester, 'pin in Aleppo');
      await map.moveTo(tester, brother.longitude, brother.latitude);
      await press(tester, 'هنا وجهتي');
      await complete(tester, 'price to a house in Aleppo');
      await pull(tester);
      await wait(tester, 1200);
      await complete(tester, 'searching');
      world
        ..accept()
        ..arrive()
        ..start();
      await wait(tester, 4000);
      await press(tester, 'غيّر الوجهة');
      await complete(tester, 'another destination');
      await press(tester, 'جامعة حلب');
      await complete(tester, 'price of another destination');
    });

    testWidgets('AC-12 getting out early, ${setting.name}, text × $textSize', (tester) async {
      final world = await gotOut(tester, setting: setting, textSize: textSize, still: true);
      await complete(tester, 'asked whether they wanted out');
      world.isCut = true;
      await press(tester, 'نعم، طلبت النزول');
      await wait(tester, 1000);
      await complete(tester, 'the answer did not arrive');
      world.isCut = false;
      await press(tester, 'نعم، طلبت النزول');
      await wait(tester, 1000);
      await complete(tester, 'wanted out');
    });

    testWidgets('AC-12 the rules of the road, ${setting.name}, text × $textSize', (tester) async {
      await open(tester, world: roadWorld(), setting: setting, textSize: textSize, still: true);
      await search(tester);
      await reach(tester, 'جامعة حلب');
      await press(tester, 'جامعة حلب');
      await press(tester, 'متى يزيد السعر؟');
      await complete(tester, 'rules of the road');
    });

    testWidgets('AC-12 back from Aleppo, ${setting.name}, text × $textSize', (tester) async {
      final world = roadWorld();
      final Customer(:map) = await open(
        tester,
        world: world,
        setting: setting,
        textSize: textSize,
        still: true,
      );
      await search(tester);
      await press(tester, 'غيّر');
      await map.moveTo(tester, 37.0516, 36.5855);
      await complete(tester, 'pin near a place with doors');
      await back(tester);
      await reach(tester, 'من حلب إلى أعزاز');
      await press(tester, 'من حلب إلى أعزاز');
      await map.moveTo(tester, brother.longitude, brother.latitude);
      await complete(tester, 'meeting in Aleppo');
      await press(tester, 'يلتقيني هنا');
      await complete(tester, 'search from Aleppo');
      world.slow['POST quotes/ID/captain-near'] = const Duration(seconds: 3);
      await reach(tester, 'سوق الخضار');
      await press(tester, 'سوق الخضار');
      await complete(tester, 'asking');
      await wait(tester, 3200);
      await complete(tester, 'nobody near');
      world.slow.clear();
      world.refusals['POST quotes/ID/captain-near'] = (429, {'code': 'too_many_tries'});
      await press(tester, 'اسأل مرة ثانية');
      await complete(tester, 'asked too often');
      world
        ..refusals.clear()
        ..isCut = true;
      await press(tester, 'اسأل مرة ثانية');
      await complete(tester, 'asking offline');
      world
        ..isCut = false
        ..isCaptainNear = true;
      await wait(tester, 8000);
      if (shows('اسأل مرة ثانية').evaluate().isNotEmpty) await press(tester, 'اسأل مرة ثانية');
      await complete(tester, 'price from a house in Aleppo');
    });
  }
}
