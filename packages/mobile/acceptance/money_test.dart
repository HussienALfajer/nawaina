// S-020: what a captain sees and answers when a shop tops up for them, with every way in which a line, an offer or
// the end of the time comes in between.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_test.dart' show complete;
import 'customer_world.dart' show keptOnThePhone;
import 'money_world.dart';

const _question = 'هل دفعت المبلغ؟';
const _yes = 'نعم، دفعت 1,000';
const _no = 'لا، ليس هذا المبلغ';
const _line = 'هل دفعت 1,000 ل.س؟';
const _confirm = 'POST captain/handovers/ID/confirm';

Future<Working> openMoney(
  WidgetTester tester, {
  MoneyWorld? world,
  Working? again,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) => openWorking(
  tester,
  world: world ?? MoneyWorld(),
  again: again,
  setting: setting,
  textSize: textSize,
  still: still,
);

extension on Working {
  MoneyWorld get money => world as MoneyWorld;
}

Future<void> toBalance(WidgetTester tester) async {
  await press(tester, 'حسابي');
  await press(tester, 'رصيدي');
  await settle(tester, 600);
}

bool asks() => shows(_question).evaluate().isNotEmpty;

void main() {
  setUpAll(loadFont);

  group('the question', () {
    testWidgets('AC-3 at work it rises by itself, and the balance changes only after «نعم»', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      expect(says(tester, '248 ل.س'), isTrue);
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      expect(screen(tester), contains('نقدًا إلى $shop'));
      expect(screen(tester), contains('يصير رصيدك 1,248 ل.س حين تؤكد.'));
      expect(screen(tester), contains('بقي 15 دقيقة للجواب'));
      expect(app.money.answers, isEmpty);
      await press(tester, _yes);
      expect(screen(tester), contains('وصل الشحن'));
      expect(screen(tester), contains('زاد 1,000 من $shop'));
      expect(says(tester, '1,248 ل.س'), isTrue);
      expect(app.money.answers, ['confirm']);
      await press(tester, 'تمام');
      await settle(tester, 600);
      expect(asks(), isFalse);
      expect(shows(_line), findsNothing);
      expect(says(tester, '1,248 ل.س'), isTrue);
      expect(shows('أوقف العمل'), findsOneWidget);
    });

    testWidgets('AC-3 off work an open app hears of it too, and one that is opened later', (tester) async {
      final app = await openMoney(tester);
      app.money.topUp(1000_00, isTold: false);
      await settle(tester, 9500);
      expect(asks(), isTrue);
      await close(tester);
      await openMoney(tester, again: app);
      await settle(tester, 600);
      expect(asks(), isTrue);
      await press(tester, _yes);
      expect(app.money.balance, 1248_00);
    });

    testWidgets('AC-4 «لا»: nothing is added, and he reads what to do', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await press(tester, _no);
      expect(app.money.answers, ['decline']);
      expect(screen(tester), contains('لم يتغير رصيدك'));
      expect(screen(tester), contains('لم نضف شيئًا. اطلب من الوكيل كتابة المبلغ الصحيح، أو إعادة المال.'));
      await press(tester, 'تمام');
      expect(says(tester, '248 ل.س'), isTrue);
    });

    testWidgets('AC-4 the shop takes it back while he reads the question, and the page says so', (
      tester,
    ) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      app.money.end('cancelled');
      await seen(tester, 'ألغى الوكيل الشحن');
      expect(screen(tester), contains('إن دفعت 1,000 ل.س، فاستعدها منه قبل أن تخرج.'));
      expect(shows(_yes), findsNothing);
    });

    testWidgets('MON-18 another amount never takes the place of the one that he reads', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      // The shop takes it back and writes another, and the phone hears only of the second.
      app.money.end('cancelled', isTold: false);
      app.money.topUp(50_00);
      await seen(tester, 'ألغى الوكيل الشحن');
      expect(screen(tester), contains('إن دفعت 1,000 ل.س، فاستعدها منه قبل أن تخرج.'));
      expect(shows('نعم، دفعت 50'), findsNothing);
      await press(tester, 'تمام');
      await seen(tester, 'نعم، دفعت 50');
      await settle(tester, 600);
      await press(tester, 'نعم، دفعت 50');
      await seen(tester, 'وصل الشحن');
      expect(app.money.balance, 298_00);
    });

    testWidgets(
      'AC-6 his yes counted, its answer was lost and the shop writes the next: he reads that it arrived',
      (tester) async {
        final app = await openMoney(tester);
        await press(tester, 'ابدأ العمل');
        app.money.topUp(1000_00);
        await seen(tester, _question);
        await settle(tester, 600);
        app.money.losesAnswerTo = _confirm;
        // Before the phone hears anything of the first, the second is there.
        app.money.whenLost = () => app.money.topUp(50_00);
        final read = <String>{};
        await press(tester, _yes);
        for (var count = 0; count < 40 && !shows('وصل الشحن').evaluate().isNotEmpty; count += 1) {
          read.add(screen(tester));
          await settle(tester, 100);
        }
        expect(shows('وصل الشحن'), findsOneWidget);
        expect(read.where((one) => one.contains('ألغى الوكيل')), isEmpty);
        expect(app.money.to(_confirm).map(app.money.keyOf).toSet(), hasLength(1));
        expect(app.money.answers, ['confirm']);
        await settle(tester, 600);
        await press(tester, 'تمام');
        await seen(tester, 'نعم، دفعت 50');
        // Nothing of the first stands on the second.
        expect(screen(tester), contains('أجب بعد أن تدفع'));
        expect(app.money.balance, 1248_00);
      },
    );

    testWidgets('the end says how long it waited, whatever the owner has set', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00, whole: const Duration(minutes: 30), left: const Duration(seconds: 6));
      await seen(tester, _question);
      await settle(tester, 7000);
      expect(screen(tester), contains('مرّت 30 دقيقة بلا جواب، فلم نسجل شيئًا.'));
    });

    testWidgets('AC-4 after 15 minutes the phone itself stops asking', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00, left: const Duration(seconds: 6));
      await seen(tester, _question);
      expect(screen(tester), contains('ثوانٍ للجواب'));
      await settle(tester, 7000);
      expect(screen(tester), contains('انتهى الوقت'));
      expect(screen(tester), contains('مرّت 15 دقيقة بلا جواب، فلم نسجل شيئًا.'));
      expect(shows(_yes), findsNothing);
      expect(app.money.answers, isEmpty);
    });

    testWidgets('AC-4 the shop was faster than «نعم»: he does not believe that it arrived', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      app.money.end('cancelled', isTold: false);
      await press(tester, _yes);
      await seen(tester, 'ألغى الوكيل الشحن');
      expect(app.money.balance, 248_00);
      expect(shows('وصل الشحن'), findsNothing);
    });

    testWidgets('AC-6 the answer is lost: the same key once more, and one top-up', (tester) async {
      final app = await openMoney(tester);
      app.money.topUp(1000_00, isTold: false);
      await seen(tester, _question);
      await settle(tester, 600);
      app.money.losesAnswerTo = _confirm;
      await press(tester, _yes);
      await settle(tester, 300);
      // Its state may have come by itself meanwhile. Otherwise he presses again.
      if (shows(_yes).evaluate().isNotEmpty) await press(tester, _yes);
      await seen(tester, 'وصل الشحن');
      final sent = app.money.to(_confirm).map(app.money.keyOf).toSet();
      expect(sent, hasLength(1));
      expect(app.money.balance, 1248_00);
      expect(app.money.answers, ['confirm']);
    });

    testWidgets('AC-6 an answer that takes 5 seconds: the button waits, and nobody presses twice', (
      tester,
    ) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      app.money.slow[_confirm] = const Duration(seconds: 5);
      await press(tester, _yes);
      expect(shows('وصل الشحن'), findsNothing);
      await tester.tap(shows(_yes).last, warnIfMissed: false);
      await tester.tap(shows(_no).last, warnIfMissed: false);
      await settle(tester, 1000);
      expect(shows('وصل الشحن'), findsNothing);
      await seen(tester, 'وصل الشحن');
      expect(app.money.requests.where((one) => one.url.path.contains('handovers')), hasLength(1));
    });

    testWidgets('AC-14 without internet it cannot be answered, and says so', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      app.money.cut();
      await seen(tester, 'نحتاج إلى الإنترنت لنسجل جوابك.');
      expect(shows(_no), findsNothing);
      expect(shows(_yes), findsNothing);
      app.money.restore();
      await until(tester, _yes, () => shows(_yes).evaluate().isNotEmpty);
      await settle(tester, 600);
      await press(tester, _yes);
      await seen(tester, 'وصل الشحن');
    });

    testWidgets('AC-7 put aside it stays as a yellow line on three pages, and opens again from it', (
      tester,
    ) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await pressNamed(tester, 'أغلق');
      expect(asks(), isFalse);
      expect(shows(_line), findsOneWidget);
      expect(screen(tester), contains('ينتظر تأكيدك، بقي 15 دقيقة'));
      app.money.tell();
      await settle(tester, 1000);
      expect(asks(), isFalse);
      await press(tester, 'حسابي');
      expect(shows(_line), findsOneWidget);
      await press(tester, 'رصيدي');
      await settle(tester, 600);
      await press(tester, _line);
      await settle(tester, 600);
      expect(asks(), isTrue);
      await press(tester, _yes);
      await press(tester, 'تمام');
      expect(shows(_line), findsNothing);
    });

    testWidgets('AC-7 an offer takes its place, and it does not come back over the ride or its receipt', (
      tester,
    ) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      await app.phone.standAt(market);
      app.money.topUp(1000_00);
      await seen(tester, _question);
      app.money.order();
      await seen(tester, 'أقبل الرحلة');
      await settle(tester, 1000);
      expect(asks(), isFalse);
      await press(tester, 'أقبل الرحلة');
      await settle(tester, 1000);
      expect(asks(), isFalse);
      app.money.change({'state': 'arrived', 'toPickup': null});
      await settle(tester, 1000);
      app.money.change({'state': 'in_progress'});
      await settle(tester, 1500);
      expect(asks(), isFalse);
      app.money.change({
        ...{'state': 'completed', 'endedBy': 'captain'},
        'receipt': {'price': 160_00, 'received': 160_00, 'at': app.money.now},
      });
      await seen(tester, 'أكمل العمل');
      await settle(tester, 1500);
      expect(asks(), isFalse);
      expect(shows(_line), findsNothing);
      await press(tester, 'أكمل العمل');
      await settle(tester, 1000);
      expect(asks(), isFalse);
      expect(shows(_line), findsOneWidget);
    });

    testWidgets('AC-7 written while an offer stands there, it is a yellow line afterwards', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      await app.phone.standAt(market);
      app.money.order();
      await seen(tester, 'أقبل الرحلة');
      app.money.topUp(1000_00);
      await settle(tester, 1500);
      expect(asks(), isFalse);
      app.money.loseOffer('taken');
      await settle(tester, 1500);
      expect(asks(), isFalse);
      expect(shows(_line), findsOneWidget);
    });
  });

  group('the balance', () {
    testWidgets('AC-3 INV-4 every line is there under its day, and opens with what it was', (tester) async {
      final world = MoneyWorld(balance: 0)
        ..itIs(DateTime.tuesday, 18, 24)
        ..add(500_00, ago: const Duration(days: 1), after: 500_00)
        ..balance = 1500_00
        ..add(1000_00);
      await openMoney(tester, world: world);
      expect(shows('رصيدك 1,500 ل.س'), findsOneWidget);
      await toBalance(tester);
      expect(says(tester, '1,500 ل.س'), isTrue);
      expect(shows('اليوم'), findsOneWidget);
      expect(shows('أمس'), findsOneWidget);
      expect(shows('شحن من $shop'), findsNWidgets(2));
      await tester.tap(shows('شحن من $shop').first);
      await settle(tester, 900);
      final words = screen(tester);
      for (final part in ['دفعت نقدًا', '1,000 ل.س', 'استلمها', 'رصيدك بعدها', '1,500 ل.س']) {
        expect(words, contains(part));
      }
      expect(words, isNot(contains('حصة')));
    });

    testWidgets('INV-4 a top-up that comes while the balance is read is in the list all the same', (
      tester,
    ) async {
      final app = await openMoney(tester);
      app.money.slow['GET captain/balance'] = const Duration(seconds: 3);
      await press(tester, 'حسابي');
      await press(tester, 'رصيدي');
      app.money
        ..balance = 1248_00
        ..add(1000_00)
        ..tell();
      await settle(tester, 9000);
      expect(says(tester, '1,248 ل.س'), isTrue);
      expect(shows('شحن من $shop'), findsOneWidget);
    });

    testWidgets('AC-3 nothing yet, and older days come when he asks for them', (tester) async {
      final app = await openMoney(tester, world: MoneyWorld(balance: 0));
      await toBalance(tester);
      expect(screen(tester), contains('لا شيء بعد. أول شحن أو خصم يظهر هنا.'));
      await app.back();
      app.money.page = 2;
      for (var count = 1; count <= 5; count += 1) {
        app.money
          ..balance = count * 100_00
          ..add(100_00);
      }
      await press(tester, 'رصيدي');
      await settle(tester, 600);
      expect(shows('شحن من $shop'), findsNWidgets(2));
      await press(tester, 'الأيام السابقة');
      await press(tester, 'الأيام السابقة');
      expect(shows('شحن من $shop'), findsNWidgets(5));
      expect(shows('الأيام السابقة'), findsNothing);
    });

    testWidgets('AC-14 it is slow, it fails, and without internet the last one stays with its time', (
      tester,
    ) async {
      final world = MoneyWorld()
        ..itIs(DateTime.tuesday, 18, 24)
        ..slow['GET captain/balance'] = const Duration(seconds: 5)
        ..refusals['GET captain/balance'] = (500, {'code': 'internal_error'})
        ..add(248_00);
      final app = await openMoney(tester, world: world);
      await toBalance(tester);
      expect(screen(tester), isNot(contains('لم نستطع')));
      expect(screen(tester), isNot(contains('لا شيء بعد')));
      await seen(tester, 'لم نستطع فتح رصيدك. رصيدك محفوظ كما هو.');
      app.money.slow.clear();
      app.money.refusals.clear();
      await press(tester, 'أعد المحاولة');
      await seen(tester, 'شحن من $shop');
      await close(tester);
      app.money.cut();
      await openMoney(tester, again: app);
      await toBalance(tester);
      expect(says(tester, '248 ل.س'), isTrue);
      expect(shows('شحن من $shop'), findsOneWidget);
      expect(screen(tester), contains(RegExp(r'هذا آخر ما وصل إلى هاتفك، 18:2\d\.')));
    });

    testWidgets('INV-12 whoever signs out leaves no balance on the phone', (tester) async {
      final app = await openMoney(tester, world: MoneyWorld()..add(248_00));
      await toBalance(tester);
      expect((await keptOnThePhone()).toString(), contains(shop));
      await app.back();
      await press(tester, 'تسجيل الخروج');
      await settle(tester, 600);
      await press(tester, 'تسجيل الخروج');
      await settle(tester, 2000);
      expect((await keptOnThePhone()).toString(), isNot(contains(shop)));
    });
  });

  group('where to pay', () {
    Future<void> toShops(WidgetTester tester) async {
      await toBalance(tester);
      await press(tester, 'كيف أشحن؟');
      await settle(tester, 600);
    }

    MoneyWorld at(int weekday, int hour, [int minute = 0]) => MoneyWorld()
      ..itIs(weekday, hour, minute)
      ..shops = [
        MoneyWorld.aShop(1, 'محل الصباح', opensAt: 9, closesAt: 17),
        MoneyWorld.aShop(2, shop, opensAt: 9, closesAt: 21, closedDay: 2),
        MoneyWorld.aShop(3, 'مكتب نوينا', opensAt: 0, closesAt: 24),
      ];

    for (final (name, day, hour, minute, first, second) in [
      ('a minute before it opens', DateTime.monday, 8, 59, 'مغلق الآن، يفتح 9:00', 'مغلق الآن، يفتح 9:00'),
      ('when it opens', DateTime.monday, 9, 0, 'مفتوح حتى 17:00', 'مفتوح حتى 21:00'),
      ('when the first one closes', DateTime.monday, 17, 0, 'مغلق الآن، يفتح غدًا 9:00', 'مفتوح حتى 21:00'),
      (
        'after closing on the day before its closed day',
        DateTime.monday,
        21,
        0,
        'مغلق الآن، يفتح غدًا 9:00',
        'مغلق الآن، يفتح الأربعاء 9:00',
      ),
      ('on its closed day', DateTime.tuesday, 12, 0, 'مفتوح حتى 17:00', 'مغلق اليوم، يفتح غدًا 9:00'),
    ]) {
      testWidgets('AC-13 $name', (tester) async {
        await openMoney(tester, world: at(day, hour, minute));
        await toShops(tester);
        final words = screen(tester);
        String after(String shop) => words.substring(words.indexOf(shop)).split('\n')[2];
        expect(after('محل الصباح'), first);
        expect(after(shop), second);
        expect(after('مكتب نوينا'), 'مفتوح طوال اليوم');
      });
    }

    testWidgets('AC-13 open ones stand first, and he calls one before he drives there', (tester) async {
      final calls = hearsCalls(tester);
      await openMoney(tester, world: at(DateTime.tuesday, 18));
      await toShops(tester);
      final words = screen(tester);
      for (final step in [
        'اذهب إلى وكيل، أو إلى مكتبنا.',
        'أعطه رقم هاتفك والمبلغ نقدًا.',
        'يظهر المبلغ على هاتفك. أكّده قبل أن تخرج.',
      ]) {
        expect(words, contains(step));
      }
      expect(words.indexOf('مكتب نوينا'), lessThan(words.indexOf('محل الصباح')));
      expect(words.indexOf('مكتب نوينا'), lessThan(words.indexOf(shop)));
      await pressNamed(tester, 'اتصل بـ $shop');
      expect(calls, ['+963933000702']);
    });

    testWidgets('AC-14 the list of last time without internet, and what it is not enough for', (
      tester,
    ) async {
      final app = await openMoney(tester);
      await toShops(tester);
      expect(shows(shop), findsOneWidget);
      await close(tester);
      app.money.cut();
      await openMoney(tester, again: app);
      await toShops(tester);
      expect(shows(shop), findsOneWidget);
      expect(
        screen(tester),
        contains('قائمة الوكلاء من آخر مرة. ستحتاج إلى الإنترنت عند الوكيل لتؤكد المبلغ.'),
      );
    });

    testWidgets('AC-14 a list that could not be renewed says so, and is renewed when the internet returns', (
      tester,
    ) async {
      final app = await openMoney(tester);
      await toShops(tester);
      await close(tester);
      app.money.refusals['GET captain/agents'] = (500, {'code': 'internal_error'});
      await openMoney(tester, again: app);
      await toShops(tester);
      expect(shows(shop), findsOneWidget);
      expect(screen(tester), contains('هذه قائمة آخر مرة، ولم نستطع تحديثها.'));
      await close(tester);
      app.money.refusals.clear();
      app.money.cut();
      await openMoney(tester, again: app);
      await toShops(tester);
      expect(shows(shop), findsOneWidget);
      app.money
        ..shops = [MoneyWorld.aShop(3, 'محل السلام')]
        ..restore();
      await seen(tester, 'محل السلام');
      expect(shows(shop), findsNothing);
    });

    testWidgets('AC-14 the list never arrived: he can ask again', (tester) async {
      final app = await openMoney(
        tester,
        world: MoneyWorld()..refusals['GET captain/agents'] = (500, {'code': 'internal_error'}),
      );
      await toShops(tester);
      app.money.refusals.clear();
      await press(tester, 'أعد المحاولة');
      await seen(tester, shop);
    });

    testWidgets('AC-12 closed, and before the first top-up ever, each says what is so', (tester) async {
      final app = await openMoney(tester, world: MoneyWorld(isOpen: false));
      await toShops(tester);
      expect(screen(tester), contains('الشحن متوقف الآن. رصيدك محفوظ، ونخبرك هنا حين يعود.'));
      expect(shows(shop), findsNothing);
      await close(tester);
      app.money.hasBegun = false;
      await openMoney(tester, again: app);
      await toShops(tester);
      expect(screen(tester), contains('لم يبدأ الشحن بعد. نخبرك هنا حين يبدأ.'));
    });

    testWidgets('AC-12 closing takes the question back', (tester) async {
      final app = await openMoney(tester);
      await press(tester, 'ابدأ العمل');
      app.money.topUp(1000_00);
      await seen(tester, _question);
      app.money
        ..isOpen = false
        ..end('cancelled');
      await seen(tester, 'ألغى الوكيل الشحن');
    });
  });

  group('every page', () {
    /// All that this slice adds, each in the state that asks for the most room.
    Future<void> everyPage(WidgetTester tester, Working app, Future<void> Function(String) look) async {
      await look('off work');
      await press(tester, 'ابدأ العمل');
      await look('at work');
      app.money.topUp(100000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await look('the question');
      await pressNamed(tester, 'أغلق');
      await look('the yellow line at work');
      await press(tester, 'حسابي');
      await look('the yellow line on my account');
      await press(tester, 'رصيدي');
      await settle(tester, 600);
      await look('my balance');
      await tester.ensureVisible(shows('شحن من $shop').first);
      await tester.tap(shows('شحن من $shop').first);
      await settle(tester, 900);
      await look('one line');
      await pressNamed(tester, 'أغلق');
      await press(tester, 'كيف أشحن؟');
      await settle(tester, 600);
      await look('where to pay');
      await pressNamed(tester, 'أغلق');
      app.money.end('cancelled');
      await seen(tester, 'ألغى الوكيل الشحن');
      await settle(tester, 600);
      await look('taken back');
      await press(tester, 'تمام');
      app.money.topUp(100000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      await press(tester, 'نعم، دفعت 100,000');
      await seen(tester, 'وصل الشحن');
      await settle(tester, 600);
      await look('it arrived');
      await press(tester, 'تمام');
      app.money.topUp(100000_00);
      await seen(tester, _question);
      await settle(tester, 600);
      app.money.cut();
      await seen(tester, 'نحتاج إلى الإنترنت');
      await look('the question without internet');
      await pressNamed(tester, 'أغلق');
      await look('my balance without internet');
    }

    MoneyWorld full() => MoneyWorld(balance: -1234_50)
      ..add(500_00, ago: const Duration(days: 3))
      ..add(1000_00);

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-14 by ${setting.name}, text × $textSize: nothing is cut or hidden', (tester) async {
          final app = await openMoney(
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
      final app = await openMoney(tester, world: full(), still: true);
      await everyPage(tester, app, (page) async {
        await settle(tester, 300);
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline), reason: page);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline), reason: page);
      });
      handle.dispose();
    });
  });
}
