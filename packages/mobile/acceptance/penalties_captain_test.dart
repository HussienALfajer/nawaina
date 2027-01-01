// S-028: what Ahmad reads of his waiting, of customers who cancel or do not come, and of the money that is his for it.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_test.dart' show typeCode, typeKeys;
import 'commission_test.dart' show openBooks, toBalance;
import 'commission_world.dart';
import 'customer_test.dart' show complete;
import 'leaving_world.dart' show CaptainLeaving, nothingLost;
import 'penalties_customer_test.dart' show inSyria;
import 'penalties_world.dart';

const _noShow = 'POST captain/rides/ID/no-show';
const _finish = 'POST captain/rides/ID/finish';
const _answer = 'POST penalties/ID/answer';
const _asked = 'نسألك عن تعويض رحلة N-1061';
const _rowsInHand = ['السعر المقفل', 'الانتظار', 'تعويض لكابتن آخر'];

extension on Working {
  CaptainPenalties get its => world as CaptainPenalties;

  /// It is so much later, and the phone hears it at once.
  Future<void> passes(Duration time) async {
    world
      ..ahead += time
      ..tell();
    await settle(tester, 1200);
  }

  /// On the way to Khaled, whose ride costs 160 and our commission 16.
  Future<void> toKhaled() async {
    await goToWork();
    await getOrder(160_00, cutOf(160_00));
    await press(tester, 'أقبل الرحلة');
    await settle(tester, 1200);
  }

  Future<void> atHisDoor() async {
    await phone.standAt(meeting);
    await press(tester, 'وصلت');
    await settle(tester, 1000);
  }

  /// He gets in after so long, and our commission is that of the whole price.
  Future<void> getsIn({Duration after = Duration.zero}) async {
    if (after > Duration.zero) await passes(after);
    its.costs = cutOf(160_00 + its.waitsFor);
    await typeCode(tester, its.code);
  }

  Future<void> toTheCash() async {
    await phone.standAt(hospital);
    await press(tester, 'وصلنا');
    await settle(tester, 900);
  }
}

