// S-026: the customer complains, is asked, forgets something, and rides with a discount.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'cases_world.dart';
import 'commission_world.dart' show valueOf;
import 'customer_test.dart' show complete;
import 'customer_world.dart';

const _problem = 'عندي مشكلة في هذه الرحلة';
const _paidMore = 'دفعت أكثر من السعر';
const _send = 'أرسل الشكوى';
const _complain = 'POST rides/ID/complaint';
const _lost = 'POST rides/ID/lost-item';

Future<CustomerCases> opened(
  WidgetTester tester, {
  CustomerCases? world,
  bool again = false,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) async {
  final its = world ?? CustomerCases();
  await open(tester, world: its, again: again, setting: setting, textSize: textSize, still: still);
  return its;
}

/// To the ride of this morning, among those of before.
Future<void> toRide(WidgetTester tester) async {
  await press(tester, 'رحلاتي');
  await press(tester, 'مستشفى الحكمة التخصصي');
}

Future<void> toComplaint(WidgetTester tester, [String kind = _paidMore]) async {
  await toRide(tester);
  await press(tester, _problem);
  await press(tester, kind);
}

Future<void> type(WidgetTester tester, String text, {int field = 0}) async {
  await tester.ensureVisible(find.byType(EditableText).at(field));
  await tester.enterText(find.byType(EditableText).at(field), text);
  await wait(tester, 300);
}

Future<void> back(WidgetTester tester) async {
  // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
  await tester.binding.handlePopRoute();
  await wait(tester, 900);
}

/// What stands in the fields.
List<String> typed(WidgetTester tester) => [
  for (final one in tester.widgetList<EditableText>(find.byType(EditableText))) one.controller.text,
];

/// Whether nothing stands on the first page that asks to be read.
Matcher get isQuiet => allOf(isNot(contains('نسألك عن رحلة')), isNot(contains('اقرأ السبب')));

/// The customer had 160 to pay, and says to have paid 200.
Json paid200(CustomerCases world) => world.write(
  isMine: true,
  kind: 'paid_more',
  ride: world.rideOf(),
  paid: 200_00,
  words: 'قال إن الطريق أطول',
);

Json ofCaptain(CustomerCases world) =>
    world.write(isMine: false, kind: 'customer_behaviour', ride: world.rideOf());

void main() {
  setUpAll(loadFont);

  group('a complaint', () {
    testWidgets('AC-1 whoever paid more says how much, and reads where it stands', (tester) async {
      final world = CustomerCases()..thisMorning();
      await opened(tester, world: world);
      await toComplaint(tester);
      expect(shows('اكتب كم دفعت'), findsOneWidget, reason: screen(tester));
      await type(tester, '200');
      expect(screen(tester), contains('دفعت زيادة'));
      expect(screen(tester), contains('40 ل.س'));
      await type(tester, 'قال إن الطريق أطول', field: 1);
      await press(tester, _send);
      expect(world.bodyOfSent(_complain), {
        ...{'kind': 'paid_more', 'paid': 200_00, 'words': 'قال إن الطريق أطول'},
      });
      expect(screen(tester), contains('شكوى S-207'));
      expect(screen(tester), contains('نراجع شكواك'));
      expect(screen(tester), contains('دفعت 200 ل.س'));

      // Back is the ride, not what was sent; and there is one complaint for one ride.
      await back(tester);
      expect(screen(tester), contains('شكواك S-207'), reason: screen(tester));
      expect(shows(_problem), findsNothing);
      await press(tester, 'شكواك S-207');
      expect(screen(tester), contains('نراجع شكواك'));
    });

    testWidgets('AC-6 an amount that is not above what was due is not sent', (tester) async {
      final world = CustomerCases()..thisMorning();
      await opened(tester, world: world);
      await toComplaint(tester);
      for (final (typed, says) in [('160', 'كان عليك 160 ل.س نقدًا'), ('165', 'اكتب مبلغًا ينتهي بصفر')]) {
        await type(tester, typed);
        expect(screen(tester), contains(says));
        expect(shows(_send), findsNothing, reason: 'the button says what is missing');
        expect(shows('اكتب كم دفعت'), findsNothing, reason: 'it stands there');
      }
      // The reason stands between the field and the numbers, where the keyboard hides nothing.
      await type(tester, '160');
      expect(
        tester.getTopLeft(find.textContaining('كان عليك', findRichText: true).first).dy,
        lessThan(tester.getTopLeft(shows('السعر المقفل')).dy),
      );
      expect(world.sent(_complain), isEmpty);
    });

    testWidgets('AC-6 with a discount it is counted from the cash that was due', (tester) async {
      final world = CustomerCases()..thisMorning(used: 50_00);
      await opened(tester, world: world);
      await toComplaint(tester);
      await type(tester, '160');
      expect(screen(tester), contains('كان عليك نقدًا'));
      expect(screen(tester), contains('110 ل.س'));
      expect(screen(tester), contains('50 ل.س'));
      await press(tester, _send);
      expect(world.bodyOfSent(_complain), containsPair('paid', 160_00));
    });

    testWidgets('AC-6 after seven days, and beside a server that knows nothing of it, nobody is led there', (
      tester,
    ) async {
      final world = CustomerCases()..thisMorning();
      world.rides = [
        {...world.rides.single, 'helpUntil': world.at(const Duration(hours: -1))},
      ];
      await opened(tester, world: world);
      await toRide(tester);
      expect(shows(_problem), findsNothing);
      expect(shows('نسيت شيئًا في السيارة'), findsNothing);
      await close(tester);
      final old = CustomerCases()
        ..isOld = true
        ..thisMorning();
      await opened(tester, world: old);
      await toRide(tester);
      expect(shows(_problem), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('AC-6 what the server refuses is said, and what was typed stays', (tester) async {
      final world = CustomerCases()..thisMorning();
      world.refusesCase[_complain] = (409, {'code': 'complaint_closed', 'reason': 'late'});
      await opened(tester, world: world);
      await toComplaint(tester, 'الطريق أو القيادة');
      expect(shows('اكتب ماذا حدث'), findsWidgets);
      await type(tester, 'كان مسرعًا جدًا');
      await press(tester, _send);
      expect(screen(tester), contains('اكتب لفريق نوينا'));
      expect(typed(tester), contains('كان مسرعًا جدًا'));
    });

    testWidgets('AC-12 without internet it stays on the phone, also when the app closes, and goes once', (
      tester,
    ) async {
      final world = CustomerCases()..thisMorning();
      await opened(tester, world: world);
      await toComplaint(tester);
      await type(tester, '200');
      await type(tester, 'قال إن الطريق أطول', field: 1);
      world.isCut = true;
      await press(tester, _send);
      await wait(tester, 9000);
      expect(typed(tester), contains('قال إن الطريق أطول'));
      await close(tester);
      await opened(tester, world: world, again: true);
      await wait(tester, 8000);
      await toComplaint(tester);
      expect(typed(tester), contains('200'));
      expect(typed(tester), contains('قال إن الطريق أطول'));
      expect(world.sent(_complain), isEmpty);

      world
        ..isCut = false
        ..losesAnswerOf = _complain;
      await wait(tester, 9000);
      await press(tester, _send);
      await wait(tester, 9000);
      if (shows(_send).evaluate().isNotEmpty) await press(tester, _send);
      expect(world.keysOf(_complain), hasLength(1));
      expect(world.complaints, hasLength(1));
      expect(screen(tester), contains('نراجع شكواك'));
    });

    testWidgets('AC-12 an answer that takes five seconds is waited for, and one that never comes is said', (
      tester,
    ) async {
      final world = CustomerCases()..thisMorning();
      world.takesLong[_complain] = const Duration(seconds: 5);
      await opened(tester, world: world);
      await toComplaint(tester, 'شيء آخر');
      await type(tester, 'لم يقف عند الباب');
      await tester.ensureVisible(shows(_send).last);
      await tester.tap(shows(_send).last);
      await wait(tester, 1000);
      // It is sent, and a second press sends nothing.
      await tester.tap(shows(_send).last, warnIfMissed: false);
      await wait(tester, 300);
      expect(world.sent(_complain), hasLength(1));
      await wait(tester, 5000);
      expect(screen(tester), contains('نراجع شكواك'));
      expect(world.sent(_complain), hasLength(1));

      await close(tester);
      final silent = CustomerCases()..thisMorning();
      silent.takesLong[_complain] = const Duration(hours: 1);
      await opened(tester, world: silent);
      await toComplaint(tester, 'شيء آخر');
      await type(tester, 'لم يقف عند الباب');
      await press(tester, _send);
      await wait(tester, 40_000);
      expect(typed(tester), contains('لم يقف عند الباب'));
      expect(shows(_send), findsOneWidget, reason: screen(tester));
      await close(tester);
      await tester.pump(const Duration(hours: 1));
    });

    testWidgets('AC-1 the discount and its reason come by themselves, and lead to the next ride', (
      tester,
    ) async {
      final world = CustomerCases()..thisMorning();
      final mine = paid200(world);
      await opened(tester, world: world);
      expect(screen(tester), isQuiet);
      world
        ..discount = 40_00
        ..decide(mine, 'أكد الكابتن أنه أخذ 200.', refund: 40_00, confirmed: 200_00);
      // Within a minute, while the app is open.
      await wait(tester, 63_000);
      await press(tester, 'صار لك خصم 40 ل.س');
      final page = screen(tester);
      expect(page, contains('صار لك خصم 40 ل.س'));
      expect(page, contains('أكد الكابتن أنه أخذ 200.'));
      expect(page, contains('نعتذر منك.'));
      await wait(tester, 1000);
      expect(world.sent('POST complaints/ID/read'), hasLength(1));
      await press(tester, 'اطلب رحلة بالخصم');
      expect(screen(tester), isQuiet);
      await press(tester, 'حسابي');
      expect(screen(tester), contains('خصمك 40 ل.س'));
    });

    testWidgets('AC-1 one that is closed without action shows its reason', (tester) async {
      final world = CustomerCases()..thisMorning();
      final mine = paid200(world);
      world.decide(mine, 'دفعت 160، وهو السعر المتفق عليه.');
      await opened(tester, world: world);
      await press(tester, 'وصل جوابنا عن شكواك S-207.');
      expect(screen(tester), contains('أغلقنا الشكوى'));
      expect(screen(tester), contains('دفعت 160، وهو السعر المتفق عليه.'));
      expect(shows('اطلب رحلة بالخصم'), findsNothing);
      expect(shows('لا أوافق على الجواب'), findsOneWidget);
    });

    testWidgets('AC-7 that the captain did not answer is said, and that we are late too', (tester) async {
      final world = CustomerCases()..thisMorning();
      final mine = paid200(world);
      world.askAbout(mine, ago: const Duration(hours: 25));
      await opened(tester, world: world);
      await toRide(tester);
      await press(tester, 'شكواك S-207');
      expect(screen(tester), contains('لم يصلنا جوابه في الوقت'));
      world.become(mine, {'isLate': true});
      await wait(tester, 31_000);
      expect(screen(tester), contains('تأخرنا عليك'));
      expect(screen(tester), contains('شكواك الآن عند المالك'));
    });

    testWidgets('AC-1 a discount that is taken back says why', (tester) async {
      final world = CustomerCases()..thisMorning();
      final mine = paid200(world);
      world
        ..decide(mine, 'أكد الكابتن أنه أخذ 200.', refund: 40_00, confirmed: 200_00)
        ..become(mine, {'takenBack': 'كان الخطأ منا'});
      await opened(tester, world: world);
      await press(tester, 'ألغينا خصم 40 ل.س');
      expect(screen(tester), contains('ألغينا خصم 40 ل.س'));
      expect(screen(tester), contains('كان الخطأ منا'));
      expect(screen(tester), isNot(contains('صار لك خصم')));
      expect(screen(tester), isNot(contains('نعتذر منك')));
    });

    testWidgets('AC-5 one that was read on this phone changes with the taking back', (tester) async {
      final world = CustomerCases()..thisMorning();
      final mine = paid200(world);
      world.decide(mine, 'أكد الكابتن أنه أخذ 200.', refund: 40_00, confirmed: 200_00);
      await opened(tester, world: world);
      await toRide(tester);
      // What the captain wrote, and what we found.
      expect(valueOf(tester, 'استلم الكابتن'), '160 ل.س');
      expect(valueOf(tester, 'المبلغ الذي أكدناه'), '200 ل.س');
      await press(tester, 'شكواك S-207');
      expect(screen(tester), contains('صار لك خصم 40 ل.س'));
      await back(tester);
      expect(screen(tester), contains('صار لك خصم 40 ل.س'));
      // Nobody waits for it, so the phone hears of it when the app opens again.
      world
        ..decide(mine, 'أكد الكابتن أنه أخذ 200.', refund: 40_00, confirmed: 200_00)
        ..become(mine, {'takenBack': 'كان الخطأ منا'});
      tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
        ..handleAppLifecycleStateChanged(AppLifecycleState.hidden)
        ..handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await wait(tester, 2000);
      tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.hidden)
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
        ..handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await wait(tester, 1500);
      expect(screen(tester), isNot(contains('صار لك خصم')), reason: screen(tester));
      expect(shows('المبلغ الذي أكدناه'), findsNothing);
      // The first page says it too, although the decision was read here, and reading it is told once more.
      await back(tester);
      await press(tester, 'الرئيسية');
      await press(tester, 'ألغينا خصم 40 ل.س');
      expect(screen(tester), contains('كان الخطأ منا'));
      await wait(tester, 1000);
      expect(world.keysOf('POST complaints/ID/read'), hasLength(2));
      await back(tester);
      expect(shows('ألغينا خصم 40 ل.س'), findsNothing);
    });

    testWidgets('AC-9 a customer who is asked answers in own words, and what was typed stays', (
      tester,
    ) async {
      final world = CustomerCases()..thisMorning();
      world.askAbout(ofCaptain(world));
      await opened(tester, world: world);
      await press(tester, 'نسألك عن رحلة N-1041');
      expect(screen(tester), contains('كتب لنا الكابتن: تعامل الزبون'));
      // What the captain is paid and has to do with it stays with us.
      await type(tester, 'انتظرته عشر دقائق');
      world.isCut = true;
      await wait(tester, 9000);
      await close(tester);
      await opened(tester, world: world, again: true);
      await wait(tester, 5000);
      await press(tester, 'نسألك عن رحلة N-1041');
      expect(typed(tester), contains('انتظرته عشر دقائق'));
      world.isCut = false;
      await wait(tester, 9000);
      await press(tester, 'أرسل جوابي');
      expect(screen(tester), contains('وصل جوابك'));
      expect(world.bodyOfSent('POST complaints/ID/answer'), {'words': 'انتظرته عشر دقائق'});
      await press(tester, 'تمام');
      expect(screen(tester), isQuiet);
    });

    testWidgets('AC-7 an answer that comes too late is told so', (tester) async {
      final world = CustomerCases()..thisMorning();
      world.askAbout(ofCaptain(world));
      world.refusesCase['POST complaints/ID/answer'] = (
        409,
        {'code': 'complaint_closed', 'reason': 'decided'},
      );
      await opened(tester, world: world);
      await press(tester, 'نسألك عن رحلة N-1041');
      await type(tester, 'انتظرته عشر دقائق');
      await press(tester, 'أرسل جوابي');
      expect(screen(tester), contains('اكتب لفريق نوينا'));
    });
  });

  group('a forgotten thing', () {
    testWidgets('AC-10 the captain is asked at once, and every step stands on the ride', (tester) async {
      final world = CustomerCases()..thisMorning();
      await opened(tester, world: world);
      await toRide(tester);
      await press(tester, 'نسيت شيئًا في السيارة');
      expect(shows('اكتب ماذا نسيت'), findsOneWidget);
      await type(tester, 'حقيبة سوداء');
      await press(tester, 'اسأل الكابتن');
      await wait(tester, 1500);
      expect(world.bodyOfSent(_lost), {'words': 'حقيبة سوداء'});
      expect(screen(tester), contains('سألنا أحمد عمّا نسيته'));
      expect(shows('نسيت شيئًا في السيارة'), findsNothing);
      for (final (state, says) in [
        ('late', 'لم يجب أحمد بعد'),
        ('found', 'وجد أحمد ما نسيته'),
        ('returned', 'استلمت ما نسيته'),
      ]) {
        world.lostIs(state);
        await wait(tester, 63_000);
        expect(screen(tester), contains(says));
      }
    });

    testWidgets('AC-10 what the captain did not find is said', (tester) async {
      final world = CustomerCases()..thisMorning();
      world.lose('مظلة', name: 'أحمد', state: 'not_found');
      await opened(tester, world: world);
      await toRide(tester);
      expect(screen(tester), contains('لم يجد أحمد ما نسيته'));
      expect(shows('اكتب لنا'), findsOneWidget, reason: screen(tester));
    });
  });

  group('a discount', () {
    testWidgets('AC-2 of 50 on a ride of 160: 110 before, during and after', (tester) async {
      final handle = tester.ensureSemantics();
      final world = CustomerCases()
        ..discount = 50_00
        ..thisMorning();
      await opened(tester, world: world);
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(screen(tester), contains('تدفع 110 ل.س بدل 160 ل.س'));
      await pull(tester);
      await wait(tester, 1500);
      world.accept();
      await wait(tester, 3300);
      expect(says(tester, '110'), isTrue, reason: screen(tester));
      world
        ..arrive()
        ..start();
      await wait(tester, 3300);
      expect(says(tester, '110'), isTrue, reason: screen(tester));
      world.finish();
      await wait(tester, 6000);
      final end = screen(tester);
      expect(end, contains('استعملت خصمك كله.'));
      expect(says(tester, '110'), isTrue, reason: end);
      expect(end, isNot(contains('كتب الكابتن مبلغًا')));
      handle.dispose();
    });

    testWidgets('AC-3 of 250 on a ride of 160: nothing to pay, and 90 are left', (tester) async {
      final world = CustomerCases()
        ..discount = 250_00
        ..thisMorning();
      await opened(tester, world: world);
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(screen(tester), contains('لا تدفع شيئًا'));
      expect(screen(tester), contains('يبقى لك 90 ل.س'));
      await pull(tester);
      await wait(tester, 1500);
      world
        ..accept()
        ..arrive()
        ..start()
        ..finish();
      await wait(tester, 6000);
      expect(screen(tester), contains('بقي لك خصم 90 ل.س للرحلة القادمة.'));
    });
  });

  group('every page', () {
    for (final (look, setting, textSize) in [
      ('light, text × 1.0', Brightness.light, 1.0),
      ('dark, text × 1.0', Brightness.dark, 1.0),
      ('light, text × 2.0', Brightness.light, 2.0),
      ('dark, text × 2.0', Brightness.dark, 2.0),
    ]) {
      Future<CustomerCases> begin(WidgetTester tester, CustomerCases world) =>
          opened(tester, world: world, setting: setting, textSize: textSize, still: true);

      testWidgets('AC-12 of a complaint, $look', (tester) async {
        final world = await begin(tester, CustomerCases()..thisMorning(used: 50_00));
        await toRide(tester);
        await complete(tester, 'a ride of before');
        await press(tester, _problem);
        await complete(tester, 'what is it about');
        await press(tester, _paidMore);
        await complete(tester, 'how much was paid');
        await type(tester, '110');
        await complete(tester, 'not above what was due');
        await type(tester, '160');
        await type(tester, 'قال إن الطريق أطول من المعتاد، وطلب السعر كاملًا', field: 1);
        await complete(tester, 'ready to send');
        world.isCut = true;
        await press(tester, _send);
        await wait(tester, 9000);
        await complete(tester, 'without internet');
        world.isCut = false;
        await wait(tester, 9000);
        await press(tester, _send);
        await wait(tester, 800);
        await complete(tester, 'it arrived');
        final mine = world.complaints.first;
        world.askAbout(mine);
        await wait(tester, 31_000);
        await complete(tester, 'the captain is asked');
        world.become(mine, {'isLate': true});
        await wait(tester, 31_000);
        await complete(tester, 'late');
        world
          ..discount = 50_00
          ..otherAnswered(mine)
          ..decide(mine, 'أكد الكابتن أنه أخذ السعر كاملًا، ونسي خصمك.', refund: 50_00, confirmed: 160_00);
        await wait(tester, 31_000);
        await complete(tester, 'a discount');
        await back(tester);
        await complete(tester, 'the ride with its complaint');
      });

      testWidgets('AC-12 of other answers, $look', (tester) async {
        final world = CustomerCases()
          ..discount = 0
          ..thisMorning();
        final mine = paid200(world);
        world
          ..decide(mine, 'دفعت 160، وهو السعر المتفق عليه.')
          ..askAbout(ofCaptain(world));
        await begin(tester, world);
        await complete(tester, 'the first page');
        await press(tester, 'وصل جوابنا عن شكواك S-207.');
        await complete(tester, 'closed without action');
        await back(tester);
        await press(tester, 'نسألك عن رحلة N-1041');
        await complete(tester, 'asked');
        world.isCut = true;
        await type(tester, 'انتظرته عشر دقائق عند الباب');
        await wait(tester, 9000);
        await complete(tester, 'asked, without internet');
        world.isCut = false;
        await wait(tester, 9000);
        await press(tester, 'أرسل جوابي');
        await complete(tester, 'answered');
        await close(tester);
        final undone = CustomerCases()..thisMorning();
        final paid = paid200(undone);
        undone
          ..decide(paid, 'أكد الكابتن أنه أخذ 200.', refund: 40_00, confirmed: 200_00)
          ..become(paid, {'takenBack': 'كتبنا المبلغ خطأ. دفعت 160، وهو السعر المتفق عليه.'});
        await begin(tester, undone);
        await complete(tester, 'taken back, the first page');
        await press(tester, 'ألغينا خصم 40 ل.س');
        await complete(tester, 'taken back');
      });

      testWidgets('AC-12 of a forgotten thing, $look', (tester) async {
        final world = await begin(tester, CustomerCases()..thisMorning());
        await toRide(tester);
        await press(tester, 'نسيت شيئًا في السيارة');
        await complete(tester, 'what was forgotten');
        await type(tester, 'حقيبة سوداء، في المقعد الخلفي');
        await press(tester, 'اسأل الكابتن');
        await wait(tester, 1500);
        await complete(tester, 'asked');
        for (final state in ['late', 'found', 'returned']) {
          world.lostIs(state);
          await wait(tester, 63_000);
          await complete(tester, state);
        }
        expect(shows('استلمت ما نسيته'), findsOneWidget, reason: screen(tester));
        await close(tester);
        await begin(
          tester,
          CustomerCases()
            ..thisMorning()
            ..lose('مظلة', name: 'أحمد', state: 'not_found'),
        );
        await toRide(tester);
        await complete(tester, 'not found');
      });

      testWidgets('AC-12 of a discount, $look', (tester) async {
        final world = CustomerCases()
          ..discount = 50_00
          ..thisMorning();
        await begin(tester, world);
        await press(tester, 'حسابي');
        await complete(tester, 'the account');
        await press(tester, 'الرئيسية');
        await press(tester, 'مستشفى الحكمة التخصصي');
        await complete(tester, 'the order');
        await pull(tester);
        await wait(tester, 1500);
        await complete(tester, 'searching');
        world.accept();
        await wait(tester, 3300);
        await complete(tester, 'on the way');
        world
          ..arrive()
          ..start();
        await wait(tester, 3300);
        await complete(tester, 'in the car');
        world.finish();
        await wait(tester, 6000);
        await complete(tester, 'the end');
        await close(tester);
        final more = CustomerCases()
          ..discount = 250_00
          ..thisMorning();
        await begin(tester, more);
        await press(tester, 'مستشفى الحكمة التخصصي');
        await complete(tester, 'nothing to pay');
      });
    }
  });
}
