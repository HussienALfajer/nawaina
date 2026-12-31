// S-025, AC-4 to AC-6, AC-8, AC-9, AC-11 and AC-12: customer and captain call each other inside the app. Sentences 14
// and 15 of what the owner approved. That two phones hear each other is proved in apps/server/acceptance/calls.
import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';

import 'calls_world.dart';
import 'customer_test.dart' show complete;
import 'customer_world.dart';
import 'safety_world.dart';
import 'writing_test.dart' show soon;

const _call = 'اتصل';
const _team = 'اتصل بفريق نوينا';
const _calling = 'جارٍ الاتصال…';
const _again = 'جارٍ إعادة الاتصال…';
const _end = 'إنهاء';

/// Khaled has pressed «اتصل».
Future<(CustomerCalling, Customer, InventedPhone)> khaledCalls(
  WidgetTester tester, {
  void Function(CustomerCalling world)? before,
}) async {
  final phone = inventedPhone();
  final (world, app) = await khaledWaits(tester, before: before);
  await press(tester, _call);
  return (world, app, phone);
}

/// Ahmad has answered, and both hear each other.
Future<(CustomerCalling, Customer, InventedPhone)> theyTalk(WidgetTester tester) async {
  final (world, app, phone) = await khaledCalls(tester);
  world.otherRings();
  phone.line.listener.onSound(CallSound.clear);
  world.otherAnswers();
  await soon(tester);
  return (world, app, phone);
}

