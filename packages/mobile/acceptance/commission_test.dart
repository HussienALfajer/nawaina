// S-021: what a captain reads of the commission: before the ride, after it, in «رصيدي» and in «دخلي», when the balance
// runs out, and without internet.
import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'commission_world.dart';
import 'customer_test.dart' show complete;
import 'customer_world.dart' show keptOnThePhone;

const _hospital = 'مستشفى الحكمة التخصصي';
const _paused = 'توقفت الطلبات';
const _howTo = 'كيف أشحن؟';
const _waiting = 'تنتظر الطلب التالي';
const _earningsFailed = 'لم نستطع فتح دخلك. كل رحلاتك محفوظة.';

/// The lines of a ride whose commission is what the rate says.
final _tenPercent = cutOf(150_00);

Future<Working> openBooks(
  WidgetTester tester, {
  CommissionWorld? world,
  Working? again,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) => openWorking(
  tester,
  world: world ?? CommissionWorld(),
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

Future<void> toEarnings(WidgetTester tester) async {
  await press(tester, 'حسابي');
  await press(tester, 'دخلي');
  await settle(tester, 600);
}

/// Tuesday the 29th of December 2026 with two rides, the Monday before it, its week and its month.
CommissionWorld withEarnings({bool isFree = false, CommissionWorld? into}) {
  Json its(int price, [int? amount, String? limit, int? left]) =>
      cutOf(price, isFree: isFree, amount: amount, limit: limit, left: left);
  final world = into ?? (isFree ? CommissionWorld.free(until: firstOfApril) : CommissionWorld());
  int sum(int commission) => isFree ? 0 : commission;
  world.earnings.addAll({
    'day': earningsOf('day', '2026-12-29', '2026-12-29', earlier: '2026-12-28', [
      earned('2026-12-29', 'سوق الخضار', '16:20', 150_00, its(150_00, 8_00, 'day', 8_00)),
      earned('2026-12-29', 'المركز الثقافي', '09:15', 120_00, its(120_00)),
    ]),
    'day 2026-12-28': earningsOf(
      'day',
      '2026-12-28',
      '2026-12-28',
      earlier: '2026-12-27',
      later: '2026-12-29',
      [earned('2026-12-28', 'مول اعزاز', '14:05', 300_00, its(300_00))],
    ),
    'week': earningsOf('week', '2026-12-26', '2027-01-01', earlier: '2026-12-25', [
      earnedIn('2026-12-29', '2026-12-29', 2, 270_00, sum(20_00), isFree: isFree),
      earnedIn('2026-12-28', '2026-12-28', 1, 300_00, sum(30_00), isFree: isFree),
    ]),
    'month': earningsOf('month', '2026-12-01', '2026-12-31', [
      earnedIn('2026-12-26', '2026-12-31', 3, 570_00, sum(50_00), isFree: isFree),
      earnedIn('2026-12-12', '2026-12-18', 11, 1430_00, sum(143_00), isFree: isFree),
    ]),
  });
  return world;
}

void main() {
  setUpAll(loadFont);

  group('the offer', () {
    for (final (name, cut, words) in [
      ('10% of 150', _tenPercent, 'يبقى لك 135 بعد عمولتنا 15'),
      ('the cap of a ride', cutOf(1200_00, amount: 100_00, limit: 'ride', cap: 100_00), 'يبقى لك 1,100'),
      ('what is left of the day', cutOf(150_00, amount: 8_00, limit: 'day', left: 8_00), 'يبقى لك 142'),
      ('the day is full', cutOf(150_00, amount: 0, limit: 'day', left: 0), 'كلها لك. اكتملت عمولة اليوم'),
      ('the month is full', cutOf(150_00, amount: 0, limit: 'month', left: 0), 'كلها لك. اكتملت عمولة الشهر'),
      ('free without an end', cutOf(150_00, isFree: true), 'كلها لك. مجاني الآن'),
    ]) {
      testWidgets('AC-1 before he accepts he reads what stays with him: $name', (tester) async {
        final app = await openBooks(tester);
        await app.goToWork();
        await app.getOrder(name == 'the cap of a ride' ? 1200_00 : 150_00, cut);
        expect(screen(tester), contains(words));
        expect(shows('أقبل الرحلة').hitTestable(), findsOneWidget);
        expect(shows('أقبل الرحلة').evaluate(), hasLength(1));
      });
    }

    testWidgets('AC-6 free with an end says until when', (tester) async {
      final app = await openBooks(tester, world: CommissionWorld.free(until: firstOfApril));
      await app.goToWork();
      await app.getOrder(150_00, cutOf(150_00, isFree: true));
      expect(screen(tester), contains('كلها لك. مجاني حتى 31 آذار'));
    });

    testWidgets('AC-2 another destination shows what is taken for the new price', (tester) async {
      final app = await openBooks(tester);
      await app.goToWork();
      await app.getOrder(150_00, _tenPercent);
      await press(tester, 'أقبل الرحلة');
      await settle(tester, 1200);
      app.books
        ..costs = cutOf(260_00)
        ..changeDestination(market, 260_00);
      await settle(tester, 1200);
      expect(screen(tester), contains('السعر الجديد 260 ل.س'));
      expect(screen(tester), contains('يبقى لك 234 بعد عمولتنا 26'));
    });
  });

  group('the receipt', () {
    testWidgets('AC-2 it shows what the offer showed, and the balance after it', (tester) async {
      final app = await openBooks(tester);
      await app.goToWork();
      await app.finish(150_00, _tenPercent);
      expect(valueOf(tester, 'إلى'), _hospital);
      expect(valueOf(tester, 'استلمت'), '150 ل.س');
      expect(valueOf(tester, 'عمولتنا'), '-15 ل.س');
      expect(valueOf(tester, 'بقي لك'), '135 ل.س');
      expect(valueOf(tester, 'رصيدك الآن'), '233 ل.س');
      expect(shows('السعر المقفل'), findsNothing);
    });

    testWidgets('AC-1 the last pounds of the day', (tester) async {
      final app = await openBooks(tester);
      await app.goToWork();
      await app.finish(150_00, cutOf(150_00, amount: 8_00, limit: 'day', cap: 200_00, left: 8_00));
      expect(valueOf(tester, 'عمولتنا'), '-8 ل.س');
      expect(valueOf(tester, 'بقي لك'), '142 ل.س');
      expect(screen(tester), contains('اكتملت عمولة اليوم'));
      expect(screen(tester), contains('بقي 8 ل.س حتى الحد، فأخذناها فقط. رحلاتك حتى الغد كلها لك.'));
    });

    for (final (limit, cap, words) in [
      ('day', 200_00, 'أخذنا منك 200 ل.س اليوم، ولا نأخذ أكثر حتى الغد.'),
      ('month', 3750_00, 'أخذنا منك 3,750 ل.س هذا الشهر، ولا نأخذ أكثر حتى الشهر القادم.'),
    ]) {
      testWidgets('AC-1 nothing more is taken this $limit', (tester) async {
        final app = await openBooks(tester);
        await app.goToWork();
        await app.finish(150_00, cutOf(150_00, amount: 0, limit: limit, cap: cap, left: 0));
        expect(valueOf(tester, 'عمولتنا'), '0، اكتمل الحد');
        expect(valueOf(tester, 'بقي لك'), '150 ل.س');
        expect(valueOf(tester, 'رصيدك الآن'), '248 ل.س');
        expect(screen(tester), contains('لا عمولة على هذه الرحلة'));
        expect(screen(tester), contains(words));
      });
    }

    testWidgets('AC-6 a free ride says what it would have cost, and no balance', (tester) async {
      final app = await openBooks(tester, world: CommissionWorld.free());
      await app.goToWork();
      await app.finish(150_00, cutOf(150_00, isFree: true));
      expect(valueOf(tester, 'عمولتنا'), '0، لأنها مجانية');
      expect(valueOf(tester, 'بقي لك'), '150 ل.س');
      expect(valueOf(tester, 'كانت العمولة ستكون'), '15 ل.س');
      expect(shows('رصيدك الآن'), findsNothing);
      expect(shows('لا عمولة على هذه الرحلة'), findsNothing);
    });

    testWidgets('AC-12 without internet commission and balance come later, and then they stand there', (
      tester,
    ) async {
      final app = await openBooks(tester);
      await app.goToWork();
      await app.finish(150_00, _tenPercent, isCut: true);
      expect(valueOf(tester, 'استلمت'), '150 ل.س');
      expect(screen(tester), contains('عمولتنا ورصيدك يظهران حين يعود الإنترنت.'));
      expect(shows('عمولتنا'), findsNothing);
      expect(shows('رصيدك الآن'), findsNothing);
      app.books.restore();
      await until(tester, 'the commission', () => shows('عمولتنا').evaluate().isNotEmpty);
      await until(tester, 'the balance', () => screen(tester).contains('233 ل.س'));
      expect(valueOf(tester, 'عمولتنا'), '-15 ل.س');
      expect(valueOf(tester, 'رصيدك الآن'), '233 ل.س');
      expect(screen(tester), isNot(contains('يظهران حين يعود الإنترنت')));
      expect(app.books.lines.where((line) => line['kind'] == 'commission'), hasLength(1));
    });

    testWidgets('AC-12 the answer to the end takes 5 seconds: no balance of before stands there', (
      tester,
    ) async {
      final app = await openBooks(tester);
      await app.goToWork();
      await app.getOrder(150_00, _tenPercent);
      await app.drive();
      app.books.slow['POST captain/rides/ID/finish'] = const Duration(seconds: 5);
      await press(tester, 'استلمت 150 ل.س');
      for (var passed = 0; passed < 7000; passed += 200) {
        await settle(tester, 200);
        if (shows('رصيدك الآن').evaluate().isNotEmpty) {
          expect(valueOf(tester, 'رصيدك الآن'), isNot('248 ل.س'));
        }
      }
      expect(valueOf(tester, 'رصيدك الآن'), '233 ل.س');
    });
  });

  group('the balance runs out', () {
    testWidgets('AC-8 at −200 no order comes and he reads why; after a top-up of 10 he waits again', (
      tester,
    ) async {
      final app = await openBooks(
        tester,
        world: CommissionWorld(balance: -199_00, state: 'belowZero', covers: 0),
      );
      await app.goToWork();
      expect(screen(tester), contains(_waiting));
      app.books.stands(-200_00, 'paused', 0);
      await seen(tester, _paused);
      expect(screen(tester), contains('وصل رصيدك إلى -200 ل.س. اشحن أي مبلغ وتعود فورًا.'));
      expect(screen(tester), contains('الطلبات متوقفة'));
      expect(screen(tester), isNot(contains(_waiting)));
      await press(tester, _howTo);
      await settle(tester, 600);
      expect(shows(shop), findsOneWidget);
      await pressNamed(tester, 'أغلق');
      app.books.stands(-190_00, 'belowZero', 0);
      await seen(tester, _waiting);
      expect(shows(_paused), findsNothing);
    });

    testWidgets('AC-8 an open offer and a running ride are never stopped', (tester) async {
      final app = await openBooks(tester);
      await app.goToWork();
      await app.getOrder(150_00, _tenPercent);
      app.books.stands(-200_00, 'paused', 0);
      await settle(tester, 1000);
      expect(shows('أقبل الرحلة'), findsOneWidget);
      await app.drive();
      expect(screen(tester), contains('استلم من خالد'));
      await press(tester, 'استلمت 150 ل.س');
      await settle(tester, 2500);
      await press(tester, 'أكمل العمل');
      await settle(tester, 800);
      expect(screen(tester), contains(_paused));
    });

    testWidgets('AC-8 off work he reads it before he begins', (tester) async {
      final app = await openBooks(
        tester,
        world: CommissionWorld(balance: -200_00, state: 'paused', covers: 0),
      );
      expect(screen(tester), contains(_paused));
      expect(screen(tester), contains('وصل رصيدك إلى -200 ل.س. اشحن أي مبلغ لتبدأ العمل.'));
      expect(shows('ابدأ العمل'), findsNothing);
      expect(shows(_howTo), findsOneWidget);
      app.books
        ..balance = -190_00
        ..standing = {...app.books.standing, 'state': 'belowZero'};
      await seen(tester, 'ابدأ العمل');
    });

    for (final (balance, state, covers, atWork, inBalance) in [
      (28_00, 'low', 2, 'رصيدك يكفي نحو رحلتين.', 'يكفي نحو رحلتين. اشحن قريبًا.'),
      (14_00, 'low', 1, 'رصيدك يكفي نحو رحلة واحدة.', 'يكفي نحو رحلة واحدة. اشحن قريبًا.'),
      (5_00, 'low', 0, 'رصيدك لا يكفي رحلة كاملة.', 'لا يكفي رحلة كاملة. اشحن قريبًا.'),
      (-1_00, 'belowZero', 0, 'رصيدك تحت الصفر. تصلك الطلبات حتى -200 ل.س.', 'تصلك الطلبات حتى -200 ل.س'),
      (-200_00, 'paused', 0, _paused, 'توقفت الطلبات. اشحن لتعود.'),
    ]) {
      testWidgets('AC-9 ${balance ~/ 100} SYP is said at work and in «رصيدي»', (tester) async {
        final app = await openBooks(tester, world: CommissionWorld());
        await app.goToWork();
        expect(shows(_howTo), findsNothing);
        app.books.stands(balance, state, covers);
        await seen(tester, atWork);
        await press(tester, _howTo);
        await settle(tester, 600);
        expect(shows(shop), findsOneWidget);
        await pressNamed(tester, 'أغلق');
        await toBalance(tester);
        expect(screen(tester), contains(inBalance));
      });
    }

    testWidgets('AC-9 with enough nobody is warned, and he reads how long it lasts', (tester) async {
      final app = await openBooks(tester);
      await app.goToWork();
      expect(screen(tester), isNot(contains('رصيدك يكفي')));
      await toBalance(tester);
      expect(screen(tester), contains('يكفي نحو 17 رحلة'));
      await app.back();
      expect(screen(tester), contains('248 ل.س، يكفي نحو 17 رحلة'));
    });
  });

  group('«رصيدي»', () {
    testWidgets('AC-1 how much of the day and of the month is taken, and that it ends there', (tester) async {
      final app = await openBooks(tester);
      await toBalance(tester);
      expect(valueOf(tester, 'عمولة اليوم'), '52 من 200 ل.س');
      expect(valueOf(tester, 'عمولة هذا الشهر'), '1,180 من 3,750 ل.س');
      expect(screen(tester), contains('حين تصل إلى الحد لا نأخذ منك أكثر.'));
      app.books.caps = {
        ...app.books.caps,
        'day': {'taken': 200_00, 'cap': 200_00},
      };
      app.books.stands(100_00, 'enough', 7);
      await seen(tester, 'اكتملت عمولة اليوم. رحلاتك حتى الغد كلها لك.');
    });

    testWidgets('INV-4 a line opens with everything that he needs to work it out', (tester) async {
      final world = CommissionWorld(balance: 100_00)
        ..addRide('سوق الخضار', 150_00, cutOf(150_00, amount: 8_00, limit: 'day', cap: 200_00, left: 8_00));
      await openBooks(tester, world: world);
      await toBalance(tester);
      expect(screen(tester), contains('عمولة 10% من 150'));
      await press(tester, 'سوق الخضار');
      await settle(tester, 600);
      expect(valueOf(tester, 'سعر الرحلة'), '150 ل.س');
      expect(valueOf(tester, 'عمولتنا 10%'), '15 ل.س');
      expect(valueOf(tester, 'بقي حتى حد اليوم'), '8 ل.س');
      expect(valueOf(tester, 'خُصم من رصيدك'), '-8 ل.س');
      expect(valueOf(tester, 'رصيدك بعدها'), '100 ل.س');
      await press(tester, 'لا أفهم هذا الخصم، أسألكم');
      await settle(tester, 600);
      expect(screen(tester), contains('كيف نساعدك؟'));
    });

    testWidgets('INV-4 the cap of a ride, and a rate with a half', (tester) async {
      final world = CommissionWorld(
        balance: 100_00,
      )..addRide('قرية سجو', 1200_00, cutOf(1200_00, rate: 1250, amount: 100_00, limit: 'ride', cap: 100_00));
      await openBooks(tester, world: world);
      await toBalance(tester);
      await press(tester, 'قرية سجو');
      await settle(tester, 600);
      expect(valueOf(tester, 'عمولتنا 12.5%'), '150 ل.س');
      expect(valueOf(tester, 'أعلى خصم للرحلة'), '100 ل.س');
      expect(valueOf(tester, 'خُصم من رصيدك'), '-100 ل.س');
    });

    testWidgets('AC-6 free with an end: until when, what it would have been, and what comes', (tester) async {
      final world = CommissionWorld.free(until: firstOfApril)
        ..free = {'rides': 86, 'wouldBe': 1180_00}
        ..announced = [
          {'from': firstOfApril, 'isFree': false, 'terms': usualTerms},
        ];
      await openBooks(tester, world: world);
      await toBalance(tester);
      final words = screen(tester);
      for (final part in [
        'لا نأخذ منك شيئًا',
        'حتى 31 آذار',
        'كل ما يدفعه الزبون لك.',
        'لو كانت العمولة تعمل',
        'نكتبها لك من الآن حتى تعرف ما ينتظرك.',
        'ماذا يتغير في 1 نيسان؟',
        'لا تحتاج إلى الشحن الآن. وبعدها تعمل كالعادة حتى ينزل رصيدك إلى -200 ل.س، ثم تشحن.',
      ]) {
        expect(words, contains(part));
      }
      expect(valueOf(tester, 'رحلاتك هذا الشهر'), '86 رحلة');
      expect(valueOf(tester, 'كنا أخذنا منك'), '1,180 ل.س');
      expect(valueOf(tester, 'عمولتنا من كل رحلة'), '10%');
      expect(valueOf(tester, 'رحلة بـ 150 ل.س'), 'نأخذ 15');
      expect(valueOf(tester, 'أعلى ما نأخذه في اليوم'), '200 ل.س');
      expect(words, isNot(contains('رصيدك محفوظ')));
      expect(shows(_howTo), findsNothing);
      expect(shows('عمولة اليوم'), findsNothing);
    });

    testWidgets('AC-6 free without an end promises to say it, and a balance is still his', (tester) async {
      final world = CommissionWorld.free(balance: 300_00)..free = {'rides': 0, 'wouldBe': 0};
      await openBooks(tester, world: world);
      expect(screen(tester), contains('مجاني الآن'));
      await toBalance(tester);
      expect(screen(tester), contains('بعدها نأخذ 10% من كل رحلة، ونخبرك بالموعد هنا.'));
      expect(screen(tester), contains('ماذا يتغير بعدها؟'));
      expect(valueOf(tester, 'رصيدك محفوظ'), '300 ل.س');
    });

    testWidgets('AC-7 announced terms stand there with old and new until they are taken back', (
      tester,
    ) async {
      const words =
          'من 1 نيسان: عمولة الرحلة 12% بدل 10%، أعلى خصم لليوم 250 ل.س بدل 200 ل.س. رحلاتك قبل ذلك تبقى على القديم.';
      final world = CommissionWorld()
        ..announced = [
          {
            ...{'from': firstOfApril, 'isFree': false},
            'terms': {...usualTerms, 'rate': 1200, 'capDay': 250_00},
          },
        ];
      final app = await openBooks(tester, world: world);
      await toBalance(tester);
      expect(screen(tester), contains(words));
      await app.back();
      world.announced = [];
      await press(tester, 'رصيدي');
      await settle(tester, 600);
      expect(screen(tester), isNot(contains('رحلاتك قبل ذلك')));
    });

    testWidgets(
      'AC-7 what is announced during the free period is said with old and new, for the day it ends',
      (tester) async {
        final world = CommissionWorld.free(until: firstOfApril)
          ..announced = [
            // As the server writes it: first the rate that is only written down, then the end.
            for (final (from, isFree) in [('2027-01-05T21:00:00.000Z', true), (firstOfApril, false)])
              {
                ...{'from': from, 'isFree': isFree},
                'terms': {...usualTerms, 'rate': 1500, 'capMonth': 4000_00},
              },
          ];
        await openBooks(tester, world: world);
        await toBalance(tester);
        expect(
          screen(tester),
          contains('من 1 نيسان: عمولة الرحلة 15% بدل 10%، أعلى خصم للشهر 4,000 ل.س بدل 3,750 ل.س.'),
        );
        expect(screen(tester), isNot(contains('6 كانون الثاني')));
        expect(valueOf(tester, 'عمولتنا من كل رحلة'), '15%');
      },
    );

    testWidgets('AC-7 of two announcements the second is compared with the first', (tester) async {
      final world = CommissionWorld.free(until: firstOfApril)
        ..announced = [
          {'from': firstOfApril, 'isFree': false, 'terms': usualTerms},
          {
            ...{'from': '2027-04-30T21:00:00.000Z', 'isFree': false},
            'terms': {...usualTerms, 'rate': 1500},
          },
        ];
      await openBooks(tester, world: world);
      await toBalance(tester);
      expect(screen(tester), contains('من 1 أيار: عمولة الرحلة 15% بدل 10%.'));
      expect(screen(tester), isNot(contains('من 1 نيسان:')));
      expect(valueOf(tester, 'عمولتنا من كل رحلة'), '10%');
    });

    testWidgets('AC-7 AC-8 whoever is paused reads that before what is announced', (tester) async {
      final world = CommissionWorld(balance: -200_00, state: 'paused', covers: 0)
        ..announced = [
          {
            ...{'from': firstOfApril, 'isFree': false},
            'terms': {...usualTerms, 'rate': 1200},
          },
        ];
      await openBooks(tester, world: world);
      await toBalance(tester);
      final words = screen(tester);
      expect(words, contains('من 1 نيسان: عمولة الرحلة 12% بدل 10%'));
      expect(words.indexOf('توقفت الطلبات. اشحن لتعود.'), isNonNegative);
      expect(words.indexOf('توقفت الطلبات. اشحن لتعود.'), lessThan(words.indexOf('من 1 نيسان')));
    });
  });

  group('«دخلي»', () {
    testWidgets('AC-10 a day ride by ride, and the day before it', (tester) async {
      await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      expect(screen(tester), contains('الثلاثاء 29 كانون الأول'));
      expect(says(tester, '250 ل.س'), isTrue);
      expect(screen(tester), contains('من رحلتين'));
      expect(valueOf(tester, 'استلمت من الزبائن'), '270 ل.س');
      expect(valueOf(tester, 'عمولتنا'), '-20 ل.س');
      expect(screen(tester), contains('رحلة برحلة'));
      expect(screen(tester), contains('16:20، استلمت 150، عمولتنا 8'));
      expect(screen(tester), contains('09:15، استلمت 120، عمولتنا 12'));
      expect(screen(tester), contains('لا نحسب هنا البنزين ومصاريف السيارة.'));
      await pressNamed(tester, 'السابق');
      await settle(tester, 600);
      expect(screen(tester), contains('الاثنين 28 كانون الأول'));
      expect(says(tester, '270 ل.س'), isTrue);
      expect(screen(tester), contains('من رحلة واحدة'));
      await pressNamed(tester, 'التالي');
      await settle(tester, 600);
      expect(screen(tester), contains('الثلاثاء 29 كانون الأول'));
    });

    testWidgets('AC-10 a week from Saturday, and a month with its first ride', (tester) async {
      await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      await press(tester, 'أسبوع');
      await settle(tester, 600);
      expect(screen(tester), contains('26 كانون الأول إلى 1 كانون الثاني'));
      expect(says(tester, '520 ل.س'), isTrue);
      expect(screen(tester), contains('يومًا بيوم'));
      expect(shows('الثلاثاء 29'), findsOneWidget);
      expect(screen(tester), contains('استلمت 270، عمولتنا 20'));
      await press(tester, 'شهر');
      await settle(tester, 600);
      expect(screen(tester), contains('كانون الأول 2026'));
      expect(says(tester, '1,807 ل.س'), isTrue);
      expect(screen(tester), contains('من 14 رحلة'));
      expect(screen(tester), contains('أسبوعًا بأسبوع'));
      expect(shows('12 إلى 18 كانون الأول'), findsOneWidget);
      expect(screen(tester), contains('أول رحلة لك مع نوينا كانت في 12 كانون الأول.'));
    });

    testWidgets('AC-10 a ride opens with its calculation', (tester) async {
      await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      await press(tester, 'سوق الخضار');
      await settle(tester, 600);
      expect(valueOf(tester, 'سعر الرحلة'), '150 ل.س');
      expect(valueOf(tester, 'بقي حتى حد اليوم'), '8 ل.س');
      expect(valueOf(tester, 'خُصم من رصيدك'), '-8 ل.س');
    });

    testWidgets('AC-6 while it is free nothing is taken', (tester) async {
      await openBooks(tester, world: withEarnings(isFree: true));
      await toEarnings(tester);
      expect(valueOf(tester, 'عمولتنا'), '0، لأنها مجانية');
      expect(says(tester, '270 ل.س'), isTrue);
      expect(screen(tester), isNot(contains('بلا عمولة')));
    });

    testWidgets('AC-10 a day without a ride says so', (tester) async {
      final world = withEarnings();
      world.earnings['day'] = earningsOf('day', '2026-12-29', '2026-12-29', [], earlier: '2026-12-28');
      await openBooks(tester, world: world);
      await toEarnings(tester);
      expect(screen(tester), contains('لا رحلات في هذا اليوم.'));
      expect(says(tester, '0 ل.س'), isTrue);
      expect(shows('رحلة برحلة'), findsNothing);
    });

    testWidgets('AC-10 an answer that takes 5 seconds: no sum of another day stands there meanwhile', (
      tester,
    ) async {
      final app = await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      app.books.holdsEarnings = Completer();
      await pressNamed(tester, 'السابق');
      await settle(tester, 5000);
      expect(says(tester, '250 ل.س'), isFalse);
      expect(screen(tester), isNot(contains('سوق الخضار')));
      app.books.holdsEarnings!.complete();
      app.books.holdsEarnings = null;
      await seen(tester, 'مول اعزاز');
      expect(says(tester, '270 ل.س'), isTrue);
    });

    testWidgets('AC-10 whoever chooses another before the answer came sees the last choice', (tester) async {
      final app = await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      app.books.slow['GET captain/earnings'] = const Duration(seconds: 4);
      await press(tester, 'أسبوع');
      app.books.slow.clear();
      await press(tester, 'شهر');
      await settle(tester, 6000);
      expect(screen(tester), contains('كانون الأول 2026'));
      expect(says(tester, '1,807 ل.س'), isTrue);
    });

    testWidgets('AC-10 it fails, and he asks again', (tester) async {
      final app = await openBooks(tester, world: withEarnings());
      app.books.refusals['GET captain/earnings'] = (500, {'code': 'internal_error'});
      await toEarnings(tester);
      expect(screen(tester), contains(_earningsFailed));
      app.books.refusals.clear();
      await press(tester, 'أعد المحاولة');
      await seen(tester, 'سوق الخضار');
      expect(screen(tester), isNot(contains(_earningsFailed)));
      // What came before stays, and its time is said.
      await app.back();
      app.books.refusals['GET captain/earnings'] = (500, {'code': 'internal_error'});
      await press(tester, 'دخلي');
      await seen(tester, 'لم نستطع تحديث دخلك. هذا آخر ما وصل إلى هاتفك');
      expect(screen(tester), contains('سوق الخضار'));
      expect(screen(tester), isNot(contains(_earningsFailed)));
    });

    testWidgets('AC-14 without internet the last state with its time, also after the app was closed', (
      tester,
    ) async {
      final app = await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      await close(tester);
      app.books.cut();
      await openBooks(tester, again: app);
      await toEarnings(tester);
      expect(screen(tester), contains('سوق الخضار'));
      expect(says(tester, '250 ل.س'), isTrue);
      expect(screen(tester), contains('هذا آخر ما وصل إلى هاتفك'));
      // What this phone never saw is not invented.
      await press(tester, 'شهر');
      await settle(tester, 600);
      expect(screen(tester), contains('لم يصل هذا إلى هاتفك بعد. يظهر حين يعود الإنترنت.'));
      expect(says(tester, '250 ل.س'), isFalse);
      app.books.restore();
      await seen(tester, 'كانون الأول 2026');
      await until(tester, 'the sum of the month', () => says(tester, '1,807 ل.س'));
    });

    testWidgets('INV-12 whoever signs out leaves no earnings on the phone', (tester) async {
      final app = await openBooks(tester, world: withEarnings());
      await toEarnings(tester);
      // Not the name of a place: the public landmarks stay on the phone.
      final earned = RegExp(r'"destination\W+سوق الخضار');
      expect((await keptOnThePhone()).toString(), contains(earned));
      await app.back();
      await press(tester, 'تسجيل الخروج');
      await settle(tester, 600);
      await press(tester, 'تسجيل الخروج');
      await settle(tester, 2000);
      expect((await keptOnThePhone()).toString(), isNot(contains(earned)));
    });
  });

  testWidgets('AC-10 «رحلاتي» says what stayed today, opens «دخلي», and a ride shows its commission', (
    tester,
  ) async {
    final app = await openBooks(tester, world: withEarnings());
    await app.goToWork();
    await app.finish(150_00, _tenPercent);
    await press(tester, 'أكمل العمل');
    await settle(tester, 800);
    await press(tester, 'رحلاتي');
    await settle(tester, 1200);
    expect(screen(tester), contains('بقي لك اليوم'));
    expect(says(tester, '135 ل.س'), isTrue);
    await press(tester, _hospital);
    await settle(tester, 600);
    expect(valueOf(tester, 'استلمت'), '150 ل.س');
    expect(valueOf(tester, 'عمولتنا'), '-15 ل.س');
    expect(valueOf(tester, 'بقي لك'), '135 ل.س');
    await app.back();
    await press(tester, 'بقي لك اليوم');
    await settle(tester, 600);
    expect(screen(tester), contains('استلمت من الزبائن'));
  });

  testWidgets('AC-12 while the commission of a ride waits, nothing is said to have stayed today', (
    tester,
  ) async {
    final app = await openBooks(tester, world: withEarnings());
    // The digits roll, so they are read as a screen reader says them.
    String today() => tester
        .widgetList<Semantics>(find.byType(Semantics))
        .map((one) => plain(one.properties.label ?? ''))
        .lastWhere((label) => RegExp('^(استلمت|بقي لك) اليوم ').hasMatch(label));
    await app.goToWork();
    expect(today(), startsWith('بقي لك اليوم 0 ل.س، '));
    await app.finish(150_00, _tenPercent, isCut: true);
    await press(tester, 'أكمل العمل');
    await settle(tester, 800);
    // At work and in «رحلاتي»: what he has in his hand is known, and what stays of it is not.
    expect(today(), startsWith('استلمت اليوم 150 ل.س، '));
    await press(tester, 'رحلاتي');
    await settle(tester, 1200);
    expect(today(), startsWith('استلمت اليوم 150 ل.س، '));
    expect(screen(tester), isNot(contains('بقي لك اليوم')));
    // The end has arrived, and the list that says its commission has not.
    app.books
      ..slow['GET captain/rides'] = const Duration(seconds: 5)
      ..restore();
    await until(tester, 'the end', () => app.books.lines.any((line) => line['kind'] == 'commission'));
    for (var passed = 0; passed < 3000; passed += 300) {
      await settle(tester, 300);
      expect(today(), anyOf(startsWith('استلمت اليوم 150 ل.س، '), startsWith('بقي لك اليوم 135 ل.س، ')));
    }
    await until(tester, 'what stays', () => shows('بقي لك اليوم').evaluate().isNotEmpty);
    expect(today(), startsWith('بقي لك اليوم 135 ل.س، '));
    await press(tester, 'العمل');
    await settle(tester, 600);
    expect(today(), startsWith('بقي لك اليوم 135 ل.س، '));
  });

  group('every page', () {
    /// All that this slice adds, each in the state that asks for the most room.
    Future<void> everyPage(WidgetTester tester, Working app, Future<void> Function(String) look) async {
      final world = app.books;
      await look('off work, below zero');
      await app.goToWork();
      await look('at work, below zero');
      await app.getOrder(100000_00, cutOf(100000_00, amount: 1234_56, limit: 'day', left: 1234_56));
      await look('the offer');
      await app.drive(isCut: true);
      await press(tester, 'استلمت 100,000 ل.س');
      await settle(tester, 2500);
      await look('the receipt without internet');
      world.restore();
      await until(tester, 'the commission', () => shows('عمولتنا').evaluate().isNotEmpty);
      await look('the receipt with what was left of the day');
      await press(tester, 'أكمل العمل');
      await settle(tester, 800);
      world.stands(-200_00, 'paused', 0);
      await seen(tester, _paused);
      await look('at work, paused');
      await toBalance(tester);
      await look('my balance, paused');
      await press(tester, _hospital);
      await settle(tester, 600);
      await look('one line');
      await pressNamed(tester, 'أغلق');
      world.stands(5_00, 'low', 0);
      await settle(tester, 900);
      await look('my balance, low');
      await app.back();
      await look('my account');
      await press(tester, 'دخلي');
      await settle(tester, 600);
      await look('the day');
      await press(tester, 'أسبوع');
      await look('the week');
      await press(tester, 'شهر');
      await look('the month');
      world.refusals['GET captain/earnings'] = (500, {'code': 'internal_error'});
      await pressNamed(tester, 'يوم');
      await look('it failed');
      world.refusals.clear();
      world.cut();
      await settle(tester, 9000);
      await look('without internet');
      world.restore();
      await settle(tester, 9000);
      await app.back();
      await press(tester, 'رحلاتي');
      await settle(tester, 600);
      await look('my rides');
      world
        ..free = {'rides': 86, 'wouldBe': 1180_00}
        ..standing = {'state': 'free', 'covers': null, 'margin': 200_00, 'freeUntil': firstOfApril}
        ..announced = [
          {'from': firstOfApril, 'isFree': false, 'terms': usualTerms},
        ]
        ..tell();
      await toBalance(tester);
      await seen(tester, 'حتى 31 آذار');
      await look('my balance, free');
      await app.back();
      await press(tester, 'العمل');
      await look('at work, free');
      await press(tester, 'أوقف العمل');
      await settle(tester, 900);
      await look('off work, free');
    }

    CommissionWorld full() =>
        withEarnings(into: CommissionWorld(balance: -123_50, state: 'belowZero', covers: 0))
          ..add(500_00, ago: const Duration(days: 3))
          ..announced = [
            {
              ...{'from': firstOfApril, 'isFree': false},
              'terms': {
                ...{'rate': 1200, 'capRide': 120_00, 'capDay': 250_00, 'capMonth': 4000_00, 'margin': 100_00},
              },
            },
          ];

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-14 by ${setting.name}, text × $textSize: nothing is cut or hidden', (tester) async {
          final app = await openBooks(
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

    testWidgets('AC-14 a screen reader finds a name on everything that can be pressed', (tester) async {
      final handle = tester.ensureSemantics();
      final app = await openBooks(tester, world: full(), still: true);
      await everyPage(tester, app, (page) async {
        // A press moves what it presses to the edge, where a half of it is hidden.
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
