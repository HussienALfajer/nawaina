// S-028: what Khaled reads before he cancels, while the captain waits, and when he owes something.
import 'package:clock/clock.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_test.dart' show complete;
import 'customer_world.dart';
import 'penalties_world.dart';

const _cancel = 'POST rides/ID/cancel';
const _object = 'POST penalties/ID/objection';
const _yes = 'نعم، ألغِ الرحلة';
const _whys = {
  'cancelled': ['الكابتن طلب مني أن ألغي', 'لم يكن يتحرك نحوي', 'تأخر عن موعده'],
  'no_show': ['كنت في المكان ولم أجده', 'وقف في مكان آخر', 'لم يتصل بي'],
};

Future<CustomerPenalties> opened(
  WidgetTester tester, {
  CustomerPenalties? world,
  void Function(CustomerPenalties world)? having,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
  bool again = false,
}) async {
  final its = world ?? CustomerPenalties();
  if (!again) {
    its
      ..clock = (() => clock.now().add(its.later))
      ..thisMorning();
    having?.call(its);
  }
  await open(tester, world: its, setting: setting, textSize: textSize, still: still, again: again);
  return its;
}

Future<void> toPrice(WidgetTester tester) => press(tester, 'مستشفى الحكمة التخصصي');

Future<void> orders(WidgetTester tester, CustomerPenalties world) async {
  await toPrice(tester);
  await pull(tester);
  world.accept();
  await wait(tester, 3300);
}

/// The phone hears it with its next question.
Future<void> passes(WidgetTester tester, CustomerPenalties world, Duration time) async {
  world.passes(time);
  await wait(tester, 3300);
}

void withPhone(CustomerPenalties world) => world.home = {...world.home, 'supportPhone': '+963944000999'};

String two(int number) => '$number'.padLeft(2, '0');
String inSyria(DateTime moment) {
  final there = moment.toUtc().add(const Duration(hours: 3));
  return '${two(there.hour)}:${two(there.minute)}';
}

