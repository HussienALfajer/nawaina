// S-027: a suspended customer reads why, and customers and captains delete their account.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'cases_customer_test.dart' show back;
import 'captain_test.dart' as at_work show atWork;
import 'commission_test.dart' show openBooks;
import 'commission_world.dart' show settle, Working;
import 'customer_test.dart' show complete;
import 'customer_world.dart';
import 'leaving_world.dart';
import 'pictures.dart';

const _delete = 'احذف حسابي';
const _keep = 'لا، أبقِه';
const _why = 'طلبت خمس رحلات ولم تأتِ إلى أي منها.';

Future<CustomerLeaving> opened(
  WidgetTester tester,
  CustomerLeaving world, {
  bool again = false,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) async {
  await open(tester, world: world, again: again, setting: setting, textSize: textSize, still: still);
  return world;
}

/// The row on the account page. The button of the sheet has the same words and lies above it.
Future<void> toDeletion(WidgetTester tester) async {
  await press(tester, 'حسابي');
  await press(tester, _delete);
}

Future<Working> captain(
  WidgetTester tester,
  CaptainLeaving world, {
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) => openBooks(tester, world: world, setting: setting, textSize: textSize, still: still);

Future<bool> isKept(String what) async => (await keptOnThePhone()).values.join().contains(what);

void main() {
  setUpAll(loadFont);

  group('a suspended customer', () {
    testWidgets('AC-4 reads why, writes to the team, and still has the emergency button', (tester) async {
      final world = CustomerLeaving()
        ..stopped = _why
        ..home['supportPhone'] = '+963933000789';
      await opened(tester, world);
      expect(screen(tester), contains('أوقفنا حسابك'));
      expect(screen(tester), contains(_why));
      expect(shows('إلى أين؟'), findsNothing);
      expect(find.bySemanticsLabel(RegExp('طوارئ')), findsWidgets);
      await press(tester, 'اكتب لنا');
      expect(find.byType(EditableText), findsOneWidget, reason: screen(tester));
      await back(tester);
      expect(screen(tester), contains(_why), reason: 'back is where it was');
      await press(tester, 'رحلاتي ووصولاتها');
      expect(shows('أوقفنا حسابك'), findsNothing);
    });

    testWidgets('AC-4 an earlier ride leads to no price, but to the page that says why', (tester) async {
      final world = CustomerLeaving()
        ..thisMorning()
        ..stopped = _why;
      await opened(tester, world);
      await press(tester, 'رحلاتي ووصولاتها');
      await press(tester, 'مستشفى الحكمة التخصصي');
      await press(tester, 'اطلبها مرة ثانية');
      expect(screen(tester), contains(_why));
      expect(shows('اسحب لتطلب'), findsNothing);
    });

    testWidgets('AC-4 the reason is there without internet, and the page goes when the team ends it', (
      tester,
    ) async {
      final world = await opened(tester, CustomerLeaving()..stopped = _why);
      await close(tester);
      world.isCut = true;
      await opened(tester, world, again: true);
      expect(screen(tester), contains(_why));
      world
        ..isCut = false
        ..stopped = null;
      await wait(tester, 40_000);
      expect(shows('أوقفنا حسابك'), findsNothing, reason: screen(tester));
      expect(await isKept(_why), isFalse);
    });
  });

  group('a customer leaves', () {
    testWidgets('AC-11 reads first what is lost, and may stay', (tester) async {
      final world = CustomerLeaving()..leaving = {'blocked': null, ...nothingLost, 'discount': 40_00};
      await opened(tester, world);
      await toDeletion(tester);
      expect(screen(tester), contains('تحذف حسابك؟'));
      expect(screen(tester), contains('عندك خصم 40 ل.س. يضيع مع الحساب.'));
      expect(screen(tester), contains('يُحذف حسابك في هذا التطبيق فقط.'));
      await press(tester, _keep);
      expect(shows(_keep), findsNothing);
      expect(world.sent(deleteMe), isEmpty);
      expect(screen(tester), contains('تسجيل الخروج'));
    });

    testWidgets('AC-7 nothing stays on the phone, and the last page leads to the sign-in', (tester) async {
      final world = await opened(tester, CustomerLeaving());
      await toDeletion(tester);
      await press(tester, _delete);
      expect(world.sent(deleteMe), hasLength(1));
      await wait(tester, 1500);
      expect(screen(tester), contains('حُذف حسابك'));
      expect(screen(tester), contains('تبدأ حسابًا جديدًا'));
      expect(await isKept('خالد'), isFalse);
      expect(await isKept('963944000123'), isFalse);
      await press(tester, 'تمام');
      await wait(tester, 1500);
      expect(shows('حُذف حسابك'), findsNothing);
      expect(find.byType(EditableText), findsOneWidget, reason: screen(tester));
    });

    testWidgets('AC-15 an answer that is lost is said, and the next press finds the account gone', (
      tester,
    ) async {
      final world = await opened(tester, CustomerLeaving());
      await toDeletion(tester);
      world.losesAnswerOf = deleteMe;
      await press(tester, _delete);
      expect(screen(tester), contains('لا نعرف هل حُذف حسابك'));
      expect(world.isGone, isTrue);
      await press(tester, _delete);
      await wait(tester, 1500);
      expect(screen(tester), contains('حُذف حسابك'));
      expect(world.keysOf(deleteMe), hasLength(1), reason: 'the same press');
    });

    testWidgets('AC-15 an app that was closed meanwhile reads at its next start that the account is gone', (
      tester,
    ) async {
      final world = await opened(tester, CustomerLeaving());
      await close(tester);
      world.isGone = true;
      await opened(tester, world, again: true);
      await wait(tester, 2000);
      expect(screen(tester), contains('حُذف حسابك'));
      expect(await isKept('خالد'), isFalse);
    });

    testWidgets('AC-15 while nobody answers it cannot be sent twice', (tester) async {
      final world = await opened(tester, CustomerLeaving());
      await toDeletion(tester);
      world.takesLong[deleteMe] = const Duration(seconds: 5);
      await press(tester, _delete);
      // Where the button stands, whatever is written on it now.
      await tester.tapAt(tester.getCenter(shows(_keep)) - const Offset(0, 60));
      await wait(tester, 6500);
      expect(world.sent(deleteMe), hasLength(1));
      expect(screen(tester), contains('حُذف حسابك'));
    });

    testWidgets('AC-9 without internet the sheet says so and asks again', (tester) async {
      final world = await opened(tester, CustomerLeaving());
      await press(tester, 'حسابي');
      world.isCut = true;
      await press(tester, _delete);
      await wait(tester, 9000);
      expect(shows(_keep), findsNothing);
      expect(shows('أعد المحاولة'), findsOneWidget, reason: screen(tester));
      world.isCut = false;
      await press(tester, 'أعد المحاولة');
      expect(screen(tester), contains('تحذف حسابك؟'));
    });

    testWidgets('AC-9 an open complaint is named and opens', (tester) async {
      final world = CustomerLeaving()..thisMorning();
      final mine = world.write(isMine: true, kind: 'paid_more', ride: world.rideOf(), paid: 200_00);
      world.blockedBy('complaint', {
        ...{'caseId': mine['id'], 'case': mine['number'], 'isMine': true, 'canAnswer': false},
        ...{'rideId': id(1041), 'ride': 'N-1041', 'answerBy': world.at(const Duration(hours: 30))},
      });
      await opened(tester, world);
      await toDeletion(tester);
      expect(screen(tester), contains('لا يمكن الحذف الآن'));
      expect(screen(tester), contains('شكواك S-207 مفتوحة'));
      expect(shows(_keep), findsNothing);
      await press(tester, 'افتح الشكوى');
      expect(screen(tester), contains('نراجع شكواك'));
    });

    testWidgets('AC-9 a ride that began after the question stops the deletion', (tester) async {
      final world = await opened(tester, CustomerLeaving());
      await toDeletion(tester);
      world.blockedBy('ride');
      await press(tester, _delete);
      expect(screen(tester), contains('رحلتك ما زالت جارية. احذف حسابك بعد أن تصل.'));
      expect(world.isGone, isFalse);
      await press(tester, 'افتح الرحلة');
      expect(shows('لا يمكن الحذف الآن'), findsNothing);
    });

    testWidgets('AC-12 a suspended one reads that the number stays suspended', (tester) async {
      final world = CustomerLeaving()
        ..stopped = _why
        ..leaving = {'blocked': null, ...nothingLost, 'isSuspended': true};
      await opened(tester, world);
      await press(tester, _delete);
      expect(screen(tester), contains('نحفظ علامة لا تُقرأ من رقمك لمدة سنة'));
      await press(tester, _delete);
      await wait(tester, 1500);
      expect(screen(tester), contains('وبقي الإيقاف سنة على هذا الرقم.'));
    });
  });

  group('what we keep', () {
    testWidgets('AC-16 whoever agreed to the older text is asked, once at each start, until they agree', (
      tester,
    ) async {
      final world = await opened(tester, CustomerLeaving()..agreed = '2026-12-26');
      await wait(tester, 1000);
      expect(screen(tester), contains('نحتاج موافقتك من جديد'));
      await press(tester, 'لاحقًا');
      expect(world.sent(agree), isEmpty);
      await press(tester, 'رحلاتي');
      await press(tester, 'الرئيسية');
      expect(shows('نحتاج موافقتك من جديد'), findsNothing);
      await close(tester);
      await opened(tester, world, again: true);
      await wait(tester, 1000);
      await press(tester, 'أوافق');
      expect(world.bodyOfSent(agree), {'version': '2026-12-31'});
      expect(shows('نحتاج موافقتك من جديد'), findsNothing);
    });

    testWidgets('AC-16 nobody is asked who agreed to this one, nor during a ride', (tester) async {
      await opened(tester, CustomerLeaving());
      await wait(tester, 1000);
      expect(shows('نحتاج موافقتك من جديد'), findsNothing);
      await close(tester);
      final riding = CustomerLeaving()..agreed = '2026-12-26';
      riding
        ..ride = riding.newRide(riding.quoteOf(quba, hospital))
        ..accept();
      await opened(tester, riding);
      await wait(tester, 3000);
      expect(shows('نحتاج موافقتك من جديد'), findsNothing);
    });

    testWidgets('AC-16 it says how long each thing stays', (tester) async {
      await opened(tester, CustomerLeaving());
      await press(tester, 'حسابي');
      await press(tester, 'حول التطبيق');
      await press(tester, 'خصوصيتك وبياناتك');
      final page = screen(tester);
      for (final line in [
        ...['محادثتك مع الكابتن', '30 يومًا، ثم تُمحى', 'إن كانت لها شكوى', '90 يومًا بعد إغلاقها'],
        ...['المكالمات', 'لا نسجّلها أبدًا', 'بعد حذف الحساب', 'الرحلات بلا اسمك'],
        ...['رمز الدخول ورقمك معه', 'يومان', 'إن حذفت حسابًا موقوفًا', 'يبقى رقمك موقوفًا سنة'],
      ]) {
        expect(page, contains(line));
      }
    });
  });

  group('a captain leaves', () {
    testWidgets('AC-7 is thanked, and nothing stays on the phone', (tester) async {
      final world = CaptainLeaving()..leaving = {'blocked': null, ...nothingLost, 'debt': 80_00};
      await captain(tester, world);
      await toDeletion(tester);
      expect(screen(tester), contains('تتوقف عن العمل معنا'));
      expect(screen(tester), contains('عليك 80 ل.س لنوينا.'));
      await press(tester, _delete);
      await settle(tester, 2000);
      expect(screen(tester), contains('شكرًا لكل رحلة معنا.'));
      expect(await isKept('أحمد'), isFalse);
    });

    testWidgets('AC-10 what was paid in comes back first', (tester) async {
      final world = CaptainLeaving(balance: 312_00)
        ..leaving = {...nothingLost, 'refund': 260_00, 'gifts': 52_00}
        ..blockedBy('balance')
        ..home['office'] = {'address': 'شارع مخترع، الطابق الأول', 'hours': 'السبت إلى الخميس، 9 إلى 5'};
      await captain(tester, world);
      await toDeletion(tester);
      final page = screen(tester);
      expect(page, contains('نعيد إليك 260 ل.س أولًا'));
      expect(page, contains('312 ل.س'));
      expect(page, contains('52 ل.س'));
      expect(page, contains('شارع مخترع، الطابق الأول'));
      await press(tester, 'فهمت، سأمرّ على المكتب');
      expect(world.sent(deleteMe), isEmpty);
    });

    testWidgets('AC-9 the last ride was yesterday: it says from when', (tester) async {
      final world = CaptainLeaving();
      world.blockedBy('recent_ride', {
        ...{'from': world.at(const Duration(days: 6)), 'rideAt': world.at(const Duration(days: -1))},
      });
      await captain(tester, world);
      await toDeletion(tester);
      expect(screen(tester), contains('كانت آخر رحلة لك أمس'));
      expect(screen(tester), contains('خلال 7 أيام'));
      expect(shows('فهمت'), findsOneWidget);
      // The days are a setting of the server.
      await back(tester);
      world.blockedBy('recent_ride', {
        ...{'from': world.at(const Duration(days: 11)), 'rideAt': world.at(const Duration(days: -1))},
      });
      await press(tester, _delete);
      expect(screen(tester), contains('خلال 12 يومًا'));
    });

    testWidgets('AC-10 what is left below ten is named as the own money, and not as a gift', (tester) async {
      final world = CaptainLeaving(balance: 96_50)
        ..leaving = {...nothingLost, 'refund': 90_00, 'rest': 6_50}
        ..blockedBy('balance');
      await captain(tester, world);
      await toDeletion(tester);
      expect(screen(tester), contains('أقل من 10 ليرات، لا نردّه نقدًا'));
      expect(screen(tester), isNot(contains('هدايا نوينا')));
      await back(tester);
      world.leaving = {'blocked': null, ...nothingLost, 'rest': 6_50};
      await press(tester, _delete);
      expect(screen(tester), contains('من نقودك. نردّ النقود بالعشرات فقط'));
      expect(screen(tester), isNot(contains('هدايا نوينا')));
    });

    testWidgets('AC-9 a complaint that waits for this captain says so', (tester) async {
      final world = CaptainLeaving();
      world.blockedBy('complaint', {
        ...{'caseId': id(20208), 'case': 'S-208', 'isMine': false, 'canAnswer': true},
        ...{'rideId': id(1041), 'ride': 'N-1041', 'answerBy': world.at(const Duration(hours: 30))},
      });
      await captain(tester, world);
      await toDeletion(tester);
      expect(screen(tester), contains('ننتظر جوابك، ثم نقرر قبل'));
      expect(screen(tester), isNot(contains('نجيب عنها')));
      expect(shows('أجب عنها'), findsOneWidget);
    });

    testWidgets('AC-9 an amount that waits opens from there', (tester) async {
      final world = CaptainLeaving()..topUp(100_00);
      world.blockedBy('handover');
      await captain(tester, world);
      // Put aside, as somebody does who wants to look first.
      await back(tester);
      await settle(tester, 800);
      await toDeletion(tester);
      await press(tester, 'افتح المبلغ');
      await settle(tester, 1200);
      expect(screen(tester), contains('هل دفعت المبلغ؟'));
      expect(shows('لا يمكن الحذف الآن'), findsNothing);
    });
  });

  group('what the phone says of itself', () {
    testWidgets('AC-1 a place that another program made up is told as such, and no other', (tester) async {
      final app = await at_work.atWork(tester);
      await app.phone.standAt(market);
      await wait(tester, 11_000);
      Json last() => app.world.bodyOf(app.world.to('POST captain/position').last);
      expect(last(), isNot(contains('isFaked')));
      await app.phone.standAt(market, isFaked: true);
      await wait(tester, 11_000);
      expect(last(), containsPair('isFaked', true));
    });
  });

  group('every state', () {
    for (final (look, setting, textSize) in [
      ('light, text × 1.0', Brightness.light, 1.0),
      ('dark, text × 1.0', Brightness.dark, 1.0),
      ('light, text × 2.0', Brightness.light, 2.0),
      ('dark, text × 2.0', Brightness.dark, 2.0),
    ]) {
      Future<void> begin(WidgetTester tester, CustomerLeaving world) =>
          opened(tester, world, setting: setting, textSize: textSize, still: true);

      Future<void> blocked(WidgetTester tester, String name) async {
        await press(tester, _delete);
        await complete(tester, name);
        await back(tester);
      }

      testWidgets('AC-17 of a suspended customer, $look', (tester) async {
        final world = CustomerLeaving()
          ..stopped = _why
          ..home['supportPhone'] = '+963933000789'
          ..leaving = {'blocked': null, ...nothingLost, 'discount': 40_00, 'isSuspended': true};
        await begin(tester, world);
        await complete(tester, 'suspended');
        await press(tester, _delete);
        await complete(tester, 'suspended and deletes');
        await press(tester, _delete);
        await wait(tester, 1500);
        await complete(tester, 'suspended and gone');
      });

      testWidgets('AC-17 of a customer who leaves, $look', (tester) async {
        final world = CustomerLeaving()..thisMorning();
        await begin(tester, world);
        await press(tester, 'حسابي');
        await complete(tester, 'my account');
        world.takesLong[getDeletion] = const Duration(seconds: 3);
        await press(tester, _delete);
        await picture(tester, 'it is asked');
        await wait(tester, 3000);
        await complete(tester, 'the question');
        await back(tester);
        world.takesLong.clear();
        world.blockedBy('ride');
        await blocked(tester, 'a ride');
        final by = world.at(const Duration(hours: 30));
        world.blockedBy('complaint', {
          ...{'caseId': id(20207), 'case': 'S-207', 'isMine': true, 'canAnswer': false},
          ...{'rideId': id(1041), 'ride': 'N-1041', 'answerBy': by},
        });
        await blocked(tester, 'own complaint');
        world.blockedBy('complaint', {
          ...{'caseId': id(20208), 'case': 'S-208', 'isMine': false, 'canAnswer': false},
          ...{'rideId': id(1041), 'ride': 'N-1041', 'answerBy': by},
        });
        await blocked(tester, 'complaint of the captain');
        world.blockedBy('alarm');
        await blocked(tester, 'an alarm');
        world.blockedBy('recent_ride', {'from': world.at(const Duration(hours: 20))});
        await blocked(tester, 'something to finish');
        world.isCut = true;
        await press(tester, _delete);
        await wait(tester, 9000);
        await complete(tester, 'without internet');
        await back(tester);
        world
          ..isCut = false
          ..leaving = {'blocked': null, ...nothingLost};
        await press(tester, _delete);
        world.refusesCase[deleteMe] = (500, {'code': 'internal'});
        await press(tester, _delete);
        await complete(tester, 'it did not work');
        world
          ..refusesCase.clear()
          ..takesLong[deleteMe] = const Duration(seconds: 3)
          ..losesAnswerOf = deleteMe;
        await press(tester, _delete);
        await picture(tester, 'it is being deleted');
        await wait(tester, 3000);
        world.takesLong.clear();
        await complete(tester, 'nobody answered');
        await press(tester, _delete);
        await wait(tester, 1500);
        await complete(tester, 'gone');
      });

      testWidgets('AC-17 of what we keep, $look', (tester) async {
        await begin(tester, CustomerLeaving()..agreed = '2026-12-26');
        await wait(tester, 1000);
        await complete(tester, 'asked again');
        await press(tester, 'ماذا نحفظ ولماذا');
        await complete(tester, 'what we keep');
      });

      testWidgets('AC-17 of a captain who leaves, $look', (tester) async {
        final world = CaptainLeaving(balance: 312_00)
          ..home['office'] = {'address': 'شارع مخترع، الطابق الأول', 'hours': 'السبت إلى الخميس، 9 إلى 5'};
        await captain(tester, world, setting: setting, textSize: textSize, still: true);
        await press(tester, 'حسابي');
        world.leaving = {...nothingLost, 'refund': 260_00, 'gifts': 52_00};
        world.blockedBy('balance');
        await blocked(tester, 'captain: money comes back first');
        world.blockedBy('recent_ride', {
          ...{'from': world.at(const Duration(days: 6)), 'rideAt': world.at(const Duration(days: -1))},
        });
        await blocked(tester, 'captain: a ride yesterday');
        world.blockedBy('handover');
        await blocked(tester, 'captain: an amount waits');
        world.blockedBy('complaint', {
          ...{'caseId': id(20208), 'case': 'S-208', 'isMine': false, 'canAnswer': true},
          ...{'rideId': id(1041), 'ride': 'N-1041', 'answerBy': world.at(const Duration(hours: 30))},
          'from': world.at(const Duration(days: 5)),
        });
        await blocked(tester, 'captain: a complaint');
        world.leaving = {'blocked': null, ...nothingLost, 'rest': 6_50, 'gifts': 52_00, 'isSuspended': true};
        await press(tester, _delete);
        await complete(tester, 'captain: suspended, and gifts are lost');
        await back(tester);
        world.leaving = {'blocked': null, ...nothingLost, 'debt': 80_00};
        await press(tester, _delete);
        await complete(tester, 'captain: the question');
        await press(tester, _delete);
        await settle(tester, 1500);
        await complete(tester, 'captain: gone');
      });
    }
  });
}