Future<Working> opened(
  WidgetTester tester, {
  void Function(CaptainPenalties world)? having,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) {
  final world = CaptainPenalties();
  having?.call(world);
  return openBooks(tester, world: world, setting: setting, textSize: textSize, still: still);
}

void main() {
  setUpAll(loadFont);

  group('on the way', () {
    testWidgets('AC-1 the hour that was promised stands there, and being late is said with what it costs', (
      tester,
    ) async {
      final app = await opened(tester);
      await app.toKhaled();
      final promised = inSyria(DateTime.parse(app.its.ride!['promisedAt'] as String));
      expect(screen(tester), contains('موعدك $promised'), reason: screen(tester));
      await app.passes(const Duration(minutes: 8));
      expect(screen(tester), isNot(contains('تأخرت عن موعدك')));
      await app.passes(const Duration(minutes: 2));
      expect(screen(tester), contains('تأخرت عن موعدك $promised. إن ألغى خالد الآن فلا تعويض لك.'));
    });

    for (final (name, isPaid, why, words) in [
      ('late, so he pays', true, null, ['تعويض مسجّل لك', 'لم يُدفع بعد', '50 ل.س', 'وقد لا يعود']),
      ('in time', false, 'just_accepted', ['لا شيء، الإلغاء في وقته']),
      ('when the car was late', false, 'late', ['لا شيء، لأن الموعد مضى', 'موعدك، ولم تصل']),
      ('when the car came no nearer', false, 'not_nearer', ['لا شيء، لأن السيارة لم تقترب']),
    ]) {
      testWidgets('AC-1 the customer cancels $name', (tester) async {
        final app = await opened(tester);
        await app.toKhaled();
        await app.passes(Duration(minutes: why == 'just_accepted' ? 1 : 3));
        app.its.cancelled(isPaid: isPaid, why: why);
        await settle(tester, 1500);
        final page = screen(tester);
        expect(page, contains('ألغى خالد الرحلة'));
        expect(page, contains('لا يؤثر عليك'));
        for (final part in ['قبلت الرحلة', ...words]) {
          expect(page, contains(part), reason: page);
        }
        if (!isPaid) expect(page, isNot(contains('50 ل.س')));
        await press(tester, 'أكمل العمل');
        expect(shows('تعويض 50 ل.س مسجّل لك'), isPaid ? findsOneWidget : findsNothing);
      });
    }

    testWidgets('AC-14 our team cancelled, because he called us', (tester) async {
      final app = await opened(tester);
      await app.toKhaled();
      app.its.cancelled(isPaid: true, byTeam: true);
      await settle(tester, 1500);
      expect(screen(tester), contains('ألغاها فريقنا، لأن خالد اتصل بنا'));
      expect(screen(tester), contains('تعويض مسجّل لك'));
    });
  });

  group('waiting', () {
    testWidgets('AC-4 the free minutes, then an amount that grows, and never more than 70', (tester) async {
      final app = await opened(tester);
      await app.toKhaled();
      await app.atHisDoor();
      expect(screen(tester), contains('بقي انتظار مجاني'), reason: screen(tester));
      await app.passes(const Duration(minutes: 7));
      expect(screen(tester), contains('زاد بسبب الانتظار'));
      expect(says(tester, '10'), isTrue);
      expect(screen(tester), contains('تأخذه إن ركب.'));
      // And by itself, without another word of the server.
      await settle(tester, 121_000);
      expect(says(tester, '20'), isTrue);
      await app.passes(const Duration(minutes: 30));
      expect(says(tester, '70'), isTrue);
      expect(screen(tester), contains('وصل الانتظار إلى أعلاه'));
    });

    testWidgets('AC-5 an arrival that we did not hear of shows no meter, and says why', (tester) async {
      final app = await opened(tester);
      await app.toKhaled();
      app.its.cut();
      await app.atHisDoor();
      await settle(tester, 20_000);
      expect(screen(tester), contains('لا يُحسب الانتظار حتى يعود الإنترنت.'), reason: screen(tester));
      expect(screen(tester), isNot(contains('بقي انتظار مجاني')));
      app.its
        ..isSure = false
        ..restore();
      await settle(tester, 9000);
      expect(screen(tester), contains('لا يُحسب الانتظار، لأننا لم نتأكد من مكان سيارتك.'));
      expect(screen(tester), isNot(contains('بقي انتظار مجاني')));
    });

    testWidgets('AC-5 without internet since the arrival, both the ride and the cash hold the waiting', (
      tester,
    ) async {
      final app = await opened(tester);
      await app.toKhaled();
      await app.atHisDoor();
      app.its.cut();
      await settle(tester, 9 * 60_000 + 5_000);
      expect(says(tester, '20'), isTrue);
      await typeCode(tester, app.its.code);
      await settle(tester, 2000);
      expect(screen(tester), contains('منها 20 ل.س بسبب الانتظار.'), reason: screen(tester));
      expect(screen(tester), contains('180 ل.س نقدًا'));
      await app.toTheCash();
      expect(says(tester, '180'), isTrue);
      await press(tester, 'استلمت 180 ل.س');
      await settle(tester, 2500);
      expect(valueOf(tester, 'الانتظار'), contains('20'));
      expect(valueOf(tester, 'استلمت'), '180 ل.س');
    });

    testWidgets(
      'AC-6 a waiting of 20: 180 in the hand, a commission of 18, and every step can be worked out',
      (tester) async {
        final app = await opened(tester);
        await app.toKhaled();
        await app.atHisDoor();
        await app.getsIn(after: const Duration(minutes: 9));
        expect(screen(tester), contains('180 ل.س نقدًا'));
        expect(screen(tester), contains('منها 20 ل.س بسبب الانتظار.'));
        await app.toTheCash();
        expect(valueOf(tester, 'السعر المقفل'), '160 ل.س');
        expect(valueOf(tester, 'الانتظار'), contains('20'));
        expect(valueOf(tester, 'عمولتنا من 180 ل.س'), contains('18'));
        expect(valueOf(tester, 'يبقى لك'), '162 ل.س');
        await press(tester, 'استلمت 180 ل.س');
        await settle(tester, 2500);
        expect(app.its.bodyOf(app.its.to(_finish).single)['received'], 180_00);
        expect(valueOf(tester, 'بقي لك'), '162 ل.س');
        expect(app.its.balance, 312_00 - 18_00);
      },
    );

    testWidgets('AC-6 whoever gets out midway pays the way and the waiting, also without internet', (
      tester,
    ) async {
      for (final isCut in [false, true]) {
        final app = await opened(tester);
        await app.toKhaled();
        await app.atHisDoor();
        await app.getsIn(after: const Duration(minutes: 9));
        if (isCut) app.its.cut();
        await app.phone.standAt(CaptainWorld.onTheWay(0.5));
        await press(tester, 'توقفنا قبل الوجهة');
        await press(tester, 'الزبون يريد النزول هنا');
        await settle(tester, 9000);
        // 130 for half of the way, and 20.
        expect(says(tester, '150'), isTrue, reason: screen(tester));
        expect(valueOf(tester, 'السعر المقفل'), '130 ل.س');
        expect(valueOf(tester, 'الانتظار'), contains('20'));
        await tester.pumpWidget(const SizedBox());
      }
    });
  });

  group('nobody came', () {
    testWidgets('AC-7 before the free minutes are over nobody can leave, and a call stands there', (
      tester,
    ) async {
      final app = await opened(tester);
      await app.toKhaled();
      await app.atHisDoor();
      await press(tester, 'خالد لم يأتِ');
      expect(screen(tester), contains('لم يأتِ خالد؟'));
      expect(screen(tester), contains('انتظر 5 دقائق أولًا، واتصل قبل أن تذهب.'));
      expect(shows('اتصل بـخالد'), findsWidgets);
      expect(screen(tester), matches(RegExp(r'بقي [34]:\d\d')));
      expect(app.its.to(_noShow), isEmpty);
      await press(tester, 'أنتظر');
      expect(shows('خالد لم يأتِ'), findsOneWidget);
    });

    testWidgets('AC-7 afterwards the sheet says what both ways bring, and the page what happened', (
      tester,
    ) async {
      final app = await opened(tester);
      await app.toKhaled();
      await app.atHisDoor();
      app.its.calls = 2;
      await app.passes(const Duration(minutes: 7));
      await press(tester, 'لم يأتِ، أذهب');
      expect(screen(tester), contains('لم يأتِ خالد؟'));
      expect(screen(tester), contains('نسجّل لك تعويض 50 ل.س.'));
      expect(screen(tester), contains('تأخذ ثمن الانتظار، وهو 10 ل.س الآن.'));
      expect(app.its.to(_noShow), isEmpty);
      await press(tester, 'لم يأتِ، أذهب');
      await settle(tester, 1500);
      expect(app.its.to(_noShow), hasLength(1));
      final page = screen(tester);
      for (final part in ['لم يأتِ خالد', 'سجّلنا أنك كنت هناك', 'انتظرت 7 دقائق واتصلت مرتين']) {
        expect(page, contains(part), reason: page);
      }
      expect(page, contains('تعويض مسجّل لك'));
      expect(page, contains('50 ل.س'));
      // Never a waiting beside it.
      expect(page, isNot(contains('10 ل.س')));
    });

    testWidgets('AC-7 whoever came late may leave, and reads that nothing comes for it', (tester) async {
      final app = await opened(tester);
      await app.toKhaled();
      await app.passes(const Duration(minutes: 10));
      await app.atHisDoor();
      await app.passes(const Duration(minutes: 6));
      await press(tester, 'لم يأتِ، أذهب');
      expect(screen(tester), contains('لا تعويض، لأنك وصلت بعد موعدك.'));
      expect(screen(tester), isNot(contains('نسجّل لك')));
      await press(tester, 'لم يأتِ، أذهب');
      await settle(tester, 1500);
      expect(screen(tester), contains('لا تعويض، لأنك وصلت بعد موعدك.'));
      expect(screen(tester), isNot(contains('50 ل.س')));
    });

    testWidgets('AC-7 when we could not be sure where the car stood, both pages say so', (tester) async {
      final app = await opened(tester, having: (world) => world.isSure = false);
      await app.toKhaled();
      await app.atHisDoor();
      await app.passes(const Duration(minutes: 6));
      await press(tester, 'لم يأتِ، أذهب');
      expect(screen(tester), isNot(contains('نسجّل لك')));
      await press(tester, 'لم يأتِ، أذهب');
      await settle(tester, 1500);
      expect(screen(tester), contains('لا تعويض، لأننا لم نستطع التأكد من مكان السيارة.'));
    });

    testWidgets('AC-7 without internet nothing is promised, until the server has said it', (tester) async {
      final app = await opened(tester);
      await app.toKhaled();
      await app.atHisDoor();
      app.its.cut();
      await settle(tester, 6 * 60_000);
      await press(tester, 'لم يأتِ، أذهب');
      await press(tester, 'لم يأتِ، أذهب');
      await settle(tester, 1500);
      expect(screen(tester), contains('نخبرك بالتعويض حين يعود الإنترنت.'));
      expect(screen(tester), isNot(contains('50 ل.س')));
      app.its.restore();
      await settle(tester, 9000);
      expect(screen(tester), contains('تعويض مسجّل لك'), reason: screen(tester));
    });
  });

  group('the money of another captain', () {
    testWidgets('AC-8 offer, cash, receipt and account say 210 in its parts', (tester) async {
      final app = await opened(tester, having: (world) => world.others = 50_00);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      expect(says(tester, '210'), isTrue);
      expect(screen(tester), contains('منها 50 ل.س تعويض لكابتن آخر'));
      expect(screen(tester), contains('144'));
      await app.drive();
      expect(says(tester, '210'), isTrue);
      expect(valueOf(tester, 'السعر المقفل'), '160 ل.س');
      expect(valueOf(tester, 'تعويض لكابتن آخر'), contains('50'));
      expect(valueOf(tester, 'ننقل التعويض لصاحبه'), contains('50'));
      expect(valueOf(tester, 'عمولتنا من 160 ل.س'), contains('16'));
      expect(valueOf(tester, 'يبقى لك'), '144 ل.س');
      await press(tester, 'استلمت 210 ل.س');
      await settle(tester, 2500);
      expect(app.its.bodyOf(app.its.to(_finish).single)['received'], 210_00);
      expect(valueOf(tester, 'استلمت'), '210 ل.س');
      expect(valueOf(tester, 'ننقل التعويض لصاحبه'), contains('50'));
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      expect(app.its.balance, 312_00 - 50_00 - 16_00);
      await press(tester, 'أكمل العمل');
      await settle(tester, 800);
      await press(tester, 'رحلاتي');
      // What belongs to somebody else is not what this captain received today.
      expect(screen(tester), isNot(contains('210')));
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(valueOf(tester, 'تعويض لكابتن آخر'), contains('50'));
      expect(valueOf(tester, 'ننقل التعويض لصاحبه'), contains('50'));
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      await app.back();
      await toBalance(tester);
      expect(screen(tester), contains('تعويض نقلناه إلى كابتن آخر'));
    });

    testWidgets('AC-8 one that is his own stays with him, and nothing is moved', (tester) async {
      final app = await opened(tester, having: (world) => world.own = 50_00);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      expect(says(tester, '210'), isTrue);
      expect(screen(tester), contains('منها 50 ل.س تعويضك من رحلة سابقة'));
      // The same sum as after the ride.
      expect(screen(tester), contains('يبقى لك 194'));
      await app.drive();
      expect(valueOf(tester, 'تعويضك من رحلة سابقة'), contains('50'));
      expect(screen(tester), isNot(contains('ننقل التعويض')));
      expect(valueOf(tester, 'يبقى لك'), '194 ل.س');
      await press(tester, 'استلمت 210 ل.س');
      await settle(tester, 2500);
      expect(valueOf(tester, 'بقي لك'), '194 ل.س');
      expect(app.its.balance, 312_00 - 16_00);
    });

    testWidgets(
      'AC-9 only the price was paid: one press, nothing leaves the balance, and nothing is missing',
      (tester) async {
        final app = await opened(tester, having: (world) => world.others = 50_00);
        await app.goToWork();
        await app.getOrder(160_00, cutOf(160_00));
        await app.drive();
        await press(tester, 'استلمت مبلغًا آخر');
        expect(screen(tester), contains('يبقى التعويض على خالد، ولا ينقص رصيدك بسببه'));
        await press(tester, 'السعر فقط، 160 ل.س');
        await settle(tester, 2500);
        expect(app.its.bodyOf(app.its.to(_finish).single)['received'], 160_00);
        expect(valueOf(tester, 'بقي لك'), '144 ل.س');
        expect(screen(tester), isNot(contains('لم يدفع كاملًا')));
        expect(app.its.balance, 312_00 - 16_00);
      },
    );

    testWidgets('AC-9 another amount is typed as before, and too little is compared with the price alone', (
      tester,
    ) async {
      final app = await opened(tester, having: (world) => world.others = 50_00);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      await app.drive();
      await press(tester, 'استلمت مبلغًا آخر');
      await press(tester, 'مبلغ غير ذلك');
      await typeKeys(tester, '100');
      await press(tester, 'سجّل 100 ل.س');
      await settle(tester, 2500);
      expect(app.its.bodyOf(app.its.to(_finish).single)['received'], 100_00);
      expect(app.its.balance, 312_00 - 16_00);
      expect(screen(tester), isNot(contains('110 ل.س')));
    });

    testWidgets('AC-10 with a discount of 100 the cash is 110, and both parts find their way', (
      tester,
    ) async {
      final app = await opened(
        tester,
        having: (world) => world
          ..others = 50_00
          ..gift = 100_00,
      );
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      expect(says(tester, '110'), isTrue, reason: screen(tester));
      await app.drive();
      expect(says(tester, '110'), isTrue);
      expect(valueOf(tester, 'خصم الزبون، إلى رصيدك'), contains('100'));
      expect(valueOf(tester, 'ننقل التعويض لصاحبه'), contains('50'));
      expect(valueOf(tester, 'يبقى لك'), '144 ل.س');
      await press(tester, 'استلمت 110 ل.س');
      await settle(tester, 2500);
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      expect(app.its.balance, 312_00 + 100_00 - 50_00 - 16_00);
    });

    testWidgets('a plain ride has none of these words', (tester) async {
      final app = await opened(tester);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      await app.drive();
      for (final row in _rowsInHand.skip(1)) {
        expect(screen(tester), isNot(contains(row)));
      }
      expect(valueOf(tester, 'يبقى لك'), '144 ل.س');
      await press(tester, 'استلمت مبلغًا آخر');
      expect(screen(tester), contains('اكتب المبلغ أولًا'));
    });
  });

  group('his own money', () {
    testWidgets('AC-8 home and the account say that it is recorded, and then that it came', (tester) async {
      final app = await opened(tester);
      final one = app.its.owe(ago: const Duration(hours: 2));
      await app.goToWork();
      await press(tester, 'تعويض 50 ل.س مسجّل لك');
      await settle(tester, 600);
      expect(screen(tester), contains('تعويضات لم تُدفع بعد'));
      expect(screen(tester), contains('خالد، رحلة N-1061'));
      expect(screen(tester), contains('يدخل رصيدك حين يدفعه'));
      await app.back();
      app.its.paysOff(one);
      await settle(tester, 1500);
      expect(shows('تعويض 50 ل.س مسجّل لك'), findsNothing);
      await press(tester, 'وصلك تعويض 50 ل.س');
      await settle(tester, 600);
      expect(screen(tester), contains('تعويض رحلة أُلغيت'));
      expect(screen(tester), isNot(contains('تعويضات لم تُدفع بعد')));
      expect(app.its.requested('POST penalties/ID/read'), hasLength(1));
      await app.back();
      expect(shows('وصلك تعويض 50 ل.س'), findsNothing);
    });

    testWidgets('AC-12 the customer objects: he is asked once, and answers with a word', (tester) async {
      final app = await opened(tester);
      final one = app.its.owe(why: 'no_show');
      app.its.objectTo(one, 'وقف في مكان آخر');
      await app.goToWork();
      expect(screen(tester), contains('خالد يعترض على تعويضك'));
      expect(screen(tester), isNot(contains('وقف في مكان آخر')));
      app.its.askCaptain(one);
      await settle(tester, 1500);
      await press(tester, _asked);
      expect(screen(tester), isNot(contains('وقف في مكان آخر')));
      await tester.enterText(find.byType(EditableText).last, 'وقفت أمام الباب واتصلت مرتين');
      await settle(tester, 300);
      await press(tester, 'أرسل جوابي');
      expect(app.its.lastBody(_answer), {'words': 'وقفت أمام الباب واتصلت مرتين'});
      expect(screen(tester), contains('وصل جوابك'));
      await press(tester, 'تمام');
      expect(shows(_asked), findsNothing);
      expect(shows('خالد يعترض على تعويضك'), findsOneWidget);
    });

    for (final isWaived in [true, false]) {
      testWidgets('AC-12 he reads our reason as it was written (${isWaived ? 'waived' : 'kept'})', (
        tester,
      ) async {
        const reason = 'كان المكان على الخريطة بعيدًا عن الصحيح.';
        final app = await opened(tester);
        final one = app.its.owe();
        app.its.objectTo(one, 'لم يكن يتحرك نحوي');
        await app.goToWork();
        app.its.decideOn(one, reason, isWaived: isWaived);
        await settle(tester, 1500);
        final page = screen(tester);
        expect(page, contains(isWaived ? 'لن يصلك تعويض رحلة N-1061' : 'بقي تعويض رحلة N-1061 لك'));
        expect(page, contains(reason));
        if (isWaived) expect(page, contains('لم نخصم منك شيئًا.'));
        await press(tester, 'فهمت');
        await settle(tester, 1500);
        expect(screen(tester), isNot(contains(reason)));
        expect(app.its.requested('POST penalties/ID/read'), hasLength(1));
        expect(shows('تعويض 50 ل.س مسجّل لك'), isWaived ? findsNothing : findsOneWidget);
      });
    }

    testWidgets('AC-14 what our team waived without an objection says why', (tester) async {
      final app = await opened(tester);
      final one = app.its.owe();
      await app.goToWork();
      app.its.waive(one, 'كانت الخريطة خاطئة.');
      await settle(tester, 1500);
      expect(screen(tester), contains('لن يصلك تعويض رحلة N-1061'));
      expect(screen(tester), contains('كانت الخريطة خاطئة. لم نخصم منك شيئًا.'));
    });

    testWidgets('AC-16 whoever deletes the account reads what is lost with it', (tester) async {
      final world = CaptainLeaving()
        ..leaving = {
          'blocked': null,
          ...nothingLost,
          ...{'refund': 0, 'penalties': 100_00},
        };
      await openBooks(tester, world: world);
      await press(tester, 'حسابي');
      await press(tester, 'احذف حسابي');
      await settle(tester, 1000);
      expect(screen(tester), contains('تعويضاتك التي لم تُدفع تضيع، وهي 100 ل.س.'));
    });
  });

  group('every state', () {
    final states =
        <
          String,
          Future<void> Function(
            WidgetTester tester,
            Future<Working> Function([void Function(CaptainPenalties)?]) open,
          )
        >{
          'an order with the money of another captain': (tester, open) async {
            final app = await open((world) => world.others = 50_00);
            await app.goToWork();
            await app.getOrder(160_00, cutOf(160_00));
            await complete(tester, 'offer');
            await press(tester, 'أقبل الرحلة');
            await settle(tester, 1200);
            await complete(tester, 'go');
            await app.atHisDoor();
            await complete(tester, 'wait-free');
            await app.passes(const Duration(minutes: 9));
            await complete(tester, 'wait-costs');
            app.its.costs = cutOf(180_00);
            await typeCode(tester, app.its.code);
            await complete(tester, 'riding');
            await app.toTheCash();
            await complete(tester, 'cash');
            await press(tester, 'استلمت مبلغًا آخر');
            await complete(tester, 'cash-other');
            // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
            await tester.binding.handlePopRoute();
            await settle(tester, 600);
            await press(tester, 'استلمت 230 ل.س');
            await settle(tester, 4000);
            await complete(tester, 'done');
            await press(tester, 'أكمل العمل');
            await settle(tester, 800);
            await press(tester, 'رحلاتي');
            await press(tester, 'مستشفى الحكمة التخصصي');
            await complete(tester, 'ride-afterwards');
          },
          'an order with everything': (tester, open) async {
            final app = await open(
              (world) => world
                ..others = 50_00
                ..own = 50_00
                ..gift = 100_00,
            );
            await app.goToWork();
            await app.getOrder(160_00, cutOf(160_00));
            await complete(tester, 'all-offer');
            await app.drive();
            await complete(tester, 'all-cash');
          },
          'late': (tester, open) async {
            final app = await open();
            await app.toKhaled();
            await app.passes(const Duration(minutes: 11));
            await complete(tester, 'go-late');
            app.its.cancelled(why: 'late');
            await settle(tester, 2500);
            await complete(tester, 'end-late');
          },
          'he cancels': (tester, open) async {
            final app = await open();
            await app.toKhaled();
            await app.passes(const Duration(minutes: 3));
            app.its.cancelled(isPaid: true);
            await settle(tester, 2500);
            await complete(tester, 'end-cancelled');
            await press(tester, 'أكمل العمل');
            await settle(tester, 1000);
            await complete(tester, 'home-recorded');
            await press(tester, 'تعويض 50 ل.س مسجّل لك');
            await settle(tester, 1000);
            await complete(tester, 'money');
          },
          'nobody came': (tester, open) async {
            final app = await open();
            await app.toKhaled();
            await app.atHisDoor();
            await press(tester, 'خالد لم يأتِ');
            await complete(tester, 'noshow-early');
            await press(tester, 'أنتظر');
            app.its.calls = 2;
            await app.passes(const Duration(minutes: 7));
            await press(tester, 'لم يأتِ، أذهب');
            await complete(tester, 'noshow-sheet');
            await press(tester, 'لم يأتِ، أذهب');
            await settle(tester, 2500);
            await complete(tester, 'end-noshow');
          },
          'without internet': (tester, open) async {
            final app = await open();
            await app.toKhaled();
            app.its.cut();
            await app.atHisDoor();
            await settle(tester, 20_000);
            await complete(tester, 'wait-offline');
            await settle(tester, 300_000);
            await press(tester, 'لم يأتِ، أذهب');
            await complete(tester, 'noshow-offline-sheet');
            await press(tester, 'لم يأتِ، أذهب');
            await settle(tester, 2500);
            await complete(tester, 'end-noshow-offline');
          },
          'his money at home': (tester, open) async {
            final app = await open();
            final one = app.its.owe();
            app.its.objectTo(one, 'لم يكن يتحرك نحوي');
            await app.goToWork();
            await complete(tester, 'home-objected');
            app.its.askCaptain(one);
            await settle(tester, 1500);
            await complete(tester, 'home-asked');
            await press(tester, _asked);
            await complete(tester, 'ask');
            await app.back();
            app.its.decideOn(one, 'كان المكان على الخريطة بعيدًا عن الصحيح.', isWaived: true);
            await settle(tester, 1500);
            await complete(tester, 'home-off');
            await press(tester, 'فهمت');
            app.its.paysOff(app.its.owe(ride: 'N-1070'));
            await settle(tester, 2500);
            await complete(tester, 'home-got');
            await press(tester, 'وصلك تعويض 50 ل.س');
            await settle(tester, 1000);
            await complete(tester, 'money-got');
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