void main() {
  setUpAll(loadFont);

  group('cancelling', () {
    testWidgets('AC-1 the cost stands on the page before anybody presses, and changes by itself', (
      tester,
    ) async {
      final world = await opened(tester);
      await orders(tester, world);
      expect(screen(tester), contains('الإلغاء مجاني حتى '), reason: screen(tester));
      world.isCut = true;
      // Without another word of the server: no page says «free» when it is not.
      await wait(tester, 121_000);
      expect(screen(tester), contains('إن ألغيت الآن تدفع 50 ل.س'));
      expect(screen(tester), isNot(contains('مجاني')));
    });

    testWidgets('AC-1 within two minutes it is free, and the end says why', (tester) async {
      final world = await opened(tester);
      await orders(tester, world);
      await press(tester, 'ألغِ الرحلة');
      expect(screen(tester), contains('تلغي الرحلة؟'));
      expect(screen(tester), contains('الإلغاء مجاني حتى '));
      await press(tester, _yes);
      expect(world.lastBody(_cancel), {'shownPenalty': 0});
      expect(screen(tester), contains('أُلغيت الرحلة'), reason: screen(tester));
      expect(screen(tester), contains('ألغيتها في وقتها، فلا تدفع شيئًا.'));
      expect(screen(tester), contains('قبل أحمد رحلتك'));
      expect(screen(tester), isNot(contains('أعترض')));
      await press(tester, 'تمام');
      expect(screen(tester), contains('إلى أين يا خالد؟'));
      expect(screen(tester), isNot(contains('تعويض')));
    });

    testWidgets('AC-1 after them it costs 50, which the sheet, the end and the first page say', (
      tester,
    ) async {
      final world = await opened(tester);
      await orders(tester, world);
      await passes(tester, world, const Duration(minutes: 3));
      await press(tester, 'ألغِ الرحلة');
      expect(screen(tester), contains('تدفع 50 ل.س إن ألغيت'));
      expect(screen(tester), contains('مضت دقيقتان وأحمد في الطريق إليك.'));
      expect(screen(tester), contains('يأخذها هو كاملة، وتدفعها نقدًا مع رحلتك القادمة.'));
      await press(tester, _yes);
      expect(world.lastBody(_cancel), {'shownPenalty': 50_00});
      expect(screen(tester), contains('هذا ما حدث، دقيقة بدقيقة.'), reason: screen(tester));
      expect(screen(tester), contains('ألغيتها بعد 3 دقائق'));
      expect(screen(tester), contains('تعويض لـأحمد'));
      expect(screen(tester), contains('نقدًا، مع رحلتك القادمة'));
      expect(screen(tester), contains('لا تأخذ نوينا منه شيئًا'));
      await press(tester, 'تمام');
      expect(screen(tester), contains('عليك تعويض 50 ل.س'), reason: screen(tester));
    });

    testWidgets('AC-1 a captain who is too late cancels his own penalty', (tester) async {
      final world = await opened(tester);
      await orders(tester, world);
      await passes(tester, world, const Duration(minutes: 9, seconds: 5));
      expect(screen(tester), contains('تأخر أحمد عن موعده'));
      expect(screen(tester), contains('كان موعده ${inSyria(world.promised)}'));
      expect(screen(tester), contains('الإلغاء مجاني لأنه تأخر'));
      await press(tester, 'ألغِ الرحلة');
      expect(screen(tester), contains('تأخر أحمد عن موعده، فلا تدفع شيئًا.'));
      await press(tester, _yes);
      expect(world.lastBody(_cancel), {'shownPenalty': 0});
      expect(screen(tester), contains('موعده، ولم يصل'));
    });

    testWidgets('AC-1 a captain who came too late gets nothing, also while he waits', (tester) async {
      final world = await opened(tester);
      await orders(tester, world);
      await passes(tester, world, const Duration(minutes: 10));
      world.arrive();
      await passes(tester, world, const Duration(minutes: 6));
      expect(screen(tester), contains('الإلغاء مجاني لأنه تأخر'), reason: screen(tester));
      expect(screen(tester), contains('يستطيع أحمد أن يذهب، ولا تدفع له شيئًا.'));
      expect(screen(tester), isNot(contains('تدفع له 50')));
      await press(tester, 'ألغِ الرحلة');
      expect(screen(tester), contains('تأخر أحمد عن موعده، فلا تدفع شيئًا.'));
      await press(tester, _yes);
      expect(world.lastBody(_cancel), {'shownPenalty': 0});
      expect(world.penalties, isEmpty);
    });

    testWidgets('AC-1 from the press on the sheet says the same until it is gone', (tester) async {
      final world = await opened(tester);
      await orders(tester, world);
      await passes(tester, world, const Duration(minutes: 3));
      await press(tester, 'ألغِ الرحلة');
      await tester.tap(shows(_yes).last);
      for (var at = 0; at < 30; at += 1) {
        await tester.pump(const Duration(milliseconds: 20));
        expect(screen(tester), isNot(contains('الإلغاء مجاني')), reason: 'after ${at * 20} ms');
        expect(screen(tester), isNot(contains('تدفع 0')));
      }
      await wait(tester, 1000);
      expect(world.ride!['state'], 'cancelled');
    });

    testWidgets('AC-1 a car that came no nearer costs nothing either', (tester) async {
      final world = await opened(tester, having: (world) => world.isNearer = false);
      await orders(tester, world);
      await passes(tester, world, const Duration(minutes: 3));
      await press(tester, 'ألغِ الرحلة');
      expect(screen(tester), contains('لأن السيارة لم تقترب منك'));
      await press(tester, _yes);
      expect(screen(tester), contains('لم تقترب السيارة منك، فلا تدفع شيئًا.'));
    });

    testWidgets('AC-2 a press that arrives after the free minutes ends nothing, and the next one knows', (
      tester,
    ) async {
      final world = await opened(tester);
      await orders(tester, world);
      await press(tester, 'ألغِ الرحلة');
      // The press is on its way while the last second passes.
      world.passes(const Duration(minutes: 3));
      await press(tester, _yes);
      expect(world.ride!['state'], 'accepted');
      expect(
        screen(tester),
        contains('مرّ الوقت المجاني، وصار الإلغاء يكلّفك 50 ل.س.'),
        reason: screen(tester),
      );
      expect(screen(tester), contains('تدفع 50 ل.س إن ألغيت'));
      await press(tester, _yes);
      expect(world.ride!['state'], 'cancelled');
      expect(world.requested(_cancel).map((one) => one.body), hasLength(2));
      expect(world.lastBody(_cancel), {'shownPenalty': 50_00});
      expect(world.penalties, hasLength(1));
      // Another amount is another intention.
      expect(world.keysFor(_cancel), hasLength(2));
    });

    for (final hasPhone in [true, false]) {
      testWidgets('AC-15 without internet nothing cancels, now or later (a number: $hasPhone)', (
        tester,
      ) async {
        final world = await opened(tester, having: hasPhone ? withPhone : null);
        await orders(tester, world);
        await passes(tester, world, const Duration(minutes: 3));
        world.isCut = true;
        await wait(tester, 8000);
        await press(tester, 'ألغِ الرحلة');
        expect(screen(tester), contains('لا يصل الإلغاء الآن'));
        expect(screen(tester), contains('أحمد ما زال في الطريق'));
        expect(shows(_yes), findsNothing);
        expect(screen(tester), contains('تدفع 50 ل.س كالعادة.'));
        if (hasPhone) {
          expect(screen(tester), contains('نحسب وقت اتصالك.'));
          expect(shows('اتصل بنا'), findsOneWidget);
        } else {
          expect(screen(tester), contains('ألغِها من هنا حين يعود الإنترنت.'));
          expect(shows('اتصل بنا'), findsNothing);
        }
        await press(tester, 'أكمل الرحلة');
        world.isCut = false;
        await wait(tester, 10_000);
        expect(world.requested(_cancel), isEmpty);
        expect(world.ride!['state'], 'accepted');
      });
    }

    testWidgets('AC-14 whoever had us cancel reads that we did', (tester) async {
      final world = await opened(tester);
      await orders(tester, world);
      world.ends(state: 'cancelled', by: 'customer', why: 'just_accepted', byTeam: true);
      await wait(tester, 3300);
      expect(screen(tester), contains('ألغاها فريقنا كما طلبت، ولا تدفع شيئًا.'), reason: screen(tester));
      expect(screen(tester), contains('ألغاها فريق نوينا لك'));
    });
  });

  group('waiting', () {
    Future<CustomerPenalties> arrived(WidgetTester tester, {bool isSure = true}) async {
      final world = await opened(tester, having: (world) => world.isSure = isSure);
      await orders(tester, world);
      world.arrive();
      await wait(tester, 3300);
      return world;
    }

    testWidgets('AC-4 five minutes are free, then it grows by 10 and stays at 70', (tester) async {
      final world = await arrived(tester);
      expect(screen(tester), contains('بقي انتظار مجاني'), reason: screen(tester));
      expect(screen(tester), contains('5 دقائق'));
      expect(screen(tester), contains('ثم 10 ل.س كل دقيقتين.'));
      expect(screen(tester), contains('السعر الآن'));
      await passes(tester, world, const Duration(minutes: 5));
      expect(screen(tester), contains('انتهى الانتظار المجاني'));
      expect(screen(tester), contains('يزيد 10 ل.س كل دقيقتين، حتى 70 ل.س.'));
      expect(screen(tester), contains('يستطيع أحمد أن يذهب، وتدفع له 50 ل.س.'));
      await passes(tester, world, const Duration(minutes: 2));
      expect(screen(tester), contains('زاد بسبب الانتظار'));
      expect(screen(tester), contains('170 ل.س، نقدًا'));
      await passes(tester, world, const Duration(minutes: 20));
      expect(screen(tester), contains('وصل الانتظار إلى أعلاه'));
      expect(screen(tester), contains('230 ل.س، نقدًا'));
      world.start();
      await wait(tester, 3300);
      expect(screen(tester), contains('+70 ل.س'));
      expect(screen(tester), contains('230 ل.س'));
    });

    for (final size in [1.0, 1.3, 2.0]) {
      testWidgets('AC-18 beside the meter the start code is seen without scrolling, text × $size', (
        tester,
      ) async {
        final world = await opened(tester, textSize: size);
        await orders(tester, world);
        world.arrive();
        await passes(tester, world, const Duration(minutes: 9));
        expect(shows('4827').hitTestable(), findsOneWidget);
        expect(tester.getRect(shows('4827')).bottom, lessThan(640));
      });
    }

    testWidgets('AC-5 without internet the phone counts on, and both say the same when it is back', (
      tester,
    ) async {
      final world = await arrived(tester);
      await passes(tester, world, const Duration(minutes: 4));
      world.isCut = true;
      await wait(tester, 185_000);
      expect(screen(tester), contains('170 ل.س، نقدًا'), reason: screen(tester));
      expect(screen(tester), contains('الكابتن ما زال ينتظرك، والوقت يُحسب.'));
      world.isCut = false;
      await wait(tester, 4000);
      expect((world.dressedRide['cash'] as Json)['due'], 170_00);
      expect(screen(tester), contains('170 ل.س، نقدًا'));
    });

    testWidgets('AC-4 an arrival that we could not be sure of starts no meter', (tester) async {
      final world = await arrived(tester, isSure: false);
      await passes(tester, world, const Duration(minutes: 9));
      expect(screen(tester), contains('وصل الكابتن'));
      expect(screen(tester), isNot(contains('الانتظار')));
      expect(screen(tester), contains('160 ل.س، نقدًا'));
    });

    testWidgets('AC-7 a customer who was not there reads it minute by minute', (tester) async {
      final world = await arrived(tester);
      await passes(tester, world, const Duration(minutes: 6));
      world.ends(state: 'no_show', by: 'captain', isPaid: true);
      await wait(tester, 3300);
      expect(screen(tester), contains('ذهب أحمد ولم يجدك'), reason: screen(tester));
      expect(screen(tester), contains('انتظرك 6 دقائق ثم ذهب'));
      expect(screen(tester), contains('تعويض لـأحمد'));
      expect(shows('هذا غير صحيح، أعترض'), findsOneWidget);
    });

    testWidgets('AC-7 and nothing when the captain could not prove it', (tester) async {
      final world = await arrived(tester, isSure: false);
      world.ends(state: 'no_show', by: 'captain', why: 'place');
      await wait(tester, 3300);
      expect(screen(tester), contains('ذهب أحمد ولم يجدك'), reason: screen(tester));
      expect(screen(tester), contains('لا تدفع شيئًا.'));
      expect(shows('هذا غير صحيح، أعترض'), findsNothing);
    });
  });

  group('the next ride', () {
    testWidgets('AC-8 the first page, the price, the cash and the receipt say 210 in its parts', (
      tester,
    ) async {
      final world = await opened(tester, having: (world) => world.owe());
      expect(screen(tester), contains('عليك تعويض 50 ل.س'));
      await toPrice(tester);
      expect(screen(tester), contains('160 للرحلة، و50 تعويض لكابتن سابق'), reason: screen(tester));
      final handle = tester.ensureSemantics();
      await wait(tester, 1000);
      expect(says(tester, '210'), isTrue);
      handle.dispose();
      await pull(tester);
      world.accept();
      await wait(tester, 3300);
      for (final part in ['160 ل.س', '+50 ل.س', '210 ل.س', 'تعويض لكابتن سابق']) {
        expect(screen(tester), contains(part));
      }
      world.start();
      await wait(tester, 3300);
      world.finish();
      await wait(tester, 4000);
      for (final part in ['160 ل.س', '+50 ل.س', '210 ل.س', 'تعويض لكابتن سابق']) {
        expect(screen(tester), contains(part), reason: screen(tester));
      }
      expect(screen(tester), contains('يصل تعويض 50 ل.س إلى صاحبه. لم يبق عليك شيء.'));
      expect(screen(tester), isNot(contains('سجّل الكابتن مبلغًا')));
    });

    testWidgets('AC-8 two of them are told as two, and one that we look at stays open at the end', (
      tester,
    ) async {
      final world = await opened(
        tester,
        having: (world) => world
          ..owe(ride: 'N-1010')
          ..owe(ride: 'N-1011'),
      );
      await toPrice(tester);
      expect(screen(tester), contains('160 للرحلة، و100 عن تعويضين لكباتن'));
      await pull(tester);
      world.accept();
      await wait(tester, 3300);
      world.owe(ride: 'N-1012', state: 'objected');
      world.start();
      await wait(tester, 3300);
      world.finish();
      await wait(tester, 4000);
      expect(screen(tester), contains('تصل تعويضات 100 ل.س إلى أصحابها.'), reason: screen(tester));
      expect(screen(tester), isNot(contains('لم يبق عليك شيء.')));
    });

    testWidgets('AC-10 a discount comes off the price alone', (tester) async {
      await opened(
        tester,
        having: (world) => world
          ..discount = 250_00
          ..owe(),
      );
      await toPrice(tester);
      expect(screen(tester), contains('160 للرحلة، و50 تعويض لكابتن سابق، ناقص خصمك 160'));
    });

    testWidgets('AC-3 giving up an order that somebody accepted long ago shows the ride with its cost', (
      tester,
    ) async {
      final world = await opened(tester);
      await toPrice(tester);
      world.losesAnswerTo = 'POST rides';
      await pull(tester);
      world.isCut = true;
      await wait(tester, 130_000);
      // Meanwhile a captain is on the way, and nobody here knows it.
      world.accept();
      await passes(tester, world, const Duration(minutes: 3));
      await press(tester, 'ألغِ الطلب');
      await wait(tester, 2000);
      world.isCut = false;
      await wait(tester, 8000);
      expect(world.to('POST rides/give-up'), isNotEmpty);
      expect(world.ride!['state'], 'accepted');
      expect(screen(tester), contains('إن ألغيت الآن تدفع 50 ل.س'), reason: screen(tester));
    });

    testWidgets('AC-13 three unpaid ones lead to a talk, and not to an order', (tester) async {
      final world = await opened(
        tester,
        having: (world) {
          withPhone(world);
          for (final days in [20, 10, 1]) {
            world.owe(
              ago: Duration(days: days),
              ride: 'N-10${10 + days}',
            );
          }
        },
      );
      expect(screen(tester), contains('تكلّم معنا قبل أن تطلب'));
      expect(screen(tester), contains('3 تعويضات لم تُدفع'));
      // The price is still answered.
      await toPrice(tester);
      expect(screen(tester), contains('و150 عن 3 تعويضات لكباتن'), reason: screen(tester));
      await pull(tester);
      await wait(tester, 1500);
      expect(world.ride, isNull);
      expect(screen(tester), contains('تكلّم معنا أولًا'), reason: screen(tester));
      expect(screen(tester), contains('3 كباتن ذهبوا إليك ولم يصلهم تعويضهم.'));
      expect(shows('اتصل بنا'), findsOneWidget);
      expect(shows('اكتب لنا'), findsOneWidget);
      // One of them is wrong: it is opened from here.
      await press(tester, 'إلغاء متأخر');
      expect(screen(tester), contains('ماذا حدث؟'));
    });

    testWidgets('AC-13 whoever was allowed once orders, and pays all of them', (tester) async {
      final world = await opened(
        tester,
        having: (world) {
          world.isAllowed = true;
          for (var number = 0; number < 3; number += 1) {
            world.owe(ride: 'N-10${10 + number}');
          }
        },
      );
      expect(screen(tester), contains('عليك تعويضات 150 ل.س'));
      await orders(tester, world);
      expect(screen(tester), contains('310 ل.س'));
      expect(screen(tester), contains('3 تعويضات لكباتن'));
    });

    testWidgets('«متى يزيد السعر؟» says every way, before the order', (tester) async {
      await opened(tester);
      await toPrice(tester);
      await press(tester, 'متى يزيد السعر؟');
      for (final part in [
        '5 دقائق مجانًا، ثم 10 ل.س كل دقيقتين. لا يزيد الانتظار عن 70 ل.س.',
        'الإلغاء مجاني خلال دقيقتين بعد القبول. بعدها تدفع 50 ل.س للكابتن، إلا إن تأخر عن موعده أو لم يقترب منك.',
        'بعد 5 دقائق يستطيع أن يذهب، وتدفع له 50 ل.س.',
        'ترى السعر الجديد قبل أن توافق.',
        'الزحام والطريق لا يغيّران السعر أبدًا.',
      ]) {
        expect(screen(tester), contains(part), reason: screen(tester));
      }
    });
  });

  group('an objection', () {
    for (final why in ['cancelled', 'no_show']) {
      testWidgets('AC-12 a reason is enough, and nothing is owed until we answer ($why)', (tester) async {
        final world = await opened(tester, having: (world) => world.owe(why: why));
        await press(tester, 'عليك تعويض 50 ل.س');
        expect(screen(tester), contains('تعويضات عليك'));
        expect(screen(tester), contains('تدفعها نقدًا مع رحلتك القادمة'));
        await press(tester, 'هذا غير صحيح');
        expect(shows('اختر السبب أو اكتبه'), findsOneWidget);
        for (final reason in _whys[why]!) {
          expect(shows(reason), findsOneWidget, reason: screen(tester));
        }
        await press(tester, _whys[why]!.first);
        await tester.enterText(find.byType(EditableText), 'وصل إلى الباب الآخر');
        await wait(tester, 300);
        await press(tester, 'أرسل الاعتراض');
        expect(world.lastBody(_object), {'words': '${_whys[why]!.first}، وصل إلى الباب الآخر'});
        expect(screen(tester), contains('نراجع اعتراضك'), reason: screen(tester));
        expect(screen(tester), contains('لا تدفع شيئًا حتى نجيب.'));
        expect(screen(tester), contains('كتبت: «${_whys[why]!.first}، وصل إلى الباب الآخر»'));
        expect(screen(tester), contains('نجيبك قبل هذا الموعد'));
        await press(tester, 'تمام');
        expect(screen(tester), contains('لا تدفع 50 ل.س حتى نجيب'));
        expect(screen(tester), isNot(contains('عليك تعويض')));
      });
    }

    testWidgets('AC-12 from the end of the ride, straight away', (tester) async {
      final world = await opened(tester);
      await orders(tester, world);
      await passes(tester, world, const Duration(minutes: 3));
      await press(tester, 'ألغِ الرحلة');
      await press(tester, _yes);
      await press(tester, 'هذا غير صحيح، أعترض');
      await press(tester, 'الكابتن طلب مني أن ألغي');
      await press(tester, 'أرسل الاعتراض');
      expect(world.requested(_object), hasLength(1));
      expect(screen(tester), contains('نراجع اعتراضك'));
    });

    testWidgets('AC-12 whoever was right reads the reason as it was written, and owes nothing', (
      tester,
    ) async {
      final world = await opened(tester, having: (world) => world.objectTo(world.owe(), 'لم يكن يتحرك نحوي'));
      world.decideOn(world.penalties.single, 'وقفت السيارة أربع دقائق.', isWaived: true);
      await wait(tester, 61_000);
      await press(tester, 'قبلنا اعتراضك');
      expect(screen(tester), contains('معك حق'));
      expect(screen(tester), contains('وقفت السيارة أربع دقائق. لا تدفع شيئًا.'), reason: screen(tester));
      await press(tester, 'تمام');
      await wait(tester, 2000);
      expect(screen(tester), isNot(contains('قبلنا اعتراضك')));
      expect(world.requested('POST penalties/ID/read'), isNotEmpty);
    });

    testWidgets('AC-12 and whoever was not, too, with a way to talk to us', (tester) async {
      final world = await opened(tester, having: (world) => world.objectTo(world.owe(), 'لم يكن يتحرك نحوي'));
      world.decideOn(world.penalties.single, 'كانت السيارة تقترب كل دقيقة.', isWaived: false);
      await wait(tester, 61_000);
      expect(screen(tester), contains('عليك تعويض 50 ل.س'), reason: screen(tester));
      await press(tester, 'يبقى التعويض');
      expect(screen(tester), contains('كانت السيارة تقترب كل دقيقة. تدفعه مع رحلتك القادمة.'));
      expect(shows('لا أوافق على الجواب'), findsOneWidget);
      expect(shows('أرسل الاعتراض'), findsNothing);
    });

    testWidgets('AC-12 while a ride collects it, its page says so and sends nothing', (tester) async {
      await opened(tester, having: (world) => world.turn(world.owe(), {'isCollecting': true}));
      await press(tester, 'عليك تعويض 50 ل.س');
      expect(screen(tester), contains('تدفعه مع رحلتك الجارية. تستطيع أن تعترض بعدها.'));
      expect(shows('هذا غير صحيح'), findsNothing);
    });

    testWidgets('AC-12 one that was paid meanwhile is refused in words', (tester) async {
      final world = await opened(tester, having: (world) => world.owe());
      await press(tester, 'عليك تعويض 50 ل.س');
      await press(tester, 'هذا غير صحيح');
      await press(tester, 'تأخر عن موعده');
      world.refusesPenalty[_object] = (409, {'code': 'penalty_closed', 'reason': 'paid'});
      await press(tester, 'أرسل الاعتراض');
      expect(
        screen(tester),
        contains('دفعت هذا التعويض، فلا يمكن الاعتراض عليه الآن.'),
        reason: screen(tester),
      );
    });

    testWidgets('what was written stays without internet, and goes once', (tester) async {
      final world = await opened(tester, having: (world) => world.owe());
      await press(tester, 'عليك تعويض 50 ل.س');
      await press(tester, 'هذا غير صحيح');
      await press(tester, 'تأخر عن موعده');
      world.isCut = true;
      await press(tester, 'أرسل الاعتراض');
      await close(tester);
      await opened(tester, world: world, again: true);
      // Also on a phone that has not heard from us since.
      await press(tester, 'عليك تعويض 50 ل.س');
      await press(tester, 'هذا غير صحيح');
      world.isCut = false;
      await wait(tester, 4000);
      await press(tester, 'أرسل الاعتراض');
      expect(world.lastBody(_object), {'words': 'تأخر عن موعده'});
      expect(world.penalties.single['state'], 'objected');
    });

    testWidgets('what was seen is told once, also when our server refuses it', (tester) async {
      final world = await opened(
        tester,
        having: (world) => world.turn(world.owe(), {'state': 'waived', 'isNews': true, 'reason': 'أول مرة.'}),
      );
      world.refusesPenalty['POST penalties/ID/read'] = (404, {'code': 'not_found'});
      await press(tester, 'ألغينا تعويضًا كان عليك');
      await wait(tester, 5000);
      expect(screen(tester), contains('أول مرة.'));
      expect(world.requested('POST penalties/ID/read'), hasLength(1));
    });

    testWidgets('AC-14 what our team waived without an objection is said too', (tester) async {
      final world = await opened(tester, having: (world) => world.owe());
      world.waive(world.penalties.single, 'اتفقنا معك على الهاتف.');
      await close(tester);
      await opened(tester, world: world, again: true);
      await press(tester, 'ألغينا تعويضًا كان عليك');
      expect(screen(tester), contains('اتفقنا معك على الهاتف. لا تدفع شيئًا.'), reason: screen(tester));
    });
  });

  group('every state', () {
    final states =
        <
          String,
          Future<void> Function(
            WidgetTester tester,
            Future<CustomerPenalties> Function([void Function(CustomerPenalties)?]) open,
          )
        >{
          'home and the price with a penalty': (tester, open) async {
            final world = await open((world) => world.owe());
            await complete(tester, 'owed-home');
            await toPrice(tester);
            await complete(tester, 'owed-price');
            await press(tester, 'متى يزيد السعر؟');
            await complete(tester, 'price-rules');
            await press(tester, 'فهمت');
            await pull(tester);
            world.accept();
            await wait(tester, 3300);
            await complete(tester, 'owed-coming');
            world.start();
            await wait(tester, 3300);
            world.finish();
            await wait(tester, 4000);
            await complete(tester, 'owed-receipt');
          },
          'cancelling': (tester, open) async {
            final world = await open(withPhone);
            await orders(tester, world);
            await complete(tester, 'cancel-free');
            await press(tester, 'ألغِ الرحلة');
            await complete(tester, 'cancel-free-sheet');
            world.passes(const Duration(minutes: 3));
            await press(tester, _yes);
            await complete(tester, 'cancel-dearer-sheet');
            await press(tester, 'أكمل الرحلة');
            await complete(tester, 'cancel-costs');
            world.isCut = true;
            await wait(tester, 4000);
            await press(tester, 'ألغِ الرحلة');
            await complete(tester, 'cancel-offline-sheet');
            await press(tester, 'أكمل الرحلة');
            world.isCut = false;
            await wait(tester, 4000);
            await press(tester, 'ألغِ الرحلة');
            await press(tester, _yes);
            await complete(tester, 'cancelled-late');
          },
          'a captain who is late': (tester, open) async {
            final world = await open();
            await orders(tester, world);
            await passes(tester, world, const Duration(minutes: 10));
            await complete(tester, 'late');
            await press(tester, 'ألغِ الرحلة');
            await press(tester, _yes);
            await complete(tester, 'late-cancelled');
          },
          'waiting': (tester, open) async {
            final world = await open();
            await orders(tester, world);
            world.arrive();
            await wait(tester, 3300);
            await complete(tester, 'waiting-free');
            await passes(tester, world, const Duration(minutes: 9));
            await complete(tester, 'waiting-costs');
            world.isCut = true;
            await wait(tester, 4000);
            await complete(tester, 'waiting-offline');
            world.isCut = false;
            world.ends(state: 'no_show', by: 'captain', isPaid: true);
            await wait(tester, 7000);
            await complete(tester, 'not-found');
          },
          'objecting': (tester, open) async {
            final world = await open((world) => world.owe());
            await press(tester, 'عليك تعويض 50 ل.س');
            await complete(tester, 'owed-all');
            await press(tester, 'هذا غير صحيح');
            await press(tester, 'تأخر عن موعده');
            await complete(tester, 'objects');
            await press(tester, 'أرسل الاعتراض');
            await complete(tester, 'objected');
            await press(tester, 'تمام');
            await complete(tester, 'objected-home');
            world.decideOn(world.penalties.single, 'وقفت السيارة أربع دقائق.', isWaived: true);
            await wait(tester, 61_000);
            await complete(tester, 'taken-home');
            await press(tester, 'قبلنا اعتراضك');
            await complete(tester, 'taken');
          },
          'talking first': (tester, open) async {
            await open((world) {
              withPhone(world);
              world
                ..owe(ago: const Duration(days: 12), ride: 'N-1002')
                ..owe(ago: const Duration(days: 9), ride: 'N-1019', why: 'no_show')
                ..objectTo(world.owe(), 'تأخر عن موعده');
            });
            await complete(tester, 'talk-home');
            await press(tester, 'تكلّم معنا قبل أن تطلب');
            await complete(tester, 'talk-first');
          },
          'nothing owed any more': (tester, open) async {
            final world = await open((world) => world.owe());
            await press(tester, 'عليك تعويض 50 ل.س');
            world.penalties = [];
            await wait(tester, 1000);
            await press(tester, 'هذا غير صحيح');
            await complete(tester, 'objects-empty');
          },
        };
    for (final MapEntry(key: name, value: walk) in states.entries) {
      for (final (look, setting, size) in [
        ('light, text × 1.0', Brightness.light, 1.0),
        ('dark, text × 1.0', Brightness.dark, 1.0),
        ('light, text × 2.0', Brightness.light, 2.0),
        ('dark, text × 2.0', Brightness.dark, 2.0),
      ]) {
        testWidgets('AC-18 $name, $look', (tester) async {
          await walk(
            tester,
            ([having]) => opened(tester, having: having, setting: setting, textSize: size, still: true),
          );
        });
      }
    }
  });
}
