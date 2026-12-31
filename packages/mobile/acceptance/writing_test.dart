// S-024: customer and captain write to each other until the ride ends, both write to the team, and both say once how it
// was. The real server is in apps/server/acceptance/writing.
import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_test.dart' show atWork, onTheWay, typeCode;
import 'captain_world.dart' as captain;
import 'captain_world.dart' show meeting;
import 'customer_test.dart' show complete;
import 'customer_world.dart';
import 'writing_world.dart';

const _write = 'راسله';
const _waits = 'تنتظر الإنترنت';

/// Khaled waits for Ahmad, or sits in his car.
Future<CustomerWriting> onRide(
  WidgetTester tester, {
  bool isRiding = false,
  bool isHere = false,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
  void Function(CustomerWriting world)? before,
}) async {
  final world = CustomerWriting();
  world.ride = world.newRide(world.quoteOf(quba, hospital));
  world.accept();
  if (isHere || isRiding) world.arrive();
  if (isRiding) world.start();
  before?.call(world);
  await open(tester, world: world, setting: setting, textSize: textSize, still: still);
  return world;
}

/// Something is typed and sent with the round button.
Future<void> writes(WidgetTester tester, String text) async {
  await tester.enterText(find.byType(EditableText).last, text);
  await tester.pump();
  await send(tester);
}

Finder get sendButton => find.bySemanticsLabel('أرسل');
Future<void> send(WidgetTester tester) async {
  await tester.tap(sendButton);
  await wait(tester, 700);
}

Future<void> back(WidgetTester tester) async {
  // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
  await tester.binding.handlePopRoute();
  await wait(tester, 900);
}

/// Three seconds are the longest that anything may take to be seen (SYS-1).
Future<void> soon(WidgetTester tester) => wait(tester, 3600);

/// The height at which each of these stands, so that their order can be read.
List<double> heights(WidgetTester tester, List<String> texts) => [
  for (final text in texts) tester.getCenter(shows(text)).dy,
];

