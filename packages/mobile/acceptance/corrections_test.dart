// S-022: what a captain reads and answers when a customer paid less, when the team puts a mistake right, and when they
// take their balance home.
import 'package:clock/clock.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'corrections_world.dart';
import 'customer_test.dart' show complete;

const _tell = 'أخبر نوينا';
const _notPaid = 'لم يدفع كاملًا؟';
const _notPaidBefore = 'لم يدفع الزبون كاملًا؟';
const _arrived = 'وصلنا بلاغك';
const _came = 'أعدنا لك العمولة';
const _stayed = 'بقيت العمولة كما هي';
const _question = 'هل استلمت المبلغ؟';
const _takeHome = 'أريد استعادة رصيدي';
const _send = 'POST captain/rides/ID/non-payment';
const _confirm = 'POST captain/handovers/ID/confirm';

Future<Working> openOffice(
  WidgetTester tester, {
  CorrectionsWorld? world,
  Working? again,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) => openWorking(
  tester,
  world: world ?? CorrectionsWorld(),
  again: again,
  setting: setting,
  textSize: textSize,
  still: still,
);

Future<void> toBalance(WidgetTester tester) async {
  await press(tester, 'حسابي');
  await press(tester, 'رصيدي');
  await settle(tester, 600);
}

/// In «رحلاتي», the ride whose row begins like this.
Future<void> toRide(WidgetTester tester) async {
  await press(tester, 'رحلاتي');
  await settle(tester, 1200);
  await press(tester, 'مستشفى الحكمة التخصصي');
  await settle(tester, 600);
}

void main() {
  setUpAll(loadFont);

  group('the receipt', () {
    testWidgets('AC-1 he received 100 of 150, reports it, and reads the yes where he stands', (tester) async {
      final app = await openOffice(tester);
      await app.receive(100_00);
      expect(shows(_notPaid), findsOneWidget);
      expect(
        screen(tester),
        contains('بقي 50 ل.س من السعر. نسأل الزبون، وإن صحّ ذلك نعيد لك العمولة كاملة.'),
      );
      await press(tester, _tell);
      await seen(tester, _arrived);
      expect(
        screen(tester),
        contains('نسأل الزبون. إن صحّ ذلك، نعيد لك العمولة كاملة، 15 ل.س. تجد الجواب في «رحلاتي».'),
      );
      expect(shows(_tell), findsNothing);
      expect(app.office.reported, [(app.rideId, 100_00)]);
      app.office.answer(app.rideId, isYes: true, returned: 15_00);
      await seen(tester, _came);
      expect(screen(tester), contains('تأكدنا أن الزبون لم يدفع كاملًا. أعدنا 15 ل.س إلى رصيدك.'));
      expect(valueOf(tester, 'عمولتنا'), '0، أعدناها لك');
      expect(valueOf(tester, 'بقي لك'), '100 ل.س');
      // The ride stays as it was.
      expect(valueOf(tester, 'استلمت'), '100 ل.س');
      expect(valueOf(tester, 'السعر المقفل'), '150 ل.س');
    });

    testWidgets('AC-1 after a no he reads the words, and can call', (tester) async {
      final world = CorrectionsWorld();
      world.home = {...world.home, 'supportPhone': '+963933000999'};
      final calls = hearsCalls(tester);
      final app = await openOffice(tester, world: world);
      await app.receive(100_00);
      await press(tester, _tell);
      await seen(tester, _arrived);
      world.answer(app.rideId, isYes: false);
      await seen(tester, _stayed);
      expect(screen(tester), contains(refused));
      expect(valueOf(tester, 'عمولتنا'), '-15 ل.س');
      await press(tester, 'اتصل بنا');
      expect(calls, ['+963933000999']);
    });

    testWidgets('AC-1 without a deduction nothing is promised', (tester) async {
      final app = await openOffice(tester);
      await app.receive(100_00, cut: cutOf(150_00, isFree: true));
      expect(screen(tester), contains('بقي 50 ل.س من السعر.'));
      expect(screen(tester), isNot(contains('نعيد لك العمولة')));
      await press(tester, _tell);
      await seen(tester, _arrived);
      expect(screen(tester), contains('نسأل الزبون. تجد الجواب في «رحلاتي».'));
    });

    testWidgets('AC-1 whoever confirmed the full price too quickly can say it here', (tester) async {
      final app = await openOffice(tester);
      await app.receive(150_00);
      expect(shows(_notPaid), findsNothing);
      await press(tester, 'استلمت مبلغًا آخر');
      expect(screen(tester), contains('كم دفع الزبون؟'));
      await typeAmount(tester, '100');
      await press(tester, _tell);
      await seen(tester, _arrived);
      expect(app.office.reported, [(app.rideId, 100_00)]);
      expect(valueOf(tester, 'استلمت'), '150 ل.س');
    });

    testWidgets('AC-10 without internet nothing can be reported yet, and it can when it is back', (
      tester,
    ) async {
      final app = await openOffice(tester);
      await app.receive(100_00, isCut: true);
      expect(shows(_tell), findsNothing);
      app.office.restore();
      await seen(tester, _tell);
      await settle(tester, 600);
      app.office.cut();
      await settle(tester, 9000);
      // The button says what it waits for, in place of its own words.
      expect(shows(_tell), findsNothing);
      await press(tester, 'ينتظر الإنترنت');
      expect(app.office.reported, isEmpty);
      app.office.restore();
      await settle(tester, 9000);
      await press(tester, _tell);
      await seen(tester, _arrived);
      expect(app.office.reported, hasLength(1));
    });

    testWidgets('AC-2 the answer takes 5 seconds: he sees that it is on its way, and presses once', (
      tester,
    ) async {
      final app = await openOffice(tester);
      await app.receive(100_00);
      app.office.slow[_send] = const Duration(seconds: 5);
      await press(tester, _tell);
      final button = find.bySemanticsLabel(RegExp('^$_tell'));
      if (button.evaluate().isNotEmpty) await tester.tap(button.last, warnIfMissed: false);
      expect(shows(_arrived), findsNothing);
      await settle(tester, 5000);
      await seen(tester, _arrived);
      expect(app.office.to(_send), hasLength(1));
    });

    testWidgets('AC-2 the answer is lost: the same key again, and one report', (tester) async {
      final app = await openOffice(tester);
      await app.receive(100_00);
      app.office.losesAnswerTo = _send;
      await press(tester, _tell);
      await settle(tester, 600);
      if (shows(_tell).evaluate().isNotEmpty) await press(tester, _tell);
      await seen(tester, _arrived);
      expect(app.office.reported, hasLength(1));
      expect(app.office.to(_send).map(app.office.keyOf).toSet(), hasLength(1));
    });
  });

  group('my rides', () {
    testWidgets('AC-1 a ride of yesterday is reported from its page, and carries its state', (tester) async {
      final world = CorrectionsWorld();
      final ride = world.drove(1040, const Duration(hours: 26));
      final app = await openOffice(tester, world: world);
      await toRide(tester);
      await press(tester, _notPaidBefore);
      expect(screen(tester), contains('كم دفع الزبون؟'));
      expect(screen(tester), contains('السعر المقفل 160 ل.س'));
      expect(screen(tester), contains('اكتب المبلغ أولًا'));
      await typeAmount(tester, '160');
      await press(tester, 'اكتب أقل من السعر');
      expect(world.reported, isEmpty);
      await tester.tap(find.byKey(const ValueKey('key-erase')).last);
      await tester.pump(const Duration(milliseconds: 100));
      await press(tester, _tell);
      await seen(tester, _arrived);
      expect(world.reported, [(ride, 16_00)]);
      expect(shows(_notPaidBefore), findsNothing);
      await app.back();
      expect(shows(_arrived), findsOneWidget);
      // The answer is there when he opens the page again.
      world.answer(ride, isYes: true, returned: 16_00);
      await press(tester, 'العمل');
      await press(tester, 'رحلاتي');
      await seen(tester, _came);
    });

    testWidgets('AC-1 nothing at all is an amount too, and a no stands at the ride', (tester) async {
      final world = CorrectionsWorld();
      final ride = world.drove(1040, const Duration(hours: 3));
      final app = await openOffice(tester, world: world);
      await toRide(tester);
      await press(tester, _notPaidBefore);
      await typeAmount(tester, '0');
      await press(tester, _tell);
      await seen(tester, _arrived);
      expect(world.reported, [(ride, 0)]);
      world.answer(ride, isYes: false);
      await app.back();
      await press(tester, 'العمل');
      await press(tester, 'رحلاتي');
      await seen(tester, 'بقيت العمولة');
      await press(tester, 'مستشفى الحكمة التخصصي');
      await settle(tester, 600);
      expect(screen(tester), contains(refused));
      expect(valueOf(tester, 'عمولتنا'), '-16 ل.س');
    });

    testWidgets('AC-6 the commission came back after a no: nothing says that it stayed', (tester) async {
      final world = CorrectionsWorld();
      final ride = world.drove(1040, const Duration(hours: 26));
      world.reports[ride] = {'amount': 100_00};
      world.answer(ride, isYes: false);
      world.giveCommissionBack(ride);
      await openOffice(tester, world: world);
      await press(tester, 'رحلاتي');
      await seen(tester, _came);
      expect(screen(tester), isNot(contains('بقيت العمولة')));
      await press(tester, 'مستشفى الحكمة التخصصي');
      await settle(tester, 600);
      expect(valueOf(tester, 'عمولتنا'), '0، أعدناها لك');
      expect(screen(tester), contains('أعدنا 16 ل.س إلى رصيدك. تجد السبب في «رصيدي».'));
      expect(screen(tester), contains(refused));
      expect(screen(tester), isNot(contains('بقيت العمولة')));
      expect(screen(tester), isNot(contains('لم يدفع كاملًا. أعدنا')));
    });

    testWidgets(
      'AC-1 AC-6 the commission came back first: a report after it still waits, and its no is read',
      (tester) async {
        final world = CorrectionsWorld();
        final ride = world.drove(1040, const Duration(hours: 26));
        world.giveCommissionBack(ride);
        world.reports[ride] = {'state': 'sent', 'amount': 100_00, 'returned': 0, 'words': null};
        final app = await openOffice(tester, world: world);
        await press(tester, 'رحلاتي');
        await seen(tester, _arrived);
        expect(shows(_came), findsNothing);
        await press(tester, 'مستشفى الحكمة التخصصي');
        await settle(tester, 600);
        expect(screen(tester), contains('نسأل الزبون. تجد الجواب في «رحلاتي».'));
        expect(screen(tester), isNot(contains('نعيد لك العمولة')));
        world.answer(ride, isYes: false);
        await app.back();
        await press(tester, 'العمل');
        await press(tester, 'رحلاتي');
        await seen(tester, _came);
        await press(tester, 'مستشفى الحكمة التخصصي');
        await seen(tester, refused);
        expect(valueOf(tester, 'عمولتنا'), '0، أعدناها لك');
      },
    );

    testWidgets('AC-1 the sums of a day count what was reported, until a no', (tester) async {
      final world = CorrectionsWorld();
      final ride = world.drove(1040, const Duration(hours: 26));
      await openOffice(tester, world: world);
      await press(tester, 'رحلاتي');
      await seen(tester, 'رحلة واحدة، 160 ل.س');
      world.reports[ride] = {'state': 'sent', 'amount': 100_00, 'returned': 0, 'words': null};
      await press(tester, 'العمل');
      await press(tester, 'رحلاتي');
      await seen(tester, 'رحلة واحدة، 100 ل.س');
      world.answer(ride, isYes: false);
      await press(tester, 'العمل');
      await press(tester, 'رحلاتي');
      await seen(tester, 'رحلة واحدة، 160 ل.س');
    });

    testWidgets('AC-2 after 48 hours nobody can, and one that became too late meanwhile says so', (
      tester,
    ) async {
      final world = CorrectionsWorld();
      final ride = world.drove(1040, const Duration(hours: 47));
      final app = await openOffice(tester, world: world);
      await toRide(tester);
      world.tooLate.add(ride);
      await press(tester, _notPaidBefore);
      await typeAmount(tester, '100');
      await press(tester, _tell);
      await seen(tester, 'مرّ وقت طويل على هذه الرحلة');
      expect(world.reported, isEmpty);
      await pressNamed(tester, 'أغلق');
      await app.back();
      await press(tester, 'العمل');
      await toRide(tester);
      expect(shows(_notPaidBefore), findsNothing);
    });
  });

  group('cash comes back', () {
    testWidgets('AC-7 the balance falls only after «نعم»', (tester) async {
      final app = await openOffice(tester, world: CorrectionsWorld(balance: 248_00, most: 240_00));
      await press(tester, 'ابدأ العمل');
      app.office.giveBack(240_00);
      await seen(tester, _question);
      await settle(tester, 600);
      expect(screen(tester), contains('نقدًا من دعاء، مكتب نوينا'));
      expect(screen(tester), contains('أجب بعد أن تعدّ المال في يدك. يصير رصيدك 8 ل.س حين تؤكد.'));
      expect(app.office.balance, 248_00);
      await press(tester, 'نعم، استلمت 240');
      await seen(tester, 'أعدنا لك المال');
      expect(screen(tester), contains('نقص 240، وهي الآن معك'));
      expect(app.office.payouts, ['confirm']);
      expect(app.office.balance, 8_00);
      await press(tester, 'تمام');
      await settle(tester, 600);
      expect(says(tester, '8 ل.س'), isTrue);
    });

    testWidgets('AC-7 «لا», a cancellation and the end of the time each say what to do with the cash', (
      tester,
    ) async {
      final app = await openOffice(tester, world: CorrectionsWorld(balance: 248_00, most: 240_00));
      await press(tester, 'ابدأ العمل');
      app.office.giveBack(240_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await press(tester, 'لا، ليس هذا المبلغ');
      await seen(tester, 'لم يتغير رصيدك');
      expect(screen(tester), contains('لم نخصم شيئًا. اطلب من الموظف كتابة المبلغ الصحيح.'));
      await press(tester, 'تمام');
      app.office.giveBack(200_00);
      await seen(tester, _question);
      app.office.end('cancelled');
      await seen(tester, 'ألغى الموظف الاستعادة');
      expect(screen(tester), contains('إن أخذت 200 ل.س، فأعدها إلى الموظف.'));
      await settle(tester, 600);
      await press(tester, 'تمام');
      app.office.giveBack(200_00, left: const Duration(seconds: 6));
      await seen(tester, _question);
      await settle(tester, 7000);
      expect(screen(tester), contains('انتهى الوقت'));
      expect(screen(tester), contains('اطلب من الموظف أن يعيدها.'));
      expect(app.office.balance, 248_00);
    });

    testWidgets('AC-7 the balance fell while he counted: nothing is taken, and he reads why', (tester) async {
      final app = await openOffice(tester, world: CorrectionsWorld(balance: 100_00, most: 100_00));
      await press(tester, 'ابدأ العمل');
      app.office.giveBack(100_00);
      await seen(tester, _question);
      await settle(tester, 600);
      app.office.most = 70_00;
      await press(tester, 'نعم، استلمت 100');
      await seen(tester, 'لم يتغير رصيدك');
      expect(screen(tester), contains('تغيّر رصيدك أثناء الانتظار، فلم نخصم شيئًا.'));
      expect(screen(tester), isNot(contains('ألغى الموظف')));
      expect(app.office.balance, 100_00);
    });

    testWidgets('AC-7 put aside it is a yellow line, and its answer is lost once', (tester) async {
      final app = await openOffice(tester, world: CorrectionsWorld(balance: 248_00, most: 240_00));
      await press(tester, 'ابدأ العمل');
      app.office.giveBack(240_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await pressNamed(tester, 'أغلق');
      await press(tester, 'هل استلمت 240 ل.س؟');
      await seen(tester, _question);
      await settle(tester, 600);
      app.office.losesAnswerTo = _confirm;
      await press(tester, 'نعم، استلمت 240');
      await settle(tester, 1500);
      if (shows('نعم، استلمت 240').hitTestable().evaluate().isNotEmpty) {
        await press(tester, 'نعم، استلمت 240');
      }
      await seen(tester, 'أعدنا لك المال');
      expect(app.office.payouts, ['confirm']);
      expect(app.office.to(_confirm).map(app.office.keyOf).toSet(), hasLength(1));
    });

    testWidgets('AC-10 without internet the question stays, and says what it needs', (tester) async {
      final app = await openOffice(tester, world: CorrectionsWorld(balance: 248_00, most: 240_00));
      await press(tester, 'ابدأ العمل');
      app.office.giveBack(240_00);
      await seen(tester, _question);
      app.office.cut();
      await seen(tester, 'نحتاج إلى الإنترنت لنسجل جوابك.');
      expect(shows('لا، ليس هذا المبلغ'), findsNothing);
    });
  });

  group('my balance', () {
    testWidgets('AC-7 how much he can take home, where, and what is left', (tester) async {
      final world = CorrectionsWorld(balance: 250_00, most: 200_00);
      world.home = {...world.home, 'supportPhone': '+963933000999'};
      final app = await openOffice(tester, world: world);
      await toBalance(tester);
      await press(tester, _takeHome);
      await seen(tester, 'استعادة رصيدك');
      expect(says(tester, '200 ل.س'), isTrue);
      expect(screen(tester), contains('من رصيدك 250 ل.س. الباقي هدية منا، تستعمله في العمل.'));
      expect(screen(tester), contains('تعال إلى مكتبنا ومعك هويتك. نعطيك المال، وتؤكد على هاتفك.'));
      expect(screen(tester), contains(officeShop));
      expect(screen(tester), isNot(contains(shop)));
      await pressNamed(tester, 'أغلق');
      for (final (balance, words) in [
        (208_00, 'أصغر ورقة 10 ل.س، فيبقى 8 في رصيدك'),
        (200_00, 'دفعتها أنت ولم تستعملها'),
      ]) {
        world.stands(balance, 'enough', 9);
        await settle(tester, 900);
        await press(tester, _takeHome);
        await seen(tester, words);
        await pressNamed(tester, 'أغلق');
      }
      world
        ..most = 0
        ..stands(50_00, 'enough', 3);
      // Off work the phone asks by itself every few seconds.
      await settle(tester, 9000);
      expect(shows(_takeHome), findsNothing);
      await app.back();
    });

    testWidgets('AC-9 a mistake and its correction stand there together, with reason and first names', (
      tester,
    ) async {
      final world = CorrectionsWorld(balance: 47_00);
      final its = {
        'id': '00000000-0000-4000-8000-000000000999',
        'to': 'سوق الخضار',
        'price': 120_00,
        ...cutOf(120_00),
      };
      world
        ..write('topUp', 500_00, shop: shop, isTakenBack: true, ago: const Duration(minutes: 9))
        ..write('commission', -12_00, ride: its, isTakenBack: true, ago: const Duration(minutes: 8))
        ..write(
          'correction',
          -500_00,
          takesBack: 'topUp',
          shop: shop,
          reason: 'كتب الوكيل مبلغًا أكبر',
          by: 'ريم',
          approvedBy: 'سليم',
        )
        ..write('correction', 12_00, takesBack: 'commission', reason: 'نزل الزبون قبل الوجهة', by: 'ريم')
        ..write('correction', 50_00, reason: 'هدية من نوينا', by: 'دعاء')
        ..write('correction', -3_00, reason: 'خصم مرة ثانية', by: 'دعاء')
        ..write('payout', -20_00, shop: officeShop, by: 'دعاء', isTakenBack: true)
        ..write('correction', 20_00, takesBack: 'payout', reason: 'لم يستلم المال', by: 'دعاء');
      await openOffice(tester, world: world);
      await toBalance(tester);
      for (final name in [
        _came,
        'أضفنا إلى رصيدك',
        'خصمنا من رصيدك',
        'أعدنا لك من رصيدك',
        'ألغينا استعادة رصيدك',
        'شحن من $shop',
        'سوق الخضار',
      ]) {
        expect(shows(name), findsOneWidget, reason: name);
      }
      await press(tester, 'ألغينا شحنًا من $shop');
      await settle(tester, 600);
      expect(valueOf(tester, 'السبب'), 'كتب الوكيل مبلغًا أكبر');
      expect(valueOf(tester, 'سجّلها'), 'ريم');
      expect(valueOf(tester, 'وافق عليها'), 'سليم');
      await pressNamed(tester, 'أغلق');
      await press(tester, 'شحن من $shop');
      await settle(tester, 600);
      expect(screen(tester), contains('أُلغي هذا السطر بسطر جديد.'));
      await pressNamed(tester, 'أغلق');
      await press(tester, 'سوق الخضار');
      await settle(tester, 600);
      expect(screen(tester), contains('أعدنا هذه العمولة بسطر جديد.'));
      // What came back is not asked about.
      expect(shows('لا أفهم هذا الخصم، أسألكم'), findsNothing);
    });
  });

  group('every page', () {
    /// Since noon of yesterday in Syria. A fixed number of hours is the day before at some hour of the night.
    Duration sinceYesterday() {
      final now = clock.now().toUtc().add(const Duration(hours: 3));
      return Duration(hours: now.hour + 12, minutes: now.minute);
    }

    CorrectionsWorld full() {
      final world = CorrectionsWorld(balance: 12345_67, most: 12340_00);
      world
        ..home = {...world.home, 'supportPhone': '+963933000999'}
        ..drove(1040, sinceYesterday())
        ..write('topUp', 5000_00, shop: shop, isTakenBack: true, ago: const Duration(minutes: 9))
        ..write(
          'correction',
          -5000_00,
          takesBack: 'topUp',
          shop: shop,
          reason: 'كتب الوكيل مبلغًا أكبر بكثير من المبلغ الذي دفعه الكابتن عنده في ذلك اليوم',
          by: 'ريم',
          approvedBy: 'سليم',
        );
      return world;
    }

    Future<void> everyPage(WidgetTester tester, Working app, Future<void> Function(String) look) async {
      final world = app.office;
      await app.receive(100_00);
      await look('the receipt before the report');
      await press(tester, _tell);
      await seen(tester, _arrived);
      await look('the report has arrived');
      world.answer(app.rideId, isYes: false);
      await seen(tester, _stayed);
      await look('the receipt after a no');
      await press(tester, 'أكمل العمل');
      await settle(tester, 800);
      world.giveBack(12340_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await look('the question');
      world.end('cancelled');
      await seen(tester, 'ألغى الموظف الاستعادة');
      await look('it was taken back');
      await press(tester, 'تمام');
      await press(tester, 'رحلاتي');
      await settle(tester, 1200);
      await look('my rides');
      await tester.ensureVisible(shows('أمس'));
      await tester.tap(shows('مستشفى الحكمة التخصصي').last);
      await settle(tester, 1100);
      await look('one ride');
      await press(tester, _notPaidBefore);
      await typeAmount(tester, '160');
      await look('how much the customer paid');
      await pressNamed(tester, 'أغلق');
      await app.back();
      await toBalance(tester);
      await look('my balance');
      await press(tester, 'ألغينا شحنًا من $shop');
      await settle(tester, 600);
      await look('a correction');
      await pressNamed(tester, 'أغلق');
      await press(tester, _takeHome);
      await settle(tester, 600);
      await look('taking it home');
    }

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-10 by ${setting.name}, text × $textSize: nothing is cut or hidden', (tester) async {
          final app = await openOffice(
            tester,
            world: full(),
            setting: setting,
            textSize: textSize,
            still: true,
          );
          await everyPage(tester, app, (page) async {
            await settle(tester, 300);
            expect(tester.takeException(), isNull, reason: page);
            await complete(tester, page);
          });
        });
      }
    }

    testWidgets('AC-10 a screen reader finds a name on everything that can be pressed', (tester) async {
      final handle = tester.ensureSemantics();
      final app = await openOffice(tester, world: full(), still: true);
      await everyPage(tester, app, (page) async {
        for (final part in tester.stateList<ScrollableState>(find.byType(Scrollable))) {
          part.position.jumpTo(0);
        }
        await settle(tester, 300);
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline), reason: page);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline), reason: page);
      });
      handle.dispose();
    });
  });
}