void main() {
  setUpAll(loadFont);

  group('the customer calls', () {
    testWidgets('AC-5 it connects while it rings, and the voice goes only once somebody answers', (
      tester,
    ) async {
      final (world, _, phone) = await khaledCalls(tester);
      expect(phone.asked, 1);
      expect(screen(tester), contains(_calling));
      expect(screen(tester), contains('أحمد'));
      expect(screen(tester), contains('لا يظهر رقمك للكابتن.'));
      expect(screen(tester), contains('مكالمة عبر نوينا'));
      final line = phone.line;
      expect(line.setUp.isCaller, isTrue);
      expect(line.setUp.urls, hasLength(2));
      line.listener
        ..onSay(1, 'offer', 'an offer')
        ..onSay(1, 'candidate', 'a way');
      await wait(tester, 500);
      expect(world.toOther, ['1 offer an offer', '1 candidate a way']);
      world
        ..otherRings()
        ..otherSays('answer', 'an answer');
      await soon(tester);
      expect(line.heard, ['1 answer an answer']);
      expect(line.isRingingBack, isTrue);
      expect(screen(tester), contains('يرن الآن…'));
      expect(line.speaks, isFalse, reason: 'nobody is heard before the answer');
      world.otherAnswers();
      await soon(tester);
      expect(line.speaks, isTrue);
      expect(line.isRingingBack, isFalse);
      expect(line.heard, hasLength(1), reason: 'what was heard once is not heard again');
      expect(screen(tester), isNot(contains(_calling)));
      expect(screen(tester), matches(RegExp(r'0:0\d')));

      await press(tester, _end);
      expect(world.callSteps, ['end done']);
      expect(line.isClosed, isTrue);
      expect(phone.lines, hasLength(1));
      expect(shows(_end), findsNothing);
    });

    testWidgets('AC-5 a phone that is not reached: the caller reads it, and can reach the team or write', (
      tester,
    ) async {
      final (world, app, phone) = await khaledCalls(tester);
      world.ends('not_reachable');
      await soon(tester);
      expect(screen(tester), contains('تعذّر الوصول إلى أحمد'));
      expect(screen(tester), contains('قد يكون الهاتف بلا إنترنت أو التطبيق مغلقًا'));
      expect(screen(tester), contains('يوصل فريق نوينا رسالتك إلى أحمد.'));
      expect(shows('أعد الاتصال'), findsNothing, reason: 'the same would happen again at once');
      expect(phone.line.isClosed, isTrue);
      await press(tester, _team);
      expect(app.phone.dialled, [teamPhone]);
      await press(tester, 'أرسل رسالة');
      expect(find.byType(EditableText), findsOneWidget);
    });

    testWidgets('AC-5 nobody answers: «لا يوجد رد», and a second try is one press away', (tester) async {
      final (world, _, phone) = await khaledCalls(tester);
      world
        ..otherRings()
        ..ends('no_answer');
      await soon(tester);
      expect(screen(tester), contains('لا يوجد رد'));
      // Also true for whoever was refused, which the caller is never told.
      expect(screen(tester), contains('أعد الاتصال بعد قليل أو أرسل رسالة.'));
      expect(shows(_team), findsOneWidget);
      await press(tester, 'أعد الاتصال');
      expect(screen(tester), contains(_calling));
      expect(phone.lines, hasLength(2));
      await press(tester, _end);
      expect(world.callSteps.last, startsWith('end'));
      expect(world.call!['how'], 'withdrawn');
      expect(shows('راسله'), findsOneWidget, reason: 'whoever hangs up is back on the ride');
    });

    testWidgets('AC-6 both press at once: this phone lost, and it rings here', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.refuses['POST rides/ID/calls'] = (409, {'code': 'call_running'});
      world.isCalled();
      // The state is still on its way when the finger comes down.
      await tester.tap(shows(_call).last);
      await soon(tester);
      expect(screen(tester), contains('مكالمة واردة من الكابتن'));
      expect(phone.ringing, isNotNull);
      await press(tester, 'رد');
      expect(world.callSteps, containsAllInOrder(['rings', 'answer']));
      expect(phone.line.speaks, isTrue);
    });

    testWidgets('AC-6 the ride ends while they talk: both read why it stopped', (tester) async {
      final (world, _, phone) = await theyTalk(tester);
      world
        ..ends('ride_over')
        ..change({'state': 'cancelled', 'endedBy': 'captain', 'code': null});
      await soon(tester);
      expect(phone.line.isClosed, isTrue);
      expect(shows(_end), findsNothing);
    });
  });

  group('the network', () {
    testWidgets('AC-4 gone for 8 seconds: both read it, and the call goes on', (tester) async {
      final (world, _, phone) = await theyTalk(tester);
      phone.line.listener.onSound(CallSound.gone);
      await wait(tester, 500);
      expect(screen(tester), contains(_again));
      await wait(tester, 7500);
      expect(phone.line.isClosed, isFalse);
      phone.line.listener.onSound(CallSound.clear);
      await wait(tester, 500);
      expect(screen(tester), isNot(contains(_again)));
      expect(world.callSteps, isEmpty);
      // Another one counts from its own beginning.
      phone.line.listener.onSound(CallSound.gone);
      await wait(tester, 15000);
      expect(phone.line.isClosed, isFalse);
    });

    testWidgets('AC-4 gone for 25 seconds, the internet too: it has ended, and the team is one press away', (
      tester,
    ) async {
      final (world, app, phone) = await theyTalk(tester);
      world.isCut = true;
      phone.line.listener.onSound(CallSound.gone);
      await wait(tester, 19000);
      expect(phone.line.isClosed, isFalse);
      await wait(tester, 6000);
      expect(phone.line.isClosed, isTrue);
      expect(screen(tester), contains('انقطع الاتصال'));
      expect(screen(tester), contains('تعذّرت إعادة الاتصال. تحقق من الإنترنت ثم أعد المحاولة.'));
      await press(tester, _team);
      expect(app.phone.dialled, [teamPhone]);
      // The server hears of it once there is a way, or the ride could have no other call.
      world.isCut = false;
      await wait(tester, 8000);
      expect(world.callSteps, ['end lost']);
    });

    testWidgets('AC-4 the other phone lost it first: the same words here', (tester) async {
      final (world, _, phone) = await theyTalk(tester);
      phone.line.listener.onSound(CallSound.gone);
      await wait(tester, 15000);
      world.ends('lost');
      await soon(tester);
      expect(screen(tester), contains('انقطع الاتصال'));
      expect(shows(_team), findsOneWidget);
      expect(world.callSteps, isEmpty);
    });

    testWidgets('a weak network says so, and nothing stops', (tester) async {
      final (_, _, phone) = await theyTalk(tester);
      phone.line.listener.onSound(CallSound.weak);
      await wait(tester, 500);
      expect(screen(tester), contains('الاتصال ضعيف'));
      phone.line.listener.onSound(CallSound.clear);
      await wait(tester, 500);
      expect(screen(tester), isNot(contains('الاتصال ضعيف')));
    });

    testWidgets('without internet nothing rings in vain, and the team can be called', (tester) async {
      final phone = inventedPhone();
      final (world, app) = await khaledWaits(tester);
      world.isCut = true;
      await wait(tester, 20000);
      await press(tester, _call);
      expect(screen(tester), contains('لا يوجد اتصال بالإنترنت'));
      expect(phone.lines, isEmpty);
      await press(tester, _team);
      expect(app.phone.dialled, [teamPhone]);
    });
  });

  group('a server that cannot at the moment', () {
    testWidgets('the end is told again until it has arrived, and the next call goes through', (tester) async {
      final (world, _, _) = await khaledCalls(tester);
      world.failsOnce.add('end');
      await press(tester, _end);
      expect(world.call!['endedAt'], isNull);
      await wait(tester, 4000);
      expect(world.callSteps, ['end done']);
      expect(world.call!['endedAt'], isNotNull);
      await press(tester, _call);
      expect(screen(tester), contains(_calling));
    });

    testWidgets('«رد» and the ringing are told again too, and the call begins', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.failsOnce.addAll(['rings', 'answer']);
      world.isCalled();
      await wait(tester, 5000);
      expect(world.callSteps, ['rings']);
      await press(tester, 'رد');
      await wait(tester, 2000);
      expect(world.callSteps, ['rings', 'answer']);
      expect(phone.line.isClosed, isFalse);
      expect(shows(_end), findsOneWidget);
    });

    testWidgets('«رد» that never arrives ends with words, and not with a page that is gone', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.isCalled();
      await soon(tester);
      world.isCut = true;
      await press(tester, 'رد');
      await wait(tester, 50000);
      expect(screen(tester), contains('انقطع الاتصال'));
      expect(phone.line.isClosed, isTrue);
    });
  });

  group('somebody calls', () {
    testWidgets('AC-5 the phone rings, says who it is, and tells the caller that it rings', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.isCalled();
      await soon(tester);
      expect(screen(tester), contains('مكالمة واردة من الكابتن'));
      expect(screen(tester), contains('أحمد'));
      expect(phone.ringing, contains('أحمد'));
      expect(world.callSteps, ['rings']);
      expect(phone.line.setUp.isCaller, isFalse);
      expect(phone.line.speaks, isFalse, reason: 'the microphone is closed until somebody answers');
      expect(phone.asked, 0);
      await press(tester, 'رد');
      expect(phone.ringing, isNull);
      expect(phone.asked, 1);
      expect(phone.line.speaks, isTrue);
      expect(world.callSteps, ['rings', 'answer']);
      expect(shows(_end), findsOneWidget);
    });

    testWidgets('AC-5 refused, and no missed call for whoever refused', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.isCalled();
      await soon(tester);
      await press(tester, 'رفض');
      expect(world.callSteps, ['rings', 'refuse']);
      expect(phone.ringing, isNull);
      expect(phone.line.isClosed, isTrue);
      await soon(tester);
      expect(screen(tester), isNot(contains('مكالمة فائتة')));
    });

    testWidgets('AC-5 «رسالة» refuses it and opens the conversation', (tester) async {
      inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.isCalled();
      await soon(tester);
      await press(tester, 'رسالة');
      expect(world.callSteps, ['rings', 'refuse']);
      expect(find.byType(EditableText), findsOneWidget);
    });

    for (final how in ['no_answer', 'withdrawn', 'not_reachable']) {
      testWidgets('AC-5 $how leaves a missed call with who and when, and one press calls back', (
        tester,
      ) async {
        final phone = inventedPhone();
        final (world, _) = await khaledWaits(tester);
        world.isCalled();
        if (how != 'not_reachable') await soon(tester);
        world.ends(how);
        await soon(tester);
        expect(phone.ringing, isNull);
        expect(screen(tester), matches(RegExp(r'مكالمة فائتة من أحمد، \d{1,2}:\d{2}')));
        await press(tester, 'أعد الاتصال');
        expect(world.call!['isMine'], isTrue);
        expect(phone.line.setUp.isCaller, isTrue);
        await press(tester, _end);
        await soon(tester);
        expect(screen(tester), isNot(contains('مكالمة فائتة')));
      });
    }

    testWidgets('a missed call is put away, and a message answers it too', (tester) async {
      inventedPhone();
      final (world, _) = await khaledWaits(tester);
      Future<void> miss() async {
        world.isCalled();
        await soon(tester);
        world.ends('withdrawn');
        await soon(tester);
        expect(screen(tester), contains('مكالمة فائتة من أحمد'));
      }

      await miss();
      await press(tester, 'إغلاق');
      expect(screen(tester), isNot(contains('مكالمة فائتة')));
      await miss();
      await press(tester, 'راسله');
      // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
      await tester.binding.handlePopRoute();
      await soon(tester);
      expect(screen(tester), isNot(contains('مكالمة فائتة')));
    });

    testWidgets('the page of an alarm stays in front, and the call has a line above it', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.isCalled();
      await soon(tester);
      expect(screen(tester), contains('لا نخبر الكابتن بذلك'));
      expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
      expect(screen(tester), contains('مكالمة واردة من الكابتن'));
      await press(tester, 'رد');
      expect(phone.line.speaks, isTrue);
      expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
      await press(tester, _end);
      expect(phone.line.isClosed, isTrue);
    });

    testWidgets('AC-4 that line says how the call stands, and that it is over', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.isCalled();
      await soon(tester);
      await press(tester, 'رد');
      phone.line.listener.onSound(CallSound.gone);
      await wait(tester, 500);
      expect(screen(tester), contains('جارٍ إعادة الاتصال'));
      await wait(tester, 21000);
      expect(screen(tester), contains('انقطع الاتصال'));
      expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
      await press(tester, 'إغلاق');
      expect(screen(tester), isNot(contains('انقطع الاتصال')));
      expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
    });

    testWidgets('AC-9 a message instead, from the page of an alarm: refused, and the words can be written', (
      tester,
    ) async {
      inventedPhone().allows = false;
      final (world, _) = await khaledWaits(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.isCalled();
      await soon(tester);
      await press(tester, 'رد');
      await press(tester, 'أرسل رسالة');
      expect(world.callSteps, ['rings', 'refuse']);
      expect(find.byType(EditableText).hitTestable(), findsOneWidget);
    });

    testWidgets('and for the captain', (tester) async {
      inventedPhone();
      final (world, _) = await ahmadComes(tester);
      await pressHelp(tester);
      await press(tester, 'اتصل بالشرطة');
      world.isCalled();
      await soon(tester);
      expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
      await press(tester, 'رفض');
      expect(world.callSteps.last, 'refuse');
      expect(shows('اتصل بالشرطة').hitTestable(), findsOneWidget);
    });

    testWidgets('a call that runs and of which this app knows nothing any more is ended', (tester) async {
      inventedPhone();
      final (world, _) = await khaledWaits(
        tester,
        // The app was closed in the middle of it.
        before: (world) => world
          ..isCalled()
          ..otherAnswers(),
      );
      await soon(tester);
      expect(world.callSteps, ['end lost']);
    });
  });

  group('the captain', () {
    testWidgets('AC-8 his call begins on the loudspeaker, and that of the customer at the ear', (
      tester,
    ) async {
      final phone = inventedPhone();
      final (world, _) = await ahmadComes(tester);
      await press(tester, _call);
      expect(phone.line.setUp.isLoud, isTrue);
      expect(screen(tester), contains('لا يظهر رقمك للزبون.'));
      phone.line.listener.onWay(CallWay.loudspeaker);
      world
        ..otherRings()
        ..otherAnswers();
      await soon(tester);
      expect(_isOn('مكبر الصوت'), isTrue);
      await press(tester, 'مكبر الصوت');
      expect(phone.line.isLoud, isFalse);

      // Another phone, and not the same app with another person.
      await tester.pumpWidget(const SizedBox());
      final (_, _, his) = await khaledCalls(tester);
      expect(his.line.setUp.isLoud, isFalse);
      expect(_isOn('مكبر الصوت'), isFalse);
    });

    testWidgets('AC-8 a headset wins, and the page shows it', (tester) async {
      final phone = inventedPhone();
      await ahmadComes(tester);
      await press(tester, _call);
      phone.line.listener.onWay(CallWay.headset);
      await wait(tester, 300);
      expect(_isOn('مكبر الصوت'), isFalse);
    });

    testWidgets('AC-5 a call comes while he drives', (tester) async {
      final phone = inventedPhone();
      final (world, app) = await ahmadComes(tester);
      world.isCalled();
      await soon(tester);
      expect(screen(tester), contains('مكالمة واردة من الزبون'));
      expect(screen(tester), contains('نقطة الالتقاء: مسجد قباء'));
      expect(phone.ringing, contains('خالد'));
      expect(app.phone.ringing, isNull, reason: 'it does not ring like an order');
      await press(tester, 'رد');
      expect(phone.line.setUp.isLoud, isTrue);
    });
  });

  group('the voice', () {
    testWidgets('AC-8 muted and heard again, and the call goes on', (tester) async {
      final (world, _, phone) = await theyTalk(tester);
      await press(tester, 'كتم الصوت');
      expect(phone.line.isMuted, isTrue);
      expect(_isOn('كتم الصوت'), isTrue);
      await press(tester, 'كتم الصوت');
      expect(phone.line.isMuted, isFalse);
      expect(world.callSteps, isEmpty);
    });

    testWidgets('AC-8 muted before the other phone is there: it stays muted', (tester) async {
      final phone = inventedPhone();
      final (world, _) = await khaledWaits(tester);
      world.holdsCall = Completer<void>();
      await tester.tap(shows(_call).last);
      await soon(tester);
      expect(phone.lines, isEmpty);
      await press(tester, 'كتم الصوت');
      await press(tester, 'مكبر الصوت');
      world.holdsCall!.complete();
      await soon(tester);
      expect(phone.line.isMuted, isTrue);
      expect(phone.line.setUp.isLoud, isTrue);
      expect(_isOn('كتم الصوت'), isTrue);
    });

    testWidgets('AC-9 an ordinary call ends ours, and the page says so', (tester) async {
      final (world, _, phone) = await theyTalk(tester);
      phone.line.listener.onOrdinaryCall();
      await wait(tester, 1000);
      expect(world.callSteps, ['end phone_call']);
      expect(phone.line.isClosed, isTrue);
      expect(screen(tester), contains('انتهت المكالمة'));
      expect(screen(tester), contains('وردت مكالمة هاتفية عادية.'));
      await wait(tester, 2500);
      expect(screen(tester), isNot(contains('انتهت المكالمة')));
    });

    testWidgets('AC-9 an ordinary call before anybody answered: the page says why ours is gone', (
      tester,
    ) async {
      final (world, _, phone) = await khaledCalls(tester);
      phone.line.listener.onOrdinaryCall();
      await wait(tester, 1000);
      expect(world.callSteps, ['end phone_call']);
      expect(screen(tester), contains('وردت مكالمة هاتفية عادية.'));
      await wait(tester, 2500);
      expect(screen(tester), isNot(contains('وردت مكالمة هاتفية عادية.')));
    });

    testWidgets('the other one hangs up: the page says so for a moment and leaves by itself', (tester) async {
      final (world, _, _) = await theyTalk(tester);
      world.ends('done');
      await _until(tester, () => screen(tester).contains('انتهت المكالمة'));
      await wait(tester, 3000);
      expect(shows('راسله').hitTestable(), findsOneWidget);
    });

    testWidgets('a voice that is late after «رد» is on its way, and the page says so', (tester) async {
      final (world, _, phone) = await khaledCalls(tester);
      world
        ..otherRings()
        ..otherAnswers();
      await wait(tester, 2000);
      expect(screen(tester), contains('جارٍ توصيل الصوت…'));
      phone.line.listener.onSound(CallSound.clear);
      await wait(tester, 500);
      expect(screen(tester), isNot(contains('جارٍ توصيل الصوت…')));
    });

    testWidgets('AC-9 without the microphone it says where to allow it, and calls nobody', (tester) async {
      final phone = inventedPhone()..allows = false;
      final (world, _) = await khaledWaits(tester);
      await press(tester, _call);
      expect(screen(tester), contains('اسمح باستخدام الميكروفون'));
      expect(screen(tester), contains('لا نسجّل المكالمات. نحفظ وقتها ومدتها فقط.'));
      expect(world.call, isNull);
      await press(tester, 'افتح الإعدادات');
      expect(phone.settings, 1);
    });

    testWidgets('AC-9 whoever is called without the microphone reads the same, and the call still waits', (
      tester,
    ) async {
      final phone = inventedPhone()..allows = false;
      final (world, _) = await khaledWaits(tester);
      world.isCalled();
      await soon(tester);
      await press(tester, 'رد');
      expect(screen(tester), contains('اسمح باستخدام الميكروفون'));
      expect(world.callSteps, ['rings']);
      phone.allows = true;
      await goBehind(tester);
      await comeBack(tester);
      await press(tester, 'رد');
      expect(world.callSteps, ['rings', 'answer']);
    });

    testWidgets('«أرسل رسالة» on that sheet refuses the call and opens the conversation', (tester) async {
      inventedPhone().allows = false;
      final (world, _) = await khaledWaits(tester);
      world.isCalled();
      await soon(tester);
      await press(tester, 'رد');
      await press(tester, 'أرسل رسالة');
      expect(world.callSteps, ['rings', 'refuse']);
      expect(find.byType(EditableText).hitTestable(), findsOneWidget);
    });

    testWidgets('AC-9 behind a dark screen the call goes on', (tester) async {
      final (world, _, phone) = await theyTalk(tester);
      await goBehind(tester);
      await wait(tester, 5000);
      expect(phone.line.isClosed, isFalse);
      await comeBack(tester);
      expect(shows(_end), findsOneWidget);
      expect(world.callSteps, isEmpty);
    });
  });

  group('AC-11 switched off', () {
    testWidgets('«اتصل» leads to the team, for the customer', (tester) async {
      final phone = inventedPhone();
      final (world, app) = await khaledWaits(tester, before: (world) => world.canCall = false);
      await press(tester, _call);
      expect(world.call, isNull);
      expect(phone.asked, 0);
      expect(screen(tester), contains('يوصل فريق نوينا رسالتك إلى أحمد.'));
      await press(tester, _team);
      expect(app.phone.dialled, [teamPhone]);
    });

    testWidgets('and for the captain', (tester) async {
      inventedPhone();
      final (world, app) = await ahmadComes(tester);
      world
        ..canCall = false
        ..ride = {...world.ride!}
        ..tell();
      await soon(tester);
      await press(tester, _call);
      expect(world.call, isNull);
      await press(tester, _team);
      expect(app.hands.dialled, [teamPhone]);
    });
  });

  group('AC-12 every page', () {
    for (final (setting, textSize) in [
      (Brightness.light, 1.0),
      (Brightness.dark, 1.0),
      (Brightness.light, 2.0),
      (Brightness.dark, 2.0),
    ]) {
      testWidgets('of a call, ${setting.name}, text × $textSize', (tester) async {
        final phone = inventedPhone();
        final (world, _) = await khaledWaits(tester, setting: setting, textSize: textSize, still: true);
        await complete(tester, 'the ride');
        await press(tester, _call);
        await complete(tester, 'calling');
        world
          ..otherRings()
          ..otherAnswers();
        phone.line.listener.onSound(CallSound.clear);
        await soon(tester);
        await complete(tester, 'talking');
        await press(tester, 'كتم الصوت');
        await press(tester, 'مكبر الصوت');
        phone.line.listener.onSound(CallSound.weak);
        await wait(tester, 500);
        await complete(tester, 'weak, muted and loud');
        phone.line.listener.onSound(CallSound.gone);
        await wait(tester, 500);
        await complete(tester, 'connecting again');
        await wait(tester, 21000);
        await complete(tester, 'cut');
        await press(tester, 'أعد الاتصال');
        world.ends('no_answer');
        await soon(tester);
        await complete(tester, 'no answer');
        await press(tester, 'أعد الاتصال');
        world.ends('not_reachable');
        await soon(tester);
        await complete(tester, 'not reached');
        await press(tester, 'إغلاق');
        world.isCalled();
        await soon(tester);
        await complete(tester, 'somebody calls');
        phone.allows = false;
        await press(tester, 'رد');
        await complete(tester, 'without the microphone');
        world.ends('no_answer');
        await soon(tester);
        await goBehind(tester);
        await comeBack(tester);
        await _closeSheets(tester);
        await complete(tester, 'a missed call');
        world
          ..canCall = false
          ..ride = {...world.ride!};
        await soon(tester);
        await press(tester, _call);
        await complete(tester, 'the team passes it on');
        await press(tester, 'ليس الآن');
        world.canCall = true;
        await soon(tester);
        world.isCut = true;
        await wait(tester, 20000);
        await press(tester, _call);
        expect(shows('لا يوجد اتصال بالإنترنت'), findsOneWidget, reason: screen(tester));
        await complete(tester, 'without internet');
      });

      testWidgets('a call over the page of an alarm, ${setting.name}, text × $textSize', (tester) async {
        final phone = inventedPhone();
        final (world, _) = await khaledWaits(tester, setting: setting, textSize: textSize, still: true);
        await pressHelp(tester);
        await press(tester, 'اتصل بالشرطة');
        world.isCalled();
        await soon(tester);
        await complete(tester, 'a call during an alarm');
        await press(tester, 'رد');
        phone.line.listener.onSound(CallSound.gone);
        await wait(tester, 500);
        await complete(tester, 'the voice is gone during an alarm');
        await wait(tester, 21000);
        await complete(tester, 'cut during an alarm');
      });

      testWidgets('of a call of the captain, ${setting.name}, text × $textSize', (tester) async {
        final phone = inventedPhone();
        final (world, _) = await ahmadComes(tester, setting: setting, textSize: textSize, still: true);
        await complete(tester, 'on the way');
        await press(tester, _call);
        await complete(tester, 'calling the customer');
        world.ends('no_answer');
        await soon(tester);
        await complete(tester, 'the customer does not answer');
        await press(tester, 'إغلاق');
        world.isCalled();
        await soon(tester);
        await complete(tester, 'the customer calls');
        await press(tester, 'رد');
        phone.line.listener.onSound(CallSound.weak);
        await wait(tester, 500);
        await complete(tester, 'talking to the customer');
        world.ends('done');
        await _until(tester, () => screen(tester).contains('انتهت المكالمة'));
        await wait(tester, 400);
        await complete(tester, 'the other one hung up');
        await wait(tester, 2500);
        await press(tester, 'راسله');
        await complete(tester, 'the call beside the conversation');
      });
    }
  });
}

/// What stands there for a moment alone is looked for in small steps.
Future<void> _until(WidgetTester tester, bool Function() isThere) async {
  for (var step = 0; step < 40 && !isThere(); step += 1) {
    await wait(tester, 100);
  }
  expect(isThere(), isTrue, reason: screen(tester));
}

/// Whoever comes back finds the ride, and a sheet that is still open goes with the button of the phone.
Future<void> _closeSheets(WidgetTester tester) async {
  if (shows('افتح الإعدادات').evaluate().isEmpty) return;
  // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
  await tester.binding.handlePopRoute();
  await wait(tester, 900);
}

/// Whether a round button is pressed in, as a screen reader hears it.
bool _isOn(String label) => find
    .byWidgetPredicate(
      (widget) =>
          widget is Semantics && widget.properties.label == label && widget.properties.toggled == true,
    )
    .evaluate()
    .isNotEmpty;