void main() {
  setUpAll(loadFont);

  group('writing on a ride', () {
    testWidgets('AC-1 five messages without internet say that they wait, and arrive once, in their order', (
      tester,
    ) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.isCut = true;
      final texts = ['واحدة', 'ثانية', 'ثالثة', 'رابعة', 'خامسة'];
      for (final text in texts) {
        await writes(tester, text);
      }
      await wait(tester, 4000);
      expect(shows(_waits), findsNWidgets(5), reason: screen(tester));
      expect(world.chat, isEmpty);

      world
        ..isCut = false
        // The answer to the first is lost, so it goes twice.
        ..losesAnswer = 'POST rides/ID/messages';
      await wait(tester, 9000);
      expect(world.mine, texts);
      expect(shows(_waits), findsNothing, reason: screen(tester));
      for (final text in texts) {
        expect(shows(text), findsOneWidget);
      }
      final order = heights(tester, texts);
      expect(order, [...order]..sort());
    });

    testWidgets('AC-1 what waits outlives the app', (tester) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.isCut = true;
      await writes(tester, 'أنا أمام الصيدلية');
      await close(tester);
      await open(tester, world: world, again: true);
      expect(world.mine, isEmpty);
      world.isCut = false;
      await wait(tester, 7000);
      expect(world.mine, ['أنا أمام الصيدلية']);
    });

    testWidgets('AC-1 the captain writes too, and what is quick needs one press', (tester) async {
      final world = CaptainWriting();
      await onTheWay(tester, world: world);
      await press(tester, _write);
      expect(screen(tester), contains('رقمك لا يظهر'));
      await press(tester, 'أين تقف؟');
      expect(world.mine, ['أين تقف؟']);
      world.says('أمام باب المسجد');
      await soon(tester);
      expect(shows('أمام باب المسجد'), findsOneWidget);
    });

    testWidgets(
      'AC-2 when the ride ends it closes, a message that is late says so, and the team is one press away',
      (tester) async {
        final world = await onRide(tester, isRiding: true);
        world.says('هل نسيت شيئًا؟');
        await soon(tester);
        await press(tester, 'رد');
        world.isCut = true;
        await writes(tester, 'نعم، المفتاح');
        world
          ..finish()
          ..isCut = false;
        await wait(tester, 7000);
        expect(world.mine, isEmpty);
        expect(screen(tester), contains('أُغلقت المحادثة'));
        expect(shows('نعم، المفتاح'), findsOneWidget, reason: 'what was written is not lost silently');
        expect(screen(tester), contains('لم تصل'));
        expect(find.byType(EditableText), findsNothing);
        await press(tester, 'اكتب لفريق نوينا');
        expect(screen(tester), contains('فريق نوينا'));
        expect(find.byType(EditableText), findsOneWidget);
        await back(tester);
        // How it ended was not seen yet.
        expect(screen(tester), contains('رحلة رقم'));
      },
    );

    testWidgets('AC-2 the captain sees the end of the ride in front of the conversation', (tester) async {
      final world = CaptainWriting();
      await onTheWay(tester, world: world);
      await press(tester, _write);
      world.cancel();
      await soon(tester);
      expect(screen(tester), contains('ألغى خالد الرحلة'));
      expect(find.byType(EditableText), findsNothing);
    });

    testWidgets('AC-2 the next captain gets an empty conversation and nothing that waited for the last one', (
      tester,
    ) async {
      final world = await onRide(tester);
      world.says('أنا أحمد');
      await soon(tester);
      await press(tester, 'رد');
      world.isCut = true;
      await writes(tester, 'سر بيني وبين أحمد');
      // Ahmad leaves, and Sami accepts, while the phone hears nothing of it.
      world
        ..change({'state': 'searching', 'captain': null, 'code': null})
        ..accept();
      world
        ..ride = {
          ...world.ride!,
          'captain': {...world.ride!['captain'] as Json, 'firstName': 'سامي', 'plate': 'حلب 654321'},
        }
        ..isCut = false;
      await wait(tester, 9000);
      expect(world.chat, isEmpty);
      if (shows(_write).evaluate().isNotEmpty) await press(tester, _write);
      expect(screen(tester), contains('سامي'));
      expect(screen(tester), isNot(contains('سر بيني')));
      expect(screen(tester), isNot(contains('أنا أحمد')));
    });

    testWidgets('AC-2 what waited when the captain left is said not to have arrived', (tester) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.isCut = true;
      await writes(tester, 'انتظرني عند الصيدلية');
      await back(tester);
      world
        ..change({'state': 'searching', 'captain': null, 'code': null})
        ..isCut = false;
      await wait(tester, 9000);
      expect(screen(tester), contains('لم تصل رسالتك إلى أحمد: «انتظرني عند الصيدلية»'));
      expect(world.chat, isEmpty);
    });

    testWidgets('AC-2 the same with the conversation in front, and all of them are counted', (tester) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.isCut = true;
      for (final text in ['أنا قادم', 'انتظرني', 'عند الصيدلية']) {
        await writes(tester, text);
      }
      world
        ..change({'state': 'searching', 'captain': null, 'code': null})
        ..isCut = false;
      await wait(tester, 9000);
      expect(screen(tester), contains('لم تصل 3 رسائل إلى أحمد، آخرها: «عند الصيدلية»'));
    });

    testWidgets('AC-2 one that did arrive is not called lost, although its answer came after the end', (
      tester,
    ) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.takes['POST rides/ID/messages'] = const Duration(seconds: 8);
      await writes(tester, 'أين أنت؟');
      expect(world.chat, hasLength(1));
      world.change({'state': 'searching', 'captain': null, 'code': null});
      await wait(tester, 4000);
      expect(screen(tester), allOf(contains('اعتذر أحمد'), isNot(contains('لم تصل'))));
      await wait(tester, 20000);
      expect(screen(tester), isNot(contains('لم تصل')));
    });

    testWidgets('AC-2 a late one is said on the page of the end, when its conversation is not in front', (
      tester,
    ) async {
      final world = await onRide(tester, isRiding: true);
      world.says('هل أنت مرتاح؟');
      await soon(tester);
      await press(tester, 'رد');
      world.isCut = true;
      await writes(tester, 'قف هنا لحظة');
      await back(tester);
      world
        ..finish()
        ..isCut = false;
      await wait(tester, 9000);
      expect(screen(tester), contains('لم تصل رسالتك إلى أحمد: «قف هنا لحظة»'));
    });

    testWidgets(
      'AC-2 the captain who finishes without internet hears of what waits before the page is gone',
      (tester) async {
        final world = CaptainWriting();
        final app = await onTheWay(tester, world: world);
        await app.phone.standAt(meeting);
        await press(tester, 'وصلت');
        await wait(tester, 1000);
        await typeCode(tester, world.code);
        world.says('هل نصل قريبًا؟');
        await soon(tester);
        await press(tester, 'رد');
        world.isCut = true;
        await writes(tester, 'بعد دقيقتين');
        await back(tester);
        await app.phone.standAt(hospital);
        await press(tester, 'وصلنا');
        await wait(tester, 900);
        await press(tester, 'استلمت 160 ل.س');
        await wait(tester, 2000);
        expect(screen(tester), contains('لم نتأكد بعد من وصول رسالتك إلى خالد: «بعد دقيقتين»'));
        await press(tester, 'أكمل العمل');
        world
          ..requests.clear()
          ..isCut = false;
        await wait(tester, 9000);
        // Asked once more. The end of the ride came first, so it is refused, and that is the end of it.
        final asked = world.requests.where((one) => one.method == 'POST' && one.body.contains('بعد دقيقتين'));
        expect(asked, hasLength(1));
        expect(world.mine, isEmpty);
      },
    );

    testWidgets('AC-2 what was only typed for one captain never stands there for the next', (tester) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.isCut = true;
      await tester.enterText(find.byType(EditableText).last, 'سر بيني وبين أحمد');
      await wait(tester, 4000);
      world
        ..change({'state': 'searching', 'captain': null, 'code': null})
        ..accept()
        ..isCut = false;
      await wait(tester, 9000);
      expect(screen(tester), isNot(contains('سر بيني')));
      await press(tester, _write);
      expect(tester.widget<EditableText>(find.byType(EditableText).last).controller.text, isEmpty);
    });

    testWidgets('AC-6 a link and code are only text', (tester) async {
      final world = await onRide(tester);
      const link = 'https://example.com/a?b=1 <b>مجانًا</b> +963944000999';
      world.says(link);
      await soon(tester);
      await press(tester, 'رد');
      expect(shows(link), findsOneWidget, reason: screen(tester));
      final text = tester.widget<RichText>(shows(link).first).text;
      text.visitChildren((span) {
        expect(span is TextSpan && span.recognizer is TapGestureRecognizer, isFalse);
        return true;
      });
    });

    testWidgets('AC-6 more than 500 letters are not sent, and the page says why and keeps them', (
      tester,
    ) async {
      final world = await onRide(tester);
      await press(tester, _write);
      await writes(tester, 'أ' * 501);
      expect(world.chat, isEmpty);
      expect(screen(tester), contains('500'));
      expect(tester.widget<EditableText>(find.byType(EditableText).last).controller.text, hasLength(501));
      await writes(tester, 'أ' * 500);
      expect(world.mine, ['أ' * 500]);
      await writes(tester, '   \n ');
      expect(world.mine, hasLength(1), reason: 'an empty one is none');
    });

    testWidgets('AC-7 after a broken connection it stands there without a gap and without anything twice', (
      tester,
    ) async {
      final world = await onRide(tester)
        ..perPage = 3;
      world.says('رسالة 1');
      await soon(tester);
      await press(tester, 'رد');
      await writes(tester, 'رسالة 2');
      world.isCut = true;
      for (var number = 3; number <= 12; number += 1) {
        world.says('رسالة $number');
      }
      await wait(tester, 4000);
      expect(shows('رسالة 3'), findsNothing);
      world
        ..isCut = false
        ..losesAnswer = 'GET rides/ID/messages';
      await wait(tester, 9000);
      final numbers = <int>{};
      final scroll = tester.state<ScrollableState>(
        find.descendant(of: find.byType(ListView), matching: find.byType(Scrollable)).first,
      );
      for (var at = 0.0; at <= scroll.position.maxScrollExtent + 200; at += 200) {
        scroll.position.jumpTo(at.clamp(0, scroll.position.maxScrollExtent));
        await tester.pump();
        for (var number = 1; number <= 12; number += 1) {
          expect(shows('رسالة $number').evaluate().length, lessThan(2));
          if (shows('رسالة $number').evaluate().isNotEmpty) numbers.add(number);
        }
      }
      expect(numbers, hasLength(12));
    });

    testWidgets('AC-7 what is written while the phone asks is not forgotten', (tester) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world
        ..takes['GET rides/ID/messages'] = const Duration(seconds: 5)
        ..says('رسالة 1');
      await wait(tester, 3600);
      // The answer with the first one is still on its way.
      world.says('رسالة 2');
      await wait(tester, 15000);
      expect(shows('رسالة 1'), findsOneWidget, reason: screen(tester));
      expect(shows('رسالة 2'), findsOneWidget, reason: screen(tester));
    });

    testWidgets('AC-7 one that came just before an own one is seen', (tester) async {
      final world = await onRide(tester);
      await press(tester, _write);
      world.says('أنا عند الباب');
      await writes(tester, 'أين أنت؟ لا أراك');
      expect(world.chat, hasLength(2));
      await wait(tester, 6000);
      expect(shows('أنا عند الباب'), findsOneWidget, reason: screen(tester));
      final [first, second] = heights(tester, ['أنا عند الباب', 'أين أنت؟ لا أراك']);
      expect(first, lessThan(second));
    });

    for (final (what, long) in [
      ('5 seconds', const Duration(seconds: 5)),
      ('longer than anybody waits', const Duration(minutes: 1)),
    ]) {
      testWidgets('AC-7 an answer that takes $what: the words stand there meanwhile, and arrive once', (
        tester,
      ) async {
        final world = await onRide(tester);
        await press(tester, _write);
        world.takes['POST rides/ID/messages'] = long;
        await writes(tester, 'أنا أمام الباب');
        expect(shows('أنا أمام الباب'), findsOneWidget);
        expect(screen(tester), isNot(contains(_waits)));
        await wait(tester, 20000);
        world.takes.clear();
        await wait(tester, 6000);
        expect(world.mine, ['أنا أمام الباب']);
        expect(shows('أنا أمام الباب'), findsOneWidget);
        await wait(tester, 60000);
      });
    }

    testWidgets('AC-8 a message shows its words over the ride of the customer until it is read', (
      tester,
    ) async {
      final world = await onRide(tester, isRiding: true);
      world.says('الطريق مزدحم');
      await soon(tester);
      expect(screen(tester), contains('الطريق مزدحم'));
      world.says('نصل بعد قليل');
      await soon(tester);
      expect(screen(tester), contains('نصل بعد قليل'));
      expect(screen(tester), contains('رسالتان'));
      expect(world.readTo, 0, reason: 'nobody has read them');
      await press(tester, 'رد');
      await soon(tester);
      expect(world.readTo, 2);
      await back(tester);
      expect(shows('رد'), findsNothing);
      expect(screen(tester), isNot(contains('نصل بعد قليل')));
      expect(screen(tester), contains('تصل خلال'));
    });

    testWidgets('AC-8 the same over the drive of the captain, and a phone in a pocket reads nothing', (
      tester,
    ) async {
      final world = CaptainWriting();
      await onTheWay(tester, world: world);
      world.says('أنا عند الباب الثاني');
      await soon(tester);
      expect(screen(tester), contains('أنا عند الباب الثاني'));
      await press(tester, 'رد');
      await soon(tester);
      expect(world.readTo, 1);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      world.says('هل تراني؟');
      await soon(tester);
      expect(world.readTo, 1);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await soon(tester);
      expect(shows('هل تراني؟'), findsOneWidget);
      expect(world.readTo, 2);
      await back(tester);
      expect(screen(tester), contains('لا أستطيع الوصول'));
    });

    testWidgets('AC-8 at the door and in the car as well', (tester) async {
      final world = CaptainWriting();
      final app = await onTheWay(tester, world: world);
      await app.phone.standAt(meeting);
      await press(tester, 'وصلت');
      await wait(tester, 1000);
      expect(find.bySemanticsLabel(_write), findsOneWidget);
      world.says('دقيقتان');
      await soon(tester);
      expect(screen(tester), contains('دقيقتان'));
      await typeCode(tester, world.code);
      expect(screen(tester), contains('دقيقتان'));
      expect(find.bySemanticsLabel(_write), findsNothing);
    });
  });

  group('writing to the team', () {
    testWidgets('AC-3 AC-4 what is written arrives, waits for somebody, and the answer has a name', (
      tester,
    ) async {
      final world = CustomerWriting();
      await open(tester, world: world);
      await press(tester, 'المساعدة');
      await press(tester, 'اكتب لفريق نوينا');
      await writes(tester, 'نسيت مظلتي أمس');
      await soon(tester);
      expect([for (final one in world.team) one.text], ['نسيت مظلتي أمس']);
      expect(screen(tester), contains('وصلتنا رسالتك'));
      world.answers('وجدناها عند الكابتن');
      await soon(tester);
      expect(shows('وجدناها عند الكابتن'), findsOneWidget);
      expect(screen(tester), contains('ريم من نوينا'));
      expect(screen(tester), isNot(contains('وصلتنا رسالتك')));
    });

    testWidgets('AC-4 an answer that comes later is seen from the bar, until it is read', (tester) async {
      final semantics = tester.ensureSemantics();
      final world = CaptainWriting();
      await atWork(tester, world: world);
      await press(tester, 'المساعدة');
      await press(tester, 'اكتب لفريق نوينا');
      await writes(tester, 'لا تصلني طلبات');
      await back(tester);
      await press(tester, 'العمل');
      world.answers('جرّب الآن');
      await wait(tester, 12000);
      expect(says(tester, 'وصلك جواب من فريق نوينا'), isTrue);
      await press(tester, 'المساعدة');
      await press(tester, 'اكتب لفريق نوينا');
      expect(shows('جرّب الآن'), findsOneWidget);
      await soon(tester);
      await back(tester);
      expect(says(tester, 'وصلك جواب من فريق نوينا'), isFalse);
      semantics.dispose();
    });

    testWidgets('AC-3 without internet it waits, also when the app is closed', (tester) async {
      final world = CustomerWriting();
      await open(tester, world: world);
      await press(tester, 'المساعدة');
      await press(tester, 'اكتب لفريق نوينا');
      world.isCut = true;
      await writes(tester, 'أين وصل طلبي؟');
      await wait(tester, 4000);
      expect(shows(_waits), findsOneWidget, reason: screen(tester));
      await close(tester);
      world.isCut = false;
      await open(tester, world: world, again: true);
      await wait(tester, 5000);
      expect([for (final one in world.team) one.text], ['أين وصل طلبي؟']);
    });
  });

  group('how a ride was', () {
    /// The ride is paid, and its receipt has said everything.
    Future<CustomerWriting> paid(WidgetTester tester) async {
      final world = await onRide(tester, isRiding: true);
      world.finish();
      await wait(tester, 7000);
      return world;
    }

    Finder star(int number) => find.bySemanticsLabel(RegExp('^$number من 5')).last;
    Future<void> choose(WidgetTester tester, int number) async {
      await tester.ensureVisible(star(number));
      await tester.tap(star(number));
      await wait(tester, 900);
    }

    testWidgets('AC-9 the customer says it on the receipt, once', (tester) async {
      final world = await paid(tester);
      expect(screen(tester), contains('كيف كانت رحلتك مع أحمد؟'));
      expect(shows('لاحقًا'), findsOneWidget);
      await choose(tester, 5);
      await press(tester, 'سيارة نظيفة');
      await press(tester, 'أرسل التقييم');
      expect(world.ratings.single['stars'], 5);
      expect(world.ratings.single['tags'], ['clean_car']);
      expect(screen(tester), contains('شكرًا لك'));
      expect(shows('أرسل التقييم'), findsNothing);
      await press(tester, 'تمام');
      expect(screen(tester), contains('إلى أين يا خالد؟'));
    });

    testWidgets('AC-9 other words belong to a bad ride, and a low one says who reads it', (tester) async {
      final world = await paid(tester);
      await choose(tester, 5);
      await press(tester, 'سيارة نظيفة');
      await choose(tester, 2);
      expect(shows('سيارة نظيفة'), findsNothing);
      expect(screen(tester), contains('نقرأ كل تقييم منخفض'));
      await press(tester, 'قيادة مسرعة');
      await press(tester, 'أرسل التقييم');
      expect(world.ratings.single['stars'], 2);
      expect(world.ratings.single['tags'], ['fast_driving']);
    });

    testWidgets('AC-9 a lost answer, a line that is cut and another phone never make two of it', (
      tester,
    ) async {
      final world = await paid(tester);
      await choose(tester, 4);
      world.isCut = true;
      await press(tester, 'أرسل التقييم');
      expect(screen(tester), isNot(contains('شكرًا لك')));
      expect(shows('أرسل التقييم'), findsNothing, reason: 'it needs the internet and says so');
      world
        ..isCut = false
        ..losesAnswer = 'POST rides/ID/rating';
      await wait(tester, 7000);
      await press(tester, 'أرسل التقييم');
      expect(screen(tester), isNot(contains('شكرًا لك')));
      await wait(tester, 7000);
      await press(tester, 'أرسل التقييم');
      expect(world.ratings, hasLength(1));
      expect(screen(tester), contains('شكرًا لك'));
    });

    testWidgets('AC-9 later: from the ride of before, until its last day', (tester) async {
      final now = DateTime.now();
      final world = CustomerWriting();
      Json before(int number, int days) => {
        ...world.past(number, hospital, at: now.subtract(Duration(days: days))),
        ...{'myRating': null, 'rateUntil': now.add(Duration(days: 7 - days)).toUtc().toIso8601String()},
      };
      world.rides = [before(1038, 2), before(1030, 9)];
      await open(tester, world: world);
      await press(tester, 'رحلاتي');
      await tester.tap(shows('مستشفى الحكمة التخصصي').first);
      await wait(tester, 1100);
      expect(screen(tester), contains('كيف كانت رحلتك مع أحمد؟'));
      expect(screen(tester), contains('يمكنك التقييم حتى'));
      await choose(tester, 5);
      await press(tester, 'أرسل التقييم');
      expect(world.ratings, hasLength(1));
      expect(screen(tester), contains('شكرًا لك'));
      await back(tester);
      await tester.tap(shows('مستشفى الحكمة التخصصي').last);
      await wait(tester, 1100);
      expect(screen(tester), isNot(contains('كيف كانت رحلتك')), reason: 'nine days are too many');
    });

    testWidgets('AC-9 the captain says it on the receipt, and the work goes on without it', (tester) async {
      final world = CaptainWriting();
      final app = await onTheWay(tester, world: world);
      await app.phone.standAt(meeting);
      await press(tester, 'وصلت');
      await wait(tester, 1000);
      await typeCode(tester, world.code);
      await app.phone.standAt(hospital);
      await press(tester, 'وصلنا');
      await wait(tester, 900);
      await press(tester, 'استلمت 160 ل.س');
      await wait(tester, 5000);
      expect(screen(tester), contains('كيف كان خالد؟'));
      expect(shows('أكمل العمل'), findsOneWidget);
      await choose(tester, 5);
      await press(tester, 'كان جاهزًا');
      await press(tester, 'أرسل التقييم');
      expect(world.ratings.single['tags'], ['was_ready']);
      expect(screen(tester), contains('شكرًا لك'));
      await press(tester, 'أكمل العمل');
      expect(screen(tester), contains('تنتظر الطلب التالي'));
    });

    testWidgets('AC-10 beside a name stands the average, or «جديد» until there is one', (tester) async {
      final world = await onRide(tester);
      expect(shows('جديد'), findsOneWidget, reason: screen(tester));
      world.average(4.9);
      await soon(tester);
      expect(shows('جديد'), findsNothing);
      expect(shows('4.9'), findsOneWidget);
    });

    testWidgets('AC-10 the captain sees it on the order', (tester) async {
      final world = CaptainWriting();
      await atWork(tester, world: world);
      world.order(seconds: 60);
      await wait(tester, 1500);
      expect(shows('جديد'), findsOneWidget, reason: screen(tester));
      world
        ..offer = {
          ...world.offer!,
          'customer': {'firstName': 'خالد', 'rides': 12, 'rating': 4.6},
        }
        ..tell();
      await soon(tester);
      expect(shows('4.6'), findsOneWidget, reason: screen(tester));
    });

    testWidgets('AC-10 AC-11 the captain reads what all say together, and a new one when it begins', (
      tester,
    ) async {
      final world = CaptainWriting();
      await atWork(tester, world: world);
      await press(tester, 'حسابي');
      await press(tester, 'تقييمي');
      expect(screen(tester), contains('4.9'));
      expect(screen(tester), contains('سيارة نظيفة'));
      expect(screen(tester), contains('41'));
      await back(tester);
      world.ownRating = {...world.ownRating, 'average': null, 'count': 3, 'tags': <Json>[]};
      await press(tester, 'تقييمي');
      await soon(tester);
      expect(screen(tester), isNot(contains('4.9')));
      expect(screen(tester), contains('5 تقييمات'));
    });
  });

  group('AC-12 every page', () {
    for (final (setting, textSize) in [
      (Brightness.light, 1.0),
      (Brightness.dark, 1.0),
      (Brightness.light, 2.0),
      (Brightness.dark, 2.0),
    ]) {
      final look = '${setting.name}, text × $textSize';

      testWidgets('of a message that was lost, $look', (tester) async {
        final world = await onRide(tester, setting: setting, textSize: textSize, still: true);
        await press(tester, _write);
        world.isCut = true;
        await writes(tester, 'انتظرني عند الصيدلية من فضلك، أنزل بعد دقيقتين');
        await back(tester);
        world
          ..change({'state': 'searching', 'captain': null, 'code': null})
          ..isCut = false;
        await wait(tester, 9000);
        await complete(tester, 'a lost message');
      });

      testWidgets('of the customer, $look', (tester) async {
        final world = await onRide(tester, setting: setting, textSize: textSize, still: true);
        await complete(tester, 'write to him');
        await press(tester, _write);
        await complete(tester, 'an empty conversation');
        await writes(tester, 'أنا قادم');
        world.says('أنا عند باب المسجد. السيارة صفراء، والموقف ضيق، فلا تتأخر من فضلك');
        await soon(tester);
        await complete(tester, 'a conversation');
        world.isCut = true;
        await writes(tester, 'أرى سيارتك');
        await wait(tester, 4000);
        await complete(tester, 'without internet');
        world.isCut = false;
        await wait(tester, 7000);
        await back(tester);
        world.says('هل أنت قريب؟');
        await soon(tester);
        await complete(tester, 'a message comes');
        world.arrive();
        await soon(tester);
        await complete(tester, 'a message at the car');
        world.start();
        await soon(tester);
        await complete(tester, 'a message in the car');
        await press(tester, 'رد');
        world.isCut = true;
        await writes(tester, 'وصلت رسالتي متأخرة');
        world
          ..finish()
          ..isCut = false;
        await wait(tester, 7000);
        await complete(tester, 'closed');
        await press(tester, 'اكتب لفريق نوينا');
        await complete(tester, 'the team');
        await writes(tester, 'نسيت مظلتي');
        await soon(tester);
        await complete(tester, 'the team has it');
        world.answers('وجدناها عند الكابتن أحمد، ونوصلها إليك اليوم.');
        await soon(tester);
        await complete(tester, 'the team answers');
        await back(tester);
        await complete(tester, 'the receipt asks');
        await tester.ensureVisible(find.bySemanticsLabel(RegExp('^2 من 5')).last);
        await tester.tap(find.bySemanticsLabel(RegExp('^2 من 5')).last);
        await wait(tester, 600);
        await press(tester, 'قيادة مسرعة');
        await complete(tester, 'two stars');
        await press(tester, 'أرسل التقييم');
        await complete(tester, 'thank you');
      });

      testWidgets('of the captain, $look', (tester) async {
        final world = CaptainWriting();
        final app = await captain.open(
          tester,
          world: world,
          setting: setting,
          textSize: textSize,
          still: true,
        );
        await press(tester, 'حسابي');
        await press(tester, 'تقييمي');
        await complete(tester, 'my rating');
        await back(tester);
        world.ownRating = {...world.ownRating, 'average': null, 'count': 3, 'tags': <Json>[]};
        await press(tester, 'تقييمي');
        await complete(tester, 'my rating, new');
        await back(tester);
        await press(tester, 'العمل');
        await press(tester, 'ابدأ العمل');
        await app.phone.standAt(market);
        world.order(seconds: 60);
        await wait(tester, 1500);
        await complete(tester, 'an order of somebody new');
        await press(tester, 'أقبل الرحلة');
        await wait(tester, 1200);
        await complete(tester, 'on the way');
        world.says('أنا عند الباب الثاني، خلف الصيدلية');
        await soon(tester);
        await complete(tester, 'a message on the way');
        await press(tester, 'رد');
        await writes(tester, 'أين تقف؟');
        await complete(tester, 'a conversation');
        world.isCut = true;
        await writes(tester, 'السيارة صفراء');
        await wait(tester, 20000);
        await complete(tester, 'without internet');
        world.isCut = false;
        await wait(tester, 7000);
        await back(tester);
        await app.phone.standAt(meeting);
        await press(tester, 'وصلت');
        await wait(tester, 1000);
        await complete(tester, 'at the door');
        world.says('دقيقتان وأنزل');
        await soon(tester);
        await complete(tester, 'a message at the door');
        await typeCode(tester, world.code);
        await complete(tester, 'a message in the car');
        await app.phone.standAt(hospital);
        await press(tester, 'وصلنا');
        await wait(tester, 900);
        await press(tester, 'استلمت 160 ل.س');
        await wait(tester, 5000);
        await complete(tester, 'the receipt asks');
        await tester.ensureVisible(find.bySemanticsLabel(RegExp('^3 من 5')).last);
        await tester.tap(find.bySemanticsLabel(RegExp('^3 من 5')).last);
        await wait(tester, 600);
        await press(tester, 'تأخر عليّ');
        await complete(tester, 'three stars');
        await press(tester, 'أرسل التقييم');
        await complete(tester, 'thank you');
      });
    }
  });
}
