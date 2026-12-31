// S-026: the captain is asked, reads what was decided, is warned, finds things, and drives customers with a discount.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'cases_customer_test.dart' show type, typed;
import 'cases_world.dart';
import 'commission_test.dart' show openBooks, toBalance, toEarnings, withEarnings;
import 'commission_world.dart';
import 'customer_test.dart' show complete;

const _asked = 'نسألك عن رحلة N-1041';
const _reason = 'أكد فريقنا أنك أخذت 200 بدل 160.';
const _answer = 'POST complaints/ID/answer';

/// Hala, whose ride was this morning, says that she paid 200 for 160.
Json aboutHim(CaptainCases world, {int paid = 200_00, int due = 160_00}) => world.write(
  isMine: false,
  kind: 'paid_more',
  ride: world.rideOf(due: due),
  paid: paid,
);

CaptainCases withRide({Json more = const {}}) {
  final world = CaptainCases();
  world.rides = [
    {...world.past(1041, hospital, at: DateTime.now().subtract(const Duration(hours: 3))), ...more},
  ];
  return world;
}

Future<void> toRide(WidgetTester tester) async {
  await press(tester, 'رحلاتي');
  await press(tester, 'مستشفى الحكمة التخصصي');
}

void main() {
  setUpAll(loadFont);

  group('a complaint', () {
    testWidgets('AC-1 whoever is asked answers with one press, and it stays until it arrived', (
      tester,
    ) async {
      final world = CaptainCases();
      final one = aboutHim(world);
      world.askAbout(one);
      final app = await openBooks(tester, world: world);
      await press(tester, _asked);
      final page = screen(tester);
      expect(page, contains('قال الزبون إنه دفع 200 ل.س'));
      expect(page, contains('نسمع منك قبل أن نقرر أي شيء'));
      // Neither the name nor the words of the customer.
      expect(page, isNot(contains('خالد')));
      await press(tester, 'نعم، طلبت زيادة');
      world.isCut = true;
      await settle(tester, 9000);
      await tester.pumpWidget(const SizedBox());
      await openBooks(tester, again: app);
      await settle(tester, 6000);
      await press(tester, _asked);
      expect(typed(tester), contains('نعم، طلبت زيادة'));
      world.isCut = false;
      await settle(tester, 9000);
      await press(tester, 'أرسل جوابي');
      expect(world.bodyOfSent(_answer), {'words': 'نعم، طلبت زيادة'});
      expect(screen(tester), contains('وصل جوابك'));
      await press(tester, 'تمام');
      expect(shows(_asked), findsNothing);
    });

    testWidgets('AC-1 a deduction is read with its reason, the confirmed amount and the balance', (
      tester,
    ) async {
      final world = CaptainCases();
      final one = aboutHim(world);
      world.askAbout(one);
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      world.refund(one, _reason, 40_00);
      await settle(tester, 1500);
      expect(shows(_asked), findsNothing);
      await press(tester, 'خصمنا 40 ل.س من رصيدك، وأعدناها إلى زبون.');
      final page = screen(tester);
      expect(page, contains(_reason));
      expect(valueOf(tester, 'المبلغ الذي أكدناه'), '200 ل.س');
      expect(valueOf(tester, 'قال الزبون إنه دفع'), '200 ل.س');
      expect(valueOf(tester, 'رصيدك الآن'), '94 ل.س');
      await app.back();
      // It was read, so it does not stand there any more. The line in the account stays, and leads back to it.
      expect(shows('خصمنا 40 ل.س من رصيدك، وأعدناها إلى زبون.'), findsNothing);
      await press(tester, 'حسابي');
      await press(tester, 'رصيدي');
      await settle(tester, 600);
      expect(screen(tester), contains('شكوى S-207، رحلة N-1041'));
      await press(tester, 'أعدناه إلى زبون');
      expect(screen(tester), contains(_reason));
      await press(tester, 'افتح الشكوى');
      expect(screen(tester), contains('خصمنا 40 ل.س من رصيدك'));
    });

    testWidgets('AC-1 closed without action, the reason stands there and nothing was taken', (tester) async {
      final world = CaptainCases();
      final one = aboutHim(world);
      world
        ..askAbout(one)
        ..decide(one, 'لم نجد ما يثبت الزيادة.');
      await openBooks(tester, world: world);
      await press(tester, 'أغلقنا شكوى عن رحلة N-1041 بلا أي إجراء.');
      expect(screen(tester), contains('لم نجد ما يثبت الزيادة.'));
      expect(screen(tester), contains('لم يتغير شيء في رصيدك'));
      expect(shows('المبلغ الذي أكدناه'), findsNothing);
    });

    testWidgets('AC-5 what came back stands there with its reason, and nothing of the mistake', (
      tester,
    ) async {
      final world = CaptainCases();
      final one = aboutHim(world);
      world
        ..askAbout(one)
        ..decide(one, _reason, refund: 40_00, confirmed: 200_00)
        ..become(one, {'takenBack': 'كان الخطأ منا'});
      await openBooks(tester, world: world);
      await press(tester, 'أعدنا 40 ل.س إلى رصيدك');
      expect(screen(tester), contains('كان الخطأ منا'));
      expect(shows('المبلغ الذي أكدناه'), findsNothing);
    });

    testWidgets('AC-7 the time to answer is over', (tester) async {
      final world = CaptainCases();
      final one = aboutHim(world);
      world.askAbout(one, ago: const Duration(hours: 23, minutes: 59));
      await openBooks(tester, world: world);
      await press(tester, _asked);
      await settle(tester, 61_000);
      expect(screen(tester), contains('انتهى وقت الجواب'), reason: screen(tester));
      expect(shows('أرسل جوابي'), findsNothing);
    });

    testWidgets('AC-1 with a discount the captain reads what had to be paid in cash', (tester) async {
      final world = CaptainCases();
      world.askAbout(aboutHim(world, paid: 160_00, due: 110_00));
      await openBooks(tester, world: world);
      await press(tester, _asked);
      expect(valueOf(tester, 'كان عليه نقدًا'), '110 ل.س');
      expect(shows('استلمت 110 ل.س فقط'), findsOneWidget);
    });

    testWidgets('AC-9 the captain complains, and reads a written answer', (tester) async {
      final world = withRide(
        more: {'reportUntil': DateTime.now().add(const Duration(days: 2)).toUtc().toIso8601String()},
      );
      await openBooks(tester, world: world);
      await toRide(tester);
      await press(tester, 'عندي مشكلة في هذه الرحلة');
      expect(shows('لم يدفع كاملًا'), findsOneWidget);
      await press(tester, 'تعامل الزبون');
      await type(tester, 'صرخ في وجهي طوال الطريق');
      await press(tester, 'أرسل');
      expect(world.bodyOfSent('POST rides/ID/complaint'), containsPair('kind', 'customer_behaviour'));
      expect(screen(tester), contains('نراجع مشكلتك'));
      world.decide(world.complaints.first, 'نأسف لما حدث. نبّهنا الزبون.');
      await settle(tester, 31_000);
      expect(screen(tester), contains('نأسف لما حدث. نبّهنا الزبون.'));
      expect(screen(tester), isNot(contains('خصم')));
    });
  });

  group('a warning', () {
    testWidgets('AC-11 it stays on top until «قرأته», in the words that were sent, and stops no request', (
      tester,
    ) async {
      final world = CaptainCases();
      world.warning = {
        ...{'id': id(77), 'words': 'لا تطلب مبلغًا فوق السعر المقفل.', 'by': 'ريم'},
        ...{'at': world.at(const Duration(hours: -1)), 'ride': 'N-1041'},
      };
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      await press(tester, 'تنبيه من فريق نوينا');
      expect(screen(tester), contains('لا تطلب مبلغًا فوق السعر المقفل.'));
      expect(screen(tester), contains('من ريم'));
      // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
      await tester.binding.handlePopRoute();
      await settle(tester, 900);
      expect(shows('تنبيه من فريق نوينا'), findsOneWidget, reason: 'closing it is not reading it');
      await app.getOrder(160_00, cutOf(160_00));
      expect(shows('أقبل الرحلة'), findsOneWidget);
      world.loseOffer('expired');
      await settle(tester, 6000);
      await press(tester, 'تنبيه من فريق نوينا');
      await press(tester, 'قرأته');
      await settle(tester, 900);
      expect(world.sent('POST warnings/ID/read'), hasLength(1));
      expect(shows('تنبيه من فريق نوينا'), findsNothing);
    });
  });

  group('a forgotten thing', () {
    testWidgets('AC-10 one word is enough, and the return is read', (tester) async {
      final world = CaptainCases();
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      world.lose('حقيبة سوداء، في المقعد الخلفي', name: 'خالد');
      await settle(tester, 1500);
      expect(screen(tester), contains('نسي خالد شيئًا في سيارتك'));
      expect(screen(tester), contains('«حقيبة سوداء، في المقعد الخلفي»'));
      world.takesLong['POST lost-items/ID/answer'] = const Duration(seconds: 5);
      await tester.ensureVisible(shows('لم أجده'));
      final other = tester.getCenter(shows('لم أجده'));
      await tester.tap(shows('وجدته'));
      await settle(tester, 1000);
      await tester.tapAt(other);
      await settle(tester, 6000);
      expect(world.sent('POST lost-items/ID/answer'), hasLength(1));
      expect(screen(tester), contains('احتفظ به'));
      world.lostIs('returned');
      await settle(tester, 1500);
      expect(screen(tester), contains('سلّمته إلى خالد'));
    });

    testWidgets('AC-10 not found, and without internet the buttons wait', (tester) async {
      final world = CaptainCases()..lose('مظلة', name: 'خالد');
      await openBooks(tester, world: world);
      world.cut();
      await settle(tester, 9000);
      expect(shows('لم أجده'), findsNothing, reason: screen(tester));
      world.isCut = false;
      await settle(tester, 9000);
      await press(tester, 'لم أجده');
      expect(world.bodyOfSent('POST lost-items/ID/answer'), {'found': false});
      expect(screen(tester), contains('وصل جوابك إلى خالد: لم تجده'));
    });
  });

  group('a discount', () {
    testWidgets('AC-2 of 50 on 160: 110 in the hand, 50 to the balance, and the commission of 160', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final world = CaptainCases()..gift = 50_00;
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      final offer = screen(tester);
      for (final words in ['خالد', 'تستلم نقدًا', '110 ل.س', 'نضيف إلى رصيدك', '50 ل.س', '144']) {
        expect(offer, contains(words));
      }
      await app.drive();
      expect(says(tester, '110'), isTrue);
      expect(valueOf(tester, 'السعر المقفل'), '160 ل.س');
      expect(valueOf(tester, 'خصم الزبون، إلى رصيدك'), contains('50'));
      expect(valueOf(tester, 'عمولتنا من السعر كله'), contains('16'));
      await press(tester, 'استلمت 110 ل.س');
      await settle(tester, 2500);
      expect(world.bodyOf(world.to('POST captain/rides/ID/finish').single)['received'], 110_00);
      expect(valueOf(tester, 'خصم الزبون، إلى رصيدك'), contains('50'));
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      expect(world.balance, 134_00 + 50_00 - 16_00);
      await press(tester, 'أكمل العمل');
      await settle(tester, 800);
      await press(tester, 'رحلاتي');
      await press(tester, 'مستشفى الحكمة التخصصي');
      expect(valueOf(tester, 'أضفنا إلى رصيدك'), '50 ل.س');
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      handle.dispose();
    });

    testWidgets('AC-3 of 250 on 160: «لا تأخذ نقدًا», and no amount can be typed', (tester) async {
      final world = CaptainCases()..gift = 250_00;
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      await app.drive();
      expect(screen(tester), contains('لا تأخذ نقدًا من خالد'));
      expect(shows('استلمت مبلغًا آخر'), findsNothing);
      await press(tester, 'انتهت، لا نقد فيها');
      await settle(tester, 2500);
      expect(world.bodyOf(world.to('POST captain/rides/ID/finish').single)['received'], 0);
      expect(valueOf(tester, 'خصم الزبون، إلى رصيدك'), contains('160'));
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      expect(screen(tester), isNot(contains('لم يدفع')));
    });

    testWidgets('AC-2 a ride that ends without internet asks for the same cash', (tester) async {
      final world = CaptainCases()..gift = 50_00;
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      await app.getOrder(160_00, cutOf(160_00));
      await app.drive(isCut: true);
      await press(tester, 'استلمت 110 ل.س');
      await settle(tester, 2500);
      expect(screen(tester), contains('اكتملت الرحلة'));
      // What we take is known when it has arrived (S-021).
      expect(valueOf(tester, 'خصم الزبون، إلى رصيدك'), contains('50'));
      world.restore();
      await settle(tester, 9000);
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      expect(world.balance, 134_00 + 50_00 - 16_00);
    });

    testWidgets('AC-2 the account and «دخلي» count what we added', (tester) async {
      final world = CaptainCases();
      withEarnings(into: world);
      final day = world.earnings['day']!;
      final parts = day['parts'] as List;
      world
        ..earnings['day'] = {
          ...day,
          'discount': 50_00,
          'received': (day['received'] as int) - 50_00,
          'parts': [
            {
              ...parts.first as Json,
              ...{'received': 100_00, 'discount': 50_00},
            },
            ...parts.skip(1),
          ],
        }
        ..addLine('discount', 50_00, ride: 'N-1041');
      final app = await openBooks(tester, world: world);
      await toBalance(tester);
      expect(screen(tester), contains('خصم زبون أضفناه لك'));
      expect(screen(tester), contains('رحلة N-1041'));
      await app.back();
      await press(tester, 'دخلي');
      await settle(tester, 600);
      expect(valueOf(tester, 'خصومات زبائن أضفناها لك'), contains('50'));
    });

    testWidgets('AC-2 a server of before this slice is understood', (tester) async {
      final world = CaptainCases()..isOld = true;
      final app = await openBooks(tester, world: world);
      await app.goToWork();
      await app.finish(160_00, cutOf(160_00));
      expect(valueOf(tester, 'بقي لك'), '144 ل.س');
      expect(tester.takeException(), isNull);
    });
  });

  group('every page', () {
    for (final (look, setting, textSize) in [
      ('light, text × 1.0', Brightness.light, 1.0),
      ('dark, text × 1.0', Brightness.dark, 1.0),
      ('light, text × 2.0', Brightness.light, 2.0),
      ('dark, text × 2.0', Brightness.dark, 2.0),
    ]) {
      Future<Working> begin(WidgetTester tester, CaptainCases world) =>
          openBooks(tester, world: world, setting: setting, textSize: textSize, still: true);

      testWidgets('AC-12 of a complaint, $look', (tester) async {
        final world = CaptainCases();
        final one = aboutHim(world);
        world.askAbout(one);
        final app = await begin(tester, world);
        await complete(tester, 'asked, off work');
        await app.goToWork();
        await complete(tester, 'asked, at work');
        await press(tester, _asked);
        await complete(tester, 'the question');
        await press(tester, 'استلمت 160 ل.س فقط');
        await complete(tester, 'an answer is chosen');
        world.cut();
        await settle(tester, 9000);
        await complete(tester, 'without internet');
        world.isCut = false;
        await settle(tester, 9000);
        await press(tester, 'أرسل جوابي');
        await complete(tester, 'answered');
        await press(tester, 'تمام');
        world.refund(one, _reason, 40_00);
        await settle(tester, 1500);
        await complete(tester, 'a deduction, at work');
        await press(tester, 'خصمنا 40 ل.س من رصيدك، وأعدناها إلى زبون.');
        await complete(tester, 'a deduction');
        world.become(one, {'takenBack': 'كان الخطأ منا'});
        await app.back();
        await toBalance(tester);
        await complete(tester, 'the account');
        await press(tester, 'أعدناه إلى زبون');
        await complete(tester, 'one line of it');
        await press(tester, 'افتح الشكوى');
        await complete(tester, 'taken back');
      });

      testWidgets('AC-12 of a problem, $look', (tester) async {
        final world = withRide(
          more: {'reportUntil': DateTime.now().add(const Duration(days: 2)).toUtc().toIso8601String()},
        );
        final app = await begin(tester, world);
        await toRide(tester);
        await complete(tester, 'a ride of before');
        await press(tester, 'عندي مشكلة في هذه الرحلة');
        await complete(tester, 'what is it about');
        await press(tester, 'ضرر في السيارة');
        await type(tester, 'سكب القهوة على المقعد الخلفي');
        await complete(tester, 'what happened');
        await press(tester, 'أرسل');
        await complete(tester, 'it arrived');
        await app.back();
        await complete(tester, 'the ride with its problem');
        world.decide(world.complaints.first, 'نأسف لما حدث. اكتب لنا كم كلّف التنظيف.');
        await app.back();
        await press(tester, 'العمل');
        await settle(tester, 61_000);
        await complete(tester, 'answered, off work');
        await press(tester, 'وصل جوابنا عن مشكلتك S-207.');
        await complete(tester, 'the answer');
      });

      testWidgets('AC-12 of a warning and a forgotten thing, $look', (tester) async {
        final world = CaptainCases();
        world.warning = {
          ...{'id': id(77), 'words': 'لا تطلب مبلغًا فوق السعر المقفل. إن تكرر هذا نوقف حسابك.', 'by': 'ريم'},
          ...{'at': world.at(const Duration(hours: -1)), 'ride': 'N-1041'},
        };
        final app = await begin(tester, world);
        await app.goToWork();
        await complete(tester, 'a warning waits');
        await press(tester, 'تنبيه من فريق نوينا');
        await complete(tester, 'the warning');
        await press(tester, 'قرأته');
        world.lose('حقيبة سوداء، في المقعد الخلفي', name: 'خالد');
        await settle(tester, 1500);
        await complete(tester, 'something was forgotten');
        await press(tester, 'وجدته');
        await complete(tester, 'found');
        for (final state in ['returned', 'not_found']) {
          world.lostIs(state);
          await settle(tester, 1500);
          await complete(tester, state);
        }
      });

      for (final (name, gift, button) in [
        ('a discount', 50_00, 'استلمت 110 ل.س'),
        ('a ride without cash', 250_00, 'انتهت، لا نقد فيها'),
      ]) {
        testWidgets('AC-12 of $name, $look', (tester) async {
          final world = CaptainCases()..gift = gift;
          final app = await begin(tester, world);
          await app.goToWork();
          await app.getOrder(160_00, cutOf(160_00));
          await complete(tester, 'the offer');
          await press(tester, 'أقبل الرحلة');
          await settle(tester, 1200);
          await complete(tester, 'on the way');
          world.change({
            'state': 'arrived',
            'toPickup': null,
            'noShowAt': world.after(const Duration(minutes: 5)),
          });
          await settle(tester, 1500);
          world.change({'state': 'in_progress', 'noShowAt': null});
          await settle(tester, 1500);
          await app.phone.standAt(hospital);
          await complete(tester, 'in the car');
          await press(tester, 'وصلنا');
          await settle(tester, 900);
          await complete(tester, 'the cash');
          await press(tester, button);
          await settle(tester, 4000);
          await complete(tester, 'the end');
          await press(tester, 'أكمل العمل');
          await press(tester, 'رحلاتي');
          await press(tester, 'مستشفى الحكمة التخصصي');
          await complete(tester, 'the ride afterwards');
        });
      }

      testWidgets('AC-12 of the earnings, $look', (tester) async {
        final world = CaptainCases();
        withEarnings(into: world);
        final day = world.earnings['day']!;
        final parts = day['parts'] as List;
        world.earnings['day'] = {
          ...day,
          'discount': 50_00,
          'received': (day['received'] as int) - 50_00,
          'parts': [
            {
              ...parts.first as Json,
              ...{'received': 100_00, 'discount': 50_00},
            },
            ...parts.skip(1),
          ],
        };
        await begin(tester, world);
        await toEarnings(tester);
        await complete(tester, 'a day with a discount');
      });
    }
  });
}
