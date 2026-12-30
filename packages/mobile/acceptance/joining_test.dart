// S-017: what an applicant sees and what the phone keeps and sends, from the number to the first minute as a
// captain. The words are those of the approved drawing. The real server and a real phone are in joining_ride.dart.
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/button.dart';

import 'customer_test.dart' show complete;
import 'customer_world.dart' show keptOnThePhone;
import 'joining_world.dart';

const _nine = [
  ...['portrait', 'identityCard', 'drivingLicence', 'criminalRecord', 'carPapers', 'insurance'],
  ...['carPhotos', 'ownerConsent', 'ownerIdentityCard'],
];
final _all = [for (final kind in _nine) papers[kind]!.$2].reduce((a, b) => a + b);
const _closed = 'لم نفتح باب الانضمام بعد. نراك قريبًا.';
const _strip = 'بلا إنترنت. ما تصوّره يبقى على هاتفك ونرسله وحدنا.';

/// Fadi has said who he is and what he drives, and stands before his papers.
JoiningWorld begun() => JoiningWorld()..begun();
JoiningWorld sent({String papersAre = 'sent'}) => JoiningWorld()..begun(as: 'sent', papersAre: papersAre);

/// What the phone tells the app, one after the other.
void feels(WidgetTester tester, List<String> states) {
  for (final state in states) {
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.values.byName(state));
  }
}

/// The app looks again by itself, without anybody pressing anything.
Future<void> laterOn(WidgetTester tester, String words) =>
    until(tester, words, () => screen(tester).contains(words));

void main() {
  setUpAll(loadFont);

  group('beginning', () {
    testWidgets(
      'AC-1 a number without a captain leads to «انضم إلى نوينا», and nothing is sent before the press',
      (tester) async {
        final Applicant(:world) = await openJoining(tester);
        expect(screen(tester), contains('انضم إلى نوينا'));
        expect(screen(tester), contains('هذا الرقم ليس لكابتن بعد. نفتح لك حسابًا في 4 خطوات:'));
        // What starting agrees to stands beside the button (INV-12).
        expect(
          screen(tester),
          contains('حين تبدأ الطلب، توافق أن تحفظ نوينا بياناتك وصور أوراقك لتراجع طلبك.'),
        );
        expect(world.to('POST joining'), isEmpty);
        expect(jsonEncode(await keptOnThePhone()), isNot(contains('a-form')));

        await press(tester, 'ابدأ الطلب');
        await settle(tester, 1200);
        final start = world.to('POST joining').single;
        expect(world.bodyOf(start), {'consentVersion': joiningConsent});
        expect(screen(tester), contains('ما اسمك؟'));
      },
    );

    testWidgets('AC-1 while joining is closed the app says so', (tester) async {
      final world = JoiningWorld()..refusals['POST joining'] = (403, {'code': 'joining_closed'});
      await openJoining(tester, world: world);
      await press(tester, 'ابدأ الطلب');
      await settle(tester, 800);
      expect(screen(tester), contains(_closed));
      expect(screen(tester), isNot(contains('ما اسمك؟')));
    });

    testWidgets('AC-1 while joining is closed a number without a captain hears it before a code is sent', (
      tester,
    ) async {
      final world = JoiningWorld()..refusals['POST sign-in/codes'] = (403, {'code': 'not_a_captain'});
      await openJoining(tester, world: world, isIn: false);
      await tester.enterText(find.byType(EditableText).first, '0944000123');
      await settle(tester, 600);
      await press(tester, 'أرسل الرمز');
      await settle(tester, 800);
      expect(screen(tester), contains('هذا الرقم ليس لكابتن في نوينا.'));
      expect(screen(tester), contains(_closed));
    });

    testWidgets('AC-1 name, then car, then exactly the papers that this car needs', (tester) async {
      final Applicant(:world) = await openJoining(tester);
      await press(tester, 'ابدأ الطلب');
      await settle(tester, 1200);
      await tester.enterText(find.byType(EditableText).at(0), 'فادي');
      await settle(tester, 300);
      expect(screen(tester), contains('اكتب اسمك وكنيتك'));
      await tester.enterText(find.byType(EditableText).at(1), 'سلوم');
      await settle(tester, 300);
      await press(tester, 'التالي');
      await settle(tester, 1200);
      expect(screen(tester), contains('بأي سيارة تعمل؟'));
      expect(screen(tester), contains('اختر نوع السيارة'));
      await press(tester, 'سيارة خاصة');
      expect(screen(tester), contains('اكتب نوعها'));
      await tester.enterText(find.byType(EditableText).at(0), 'كيا سيراتو 2016');
      await settle(tester, 300);
      expect(screen(tester), contains('اختر لونها'));
      await press(tester, 'فضي');
      expect(screen(tester), contains('اكتب رقم اللوحة'));
      await tester.enterText(find.byType(EditableText).at(1), 'حلب 224871');
      await settle(tester, 300);
      expect(screen(tester), contains('هل السيارة باسمك؟'));
      await press(tester, 'نعم، باسمي');
      await press(tester, 'التالي');
      await settle(tester, 1200);
      expect(world.firstName, 'فادي');
      expect(world.car, {
        ...{'type': 'private', 'model': 'كيا سيراتو 2016', 'colour': 'فضي', 'plate': 'حلب 224871'},
        'isOwn': true,
      });
      expect(screen(tester), contains('صوّر 8 أوراق'));
      expect(shows('تصريح النقل بالتطبيق'), findsOneWidget);
      expect(shows('موافقة صاحب السيارة'), findsNothing);
      expect(screen(tester), contains('ما أرسلته محفوظ، ونحذفه إن تركت الطلب 30 يومًا'));
    });

    testWidgets('AC-1 a slow answer and a lost one start one application', (tester) async {
      final world = JoiningWorld()
        ..slow['POST joining'] = const Duration(seconds: 5)
        ..losesAnswerTo = 'POST joining';
      await openJoining(tester, world: world);
      await press(tester, 'ابدأ الطلب');
      await settle(tester, 6000);
      expect(screen(tester), isNot(contains('ما اسمك؟')));
      await press(tester, 'ابدأ الطلب');
      await until(tester, 'the next page', () => screen(tester).contains('ما اسمك؟'));
      final keys = {
        for (final request in world.to('POST joining'))
          request.headers.entries.firstWhere((one) => one.key.toLowerCase() == 'idempotency-key').value,
      };
      expect(keys, hasLength(1));
    });
  });

  group('the papers', () {
    testWidgets('AC-3 the button leads from paper to paper by name, and asks for every side', (tester) async {
      final Applicant(:world, :phone) = await openJoining(tester, world: begun());
      expect(screen(tester), contains('صوّر 9 أوراق'));
      await press(tester, 'ابدأ: صورتك الشخصية');
      await settle(tester, 700);
      expect(screen(tester), contains('وجهك، بلا نظارة شمسية'));
      await takeParts(tester, 1);
      await until(tester, 'the portrait arrives', () => world.arrived.isNotEmpty);
      await laterOn(tester, 'صوّرت 1 من 9');

      await press(tester, 'التالية: الهوية');
      await settle(tester, 700);
      expect(screen(tester), contains('وجه الهوية'));
      await press(tester, 'صوّر');
      await until(tester, 'the picture', () => screen(tester).contains('هل تُقرأ كل الكتابة؟'));
      // Not clear: once more, and only the second one counts.
      await press(tester, 'أعد التصوير');
      await settle(tester, 500);
      await press(tester, 'صوّر');
      await until(tester, 'the picture', () => shows('واضحة، التالية').evaluate().isNotEmpty);
      await settle(tester, 300);
      await sayClear(tester, 'واضحة، التالية');
      expect(screen(tester), contains('ظهر الهوية'));
      await takeParts(tester, 1);
      await until(tester, 'both sides arrive', () => world.arrived.length == 3);
      expect(world.arrived, [('portrait', 1, 1), ('identityCard', 1, 3), ('identityCard', 2, 4)]);
      expect(phone.taken, hasLength(4));
      await laterOn(tester, 'التالية: رخصة القيادة');
    });

    testWidgets('AC-3 a paper that did not arrive comes first, by name', (tester) async {
      final world = begun();
      final Applicant(:phone) = await openJoining(tester, world: world);
      world.refusals['PUT joining/documents/portrait/pictures/1'] = (500, {'code': 'internal_error'});
      await photograph(tester, ['portrait'], isFirst: true);
      await laterOn(tester, 'لم تصل، وهي محفوظة على هاتفك');
      expect(shows('أرسلها مرة أخرى'), findsOneWidget);
      world.refusals.clear();
      await press(tester, 'أرسلها مرة أخرى');
      await until(tester, 'it arrives', () => world.arrived.isNotEmpty);
      // The one that was taken, and nobody had to take it again.
      expect(phone.taken, [1]);
      await laterOn(tester, 'التالية: الهوية');
    });

    testWidgets(
      'LAW-7 the criminal record asks for its own consent, and the consent arrives before the picture',
      (tester) async {
        final world = begun();
        for (final kind in ['portrait', 'identityCard', 'drivingLicence']) {
          world.own[kind]!.state = 'sent';
        }
        await openJoining(tester, world: world);
        await press(tester, 'التالية: ورقة «لا حكم عليه»');
        await settle(tester, 800);
        expect(screen(tester), contains('هذه الورقة خاصة جدًا، والقانون يطلب موافقتك المكتوبة عليها وحدها.'));
        expect(screen(tester), contains('وافق أولًا'));
        await press(tester, 'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.');
        await press(tester, 'أوافق وأصوّرها');
        await settle(tester, 1300);
        await takeParts(tester, 1);
        await until(tester, 'it arrives', () => world.arrived.isNotEmpty);
        final order = [
          for (final request in world.requests)
            if (request.url.path.contains('consents')) 'consent' else if (request.method == 'PUT') 'picture',
        ];
        expect(order, ['consent', 'picture']);
        expect(world.bodyOf(world.to('POST joining/consents').single)['isGiven'], isTrue);
      },
    );

    testWidgets('AC-6 whoever brings it to the interview sends the application, and is reminded of it', (
      tester,
    ) async {
      final world = begun();
      for (final MapEntry(key: kind, value: paper) in world.own.entries) {
        if (kind != 'criminalRecord') paper.state = 'sent';
      }
      await openJoining(tester, world: world);
      await press(tester, 'التالية: ورقة «لا حكم عليه»');
      await settle(tester, 800);
      await press(tester, 'لا، أحضرها معي إلى المقابلة');
      await laterOn(tester, 'تحضرها معك إلى المقابلة');
      expect(world.own['criminalRecord']!.state, 'toBring');
      await press(tester, 'أرسل الطلب');
      await until(tester, 'it is sent', () => world.state == 'sent');
      await laterOn(tester, 'نراجع أوراقك');
      for (final MapEntry(key: kind, value: paper) in world.own.entries) {
        if (kind != 'criminalRecord') paper.state = 'accepted';
      }
      world.meet(DateTime.utc(2027, 1, 6, 7));
      await laterOn(tester, 'ومعها ورقة «لا حكم عليه»');
    });

    testWidgets('AC-5 a camera that is not allowed: the settings of the phone, or «من صوري»', (tester) async {
      final app = await openJoining(tester, world: begun());
      app.phone.isLocked = true;
      await press(tester, 'ابدأ: صورتك الشخصية');
      await laterOn(tester, 'الكاميرا مقفلة على نوينا');
      await press(tester, 'افتح الإعدادات');
      expect(app.phone.settings, 1);
      await press(tester, 'من صوري');
      await until(tester, 'the chosen one', () => shows('واضحة، أرسلها').evaluate().isNotEmpty);
      await settle(tester, 300);
      await press(tester, 'واضحة، أرسلها');
      await until(tester, 'it arrives', () => app.world.arrived.isNotEmpty);
      expect(app.phone.chosen, 1);
    });

    testWidgets('AC-5 whoever allowed it in the settings comes back to an open camera', (tester) async {
      final app = await openJoining(tester, world: begun());
      app.phone.isLocked = true;
      await press(tester, 'ابدأ: صورتك الشخصية');
      await laterOn(tester, 'الكاميرا مقفلة على نوينا');
      await press(tester, 'افتح الإعدادات');
      app.phone.isLocked = false;
      for (final state in ['inactive', 'hidden', 'paused', 'hidden', 'inactive', 'resumed']) {
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.values.byName(state));
      }
      await laterOn(tester, 'صوّر');
      expect(screen(tester), isNot(contains('الكاميرا مقفلة على نوينا')));
    });

    testWidgets('AC-5 whoever said no is not asked again until they were in the settings', (tester) async {
      final app = await openJoining(tester, world: begun());
      app.phone.isLocked = true;
      await press(tester, 'ابدأ: صورتك الشخصية');
      await laterOn(tester, 'الكاميرا مقفلة على نوينا');
      // The question of the phone itself lies over the app, and goes.
      feels(tester, ['inactive', 'resumed']);
      await settle(tester, 600);
      feels(tester, ['inactive', 'hidden', 'paused', 'hidden', 'inactive', 'resumed']);
      await settle(tester, 600);
      expect(app.phone.opened, 1);
      expect(screen(tester), contains('الكاميرا مقفلة على نوينا'));
    });

    testWidgets('how old a criminal record may be is what the team has set', (tester) async {
      await openJoining(tester, world: begun()..criminalRecordMonths = 1);
      expect(screen(tester), contains('صدرت خلال آخر شهر'));
      expect(screen(tester), isNot(contains('أشهر')));
    });

    testWidgets('AC-6 whoever has agreed can still bring it, before the picture and after it', (
      tester,
    ) async {
      final app = await openJoining(tester, world: begun());
      for (final MapEntry(key: kind, value: paper) in app.world.own.entries) {
        if (kind != 'criminalRecord') paper.state = 'sent';
      }
      const next = 'التالية: ورقة «لا حكم عليه»';
      const bring = 'لا، أحضرها معي إلى المقابلة';
      await laterOn(tester, 'صوّرت 8 من 9');
      await press(tester, next);
      await settle(tester, 700);
      await press(tester, 'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.');
      await press(tester, 'أوافق وأصوّرها');
      await settle(tester, 1300);
      await tester.tap(find.bySemanticsLabel('أغلق').last);
      await settle(tester, 1000);
      // Agreed, and no picture. The answer stands ticked, and may still be the other one.
      await press(tester, next);
      await settle(tester, 700);
      await press(tester, 'أوافق وأصوّرها');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await until(tester, 'it arrives', () => app.world.arrived.isNotEmpty);
      await until(tester, 'all are there', () => shows('أرسل الطلب').evaluate().isNotEmpty);
      await settle(tester, 400);
      await press(tester, 'ورقة «لا حكم عليه»');
      await settle(tester, 700);
      await complete(tester, 'the sheet of the record');
      await press(tester, bring);
      await until(tester, 'taken back', () => app.world.own['criminalRecord']!.state == 'toBring');
      await laterOn(tester, 'تحضرها معك إلى المقابلة');
      await press(tester, 'أرسل الطلب');
      await until(tester, 'sent', () => app.world.state == 'sent');
      expect(await app.picturesOnThePhone(), 0);
    });

    testWidgets('AC-6 AC-13 the sheet of the criminal record with the largest text', (tester) async {
      final world = begun()..hasConsent = true;
      world.own['criminalRecord']!.state = 'sent';
      await openJoining(tester, world: world, textSize: 2, still: true);
      await press(tester, 'ورقة «لا حكم عليه»');
      await settle(tester, 700);
      expect(shows('لا، أحضرها معي إلى المقابلة'), findsOneWidget);
      await complete(tester, 'the sheet of the record');
    });

    testWidgets('AC-6 whoever has agreed and closed the camera brings it and sends', (tester) async {
      final world = begun()..hasConsent = true;
      for (final MapEntry(key: kind, value: paper) in world.own.entries) {
        if (kind != 'criminalRecord') paper.state = 'sent';
      }
      await openJoining(tester, world: world);
      await laterOn(tester, 'صوّرت 8 من 9');
      await press(tester, 'التالية: ورقة «لا حكم عليه»');
      await settle(tester, 700);
      await press(tester, 'لا، أحضرها معي إلى المقابلة');
      await until(tester, 'all are there', () => shows('أرسل الطلب').evaluate().isNotEmpty);
      await settle(tester, 400);
      await press(tester, 'أرسل الطلب');
      await until(tester, 'sent', () => world.state == 'sent');
    });

    testWidgets('AC-6 on a small phone a press that comes too early shows what has to be ticked', (
      tester,
    ) async {
      final app = await openJoining(tester, world: begun());
      for (final kind in ['portrait', 'identityCard', 'drivingLicence']) {
        app.world.own[kind]!.state = 'sent';
      }
      await laterOn(tester, 'صوّرت 3 من 9');
      await press(tester, 'التالية: ورقة «لا حكم عليه»');
      await settle(tester, 800);
      await tester.tap(shows('وافق أولًا'));
      await settle(tester, 800);
      const tick = 'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.';
      expect(shows(tick).hitTestable(), findsOneWidget);
      final foot = tester.getRect(find.widgetWithText(Button, 'وافق أولًا'));
      expect(tester.getRect(shows(tick)).bottom, lessThanOrEqualTo(foot.top));
      expect(app.world.to('POST joining/consents'), isEmpty);
    });

    testWidgets('«من صوري» also stands beside the open camera', (tester) async {
      final app = await openJoining(tester, world: begun());
      await press(tester, 'ابدأ: صورتك الشخصية');
      await settle(tester, 600);
      await press(tester, 'من صوري');
      await until(tester, 'the chosen one', () => shows('واضحة، أرسلها').evaluate().isNotEmpty);
      expect(app.phone.chosen, 1);
    });
  });

  group('without internet', () {
    testWidgets(
      'AC-4 nine papers with a cut in the middle and a closed app: all arrive, none twice, none stays',
      (tester) async {
        final app = await openJoining(tester, world: begun());
        final Applicant(:world, :phone) = app;
        final first = _nine.take(4).toList();
        final count = [for (final kind in first) papers[kind]!.$2].reduce((a, b) => a + b);
        await photograph(tester, first, isFirst: true);
        await until(tester, 'four papers arrive', () => world.arrived.length == count);

        world.cut();
        await photograph(tester, _nine.skip(4).toList());
        await settle(tester, 1000);
        expect(screen(tester), contains(_strip));
        expect(screen(tester), contains('كل الأوراق جاهزة'));
        expect(screen(tester), contains('محفوظة على هاتفك، تُرسل حين يعود الإنترنت'));
        expect(await app.picturesOnThePhone(), _all - count);

        // The system closes the app, and it opens again, still without internet.
        await close(tester);
        await openJoining(tester, again: app);
        expect(screen(tester), contains('كل الأوراق جاهزة'));
        expect(await app.picturesOnThePhone(), _all - count);
        expect(world.arrived, hasLength(count));

        world.restore();
        await until(tester, 'all arrive by themselves', () => world.arrived.length >= _all);
        await settle(tester, 3000);
        expect(world.arrived, hasLength(_all), reason: 'none twice');
        expect({for (final (kind, part, _) in world.arrived) (kind, part)}, hasLength(_all));
        expect(world.own.values.map((paper) => paper.state).toSet(), {'sent'});
        // Each side is the picture that was taken for it.
        expect([for (final (_, _, picture) in world.arrived) picture]..sort(), phone.taken);
        expect(await app.picturesOnThePhone(), 0);
        expect(screen(tester), isNot(contains(_strip)));
        expect(shows('أرسل الطلب'), findsOneWidget);
      },
    );

    testWidgets('AC-4 an answer that was lost sends the same picture again with the same key', (
      tester,
    ) async {
      final app = await openJoining(tester, world: begun());
      app.world.losesAnswerTo = 'PUT joining/documents/portrait';
      await photograph(tester, ['portrait'], isFirst: true);
      await laterOn(tester, 'صوّرت 1 من 9');
      await until(
        tester,
        'the second try',
        () => app.world.to('PUT joining/documents/portrait/pictures/1').length == 2,
      );
      await settle(tester, 1000);
      expect(app.world.arrived, hasLength(1));
      expect(await app.picturesOnThePhone(), 0);
    });

    testWidgets('AC-4 a side that was taken again while it waited arrives as the newer one', (tester) async {
      final app = await openJoining(tester, world: begun());
      app.world.cut();
      await photograph(tester, ['portrait'], isFirst: true);
      await laterOn(tester, 'محفوظة على هاتفك، تُرسل حين يعود الإنترنت');
      await press(tester, 'صورتك الشخصية');
      await settle(tester, 600);
      await press(tester, 'صوّرها من جديد');
      await settle(tester, 900);
      await takeParts(tester, 1);
      await settle(tester, 800);
      expect(await app.picturesOnThePhone(), 1);
      app.world.restore();
      await until(tester, 'it arrives', () => app.world.arrived.isNotEmpty);
      await settle(tester, 2000);
      expect(app.world.arrived, [('portrait', 1, 2)]);
      expect(await app.picturesOnThePhone(), 0);
    });

    testWidgets('AC-4 a side taken again while the first one is on its way arrives last', (tester) async {
      final app = await openJoining(tester, world: begun());
      app.world.slow['PUT joining/documents/portrait/pictures/1'] = const Duration(seconds: 5);
      await photograph(tester, ['portrait'], isFirst: true);
      await settle(tester, 300);
      await press(tester, 'صورتك الشخصية');
      await settle(tester, 600);
      if (shows('صوّرها من جديد').evaluate().isNotEmpty) {
        await press(tester, 'صوّرها من جديد');
        await settle(tester, 900);
        await takeParts(tester, 1);
        await until(tester, 'both arrive', () => app.world.arrived.length == 2);
        expect(app.world.own['portrait']!.parts[1], 2);
      } else {
        // While it is on its way the row can not be pressed at all, as in the drawing.
        await until(tester, 'it arrives', () => app.world.arrived.isNotEmpty);
      }
      await settle(tester, 6000);
      expect(await app.picturesOnThePhone(), 0);
    });

    testWidgets('sending needs the internet, and says so', (tester) async {
      final world = begun();
      for (final paper in world.own.values) {
        paper.state = 'sent';
      }
      await openJoining(tester, world: world);
      world.cut();
      await laterOn(tester, _strip);
      // Its words say why it waits, and a press does nothing.
      await tester.tap(shows('ينتظر الإنترنت').last, warnIfMissed: false);
      await settle(tester, 600);
      world.restore();
      await settle(tester, 300);
      expect(world.state, 'draft');
    });
  });

  group('the answer', () {
    testWidgets('AC-7 a paper that was sent back: the reason is read, and that one alone is sent', (
      tester,
    ) async {
      final world = sent(papersAre: 'accepted')..sendBack('drivingLicence', 'الصورة غير واضحة');
      await openJoining(tester, world: world);
      expect(screen(tester), contains('نحتاج صورة أخرى'));
      expect(screen(tester), contains('الصورة غير واضحة'));
      expect(shows('صوّرها من جديد'), findsOneWidget);
      await press(tester, 'صوّرها من جديد');
      await settle(tester, 700);
      expect(screen(tester), contains('وجه الرخصة'));
      await takeParts(tester, 2);
      await until(tester, 'both sides arrive', () => world.arrived.length == 2);
      expect({for (final (kind, _, _) in world.arrived) kind}, {'drivingLicence'});
      await laterOn(tester, 'نراجع أوراقك');
    });

    testWidgets('AC-8 the interview stays on the page while a paper has to be photographed again', (
      tester,
    ) async {
      final world = sent(papersAre: 'accepted')
        ..meet(DateTime.utc(2027, 1, 6, 7), note: 'أحضر معك الهوية الأصلية')
        ..sendBack('insurance', 'الصورة مقصوصة');
      await openJoining(tester, world: world);
      for (final words in [
        ...['نحتاج صورة أخرى', 'الأربعاء 6 كانون الثاني', 'الساعة 10:00', 'أعزاز، شارع مخترع 1'],
        ...['أحضر معك الهوية الأصلية', 'لا يناسبني الموعد'],
      ]) {
        expect(screen(tester), contains(words));
      }
    });

    testWidgets('after the interview a criminal record that is still to be brought is asked for by name', (
      tester,
    ) async {
      final world = sent(papersAre: 'accepted')..isMet = true;
      world.own['criminalRecord']!.state = 'toBring';
      await openJoining(tester, world: world);
      expect(screen(tester), contains('بقيت ورقة «لا حكم عليه»'));
      expect(screen(tester), isNot(contains('بقيت خطوة عندنا')));
      world.own['criminalRecord']!.state = 'accepted';
      await laterOn(tester, 'بقيت خطوة عندنا');
    });

    testWidgets('once it is sent, a paper that has arrived offers nothing that does not work', (
      tester,
    ) async {
      final world = sent()..own['insurance'] = Paper();
      await openJoining(tester, world: world);
      await press(tester, 'بقيت ورقة واحدة، صوّرها');
      await settle(tester, 800);
      await tester.ensureVisible(shows('الهوية'));
      await tester.tap(shows('الهوية'), warnIfMissed: false);
      await settle(tester, 800);
      expect(shows('صوّرها من جديد'), findsNothing);
      // The one that is missing still opens the camera.
      await press(tester, 'تأمين السيارة');
      await laterOn(tester, 'صوّر');
    });

    testWidgets('an answer from before the sending does not bring the draft back', (tester) async {
      final world = begun();
      for (final paper in world.own.values) {
        paper.state = 'sent';
      }
      await openJoining(tester, world: world);
      await until(tester, 'all are there', () => shows('أرسل الطلب').evaluate().isNotEmpty);
      world
        ..late['POST joining/send'] = const Duration(seconds: 3)
        ..slow['GET joining'] = const Duration(seconds: 5);
      await press(tester, 'أرسل الطلب');
      final before = world.to('GET joining').length;
      feels(tester, ['inactive', 'hidden', 'paused', 'hidden', 'inactive', 'resumed']);
      await settle(tester, 100);
      expect(world.to('GET joining').length, before + 1);
      world.late.clear();
      await laterOn(tester, 'نراجع أوراقك');
      for (var second = 0; second < 5; second += 1) {
        await settle(tester, 1000);
        expect(screen(tester), contains('نراجع أوراقك'));
      }
    });

    testWidgets('AC-9 whoever has begun to work stays at work when an old answer arrives', (tester) async {
      final world = sent(papersAre: 'accepted');
      await openJoining(tester, world: world);
      world.activate();
      await laterOn(tester, 'أهلًا بك كابتن فادي');
      await settle(tester, 1000);
      world.captain.slow['GET me'] = const Duration(seconds: 6);
      feels(tester, ['inactive', 'hidden', 'paused', 'hidden', 'inactive', 'resumed']);
      await press(tester, 'هيا نبدأ');
      await settle(tester, 9000);
      expect(screen(tester), isNot(contains('أهلًا بك كابتن')));
    });

    testWidgets('AC-8 day, hour, place and note are shown, and a change appears by itself', (tester) async {
      final world = sent(papersAre: 'accepted')
        ..meet(DateTime.utc(2027, 1, 6, 7), note: 'أحضر معك الهوية الأصلية');
      await openJoining(tester, world: world);
      for (final words in [
        ...['نلتقي بك', 'الأربعاء 6 كانون الثاني', 'الساعة 10:00', 'أعزاز، شارع مخترع 1'],
        'أحضر معك الهوية الأصلية',
      ]) {
        expect(screen(tester), contains(words));
      }
      world.meet(DateTime.utc(2027, 1, 7, 9, 30));
      await laterOn(tester, 'الخميس 7 كانون الثاني');
      expect(screen(tester), contains('الساعة 12:30'));
      expect(screen(tester), isNot(contains('أحضر معك الهوية الأصلية')));
      expect(world.to('POST sign-in/codes'), hasLength(1));
    });

    testWidgets('a rejection says why, and «قدّم من جديد» goes on with the good papers', (tester) async {
      final world = sent(papersAre: 'accepted')..reject('المقعد الخلفي بلا أحزمة.');
      await openJoining(tester, world: world);
      expect(screen(tester), contains('لم نقبل طلبك هذه المرة'));
      expect(screen(tester), contains('المقعد الخلفي بلا أحزمة.'));
      await press(tester, 'قدّم من جديد');
      await laterOn(tester, 'صوّرت 7 من 9');
      expect(shows('التالية: ورقة «لا حكم عليه»'), findsOneWidget);
    });

    testWidgets('AC-9 the activation while the app is open: a welcome without a code, and then the work', (
      tester,
    ) async {
      final world = sent(papersAre: 'accepted')..meet(DateTime.utc(2027, 1, 6, 7));
      await openJoining(tester, world: world);
      world.activate();
      await laterOn(tester, 'أهلًا بك كابتن فادي');
      await settle(tester, 1000);
      await press(tester, 'هيا نبدأ');
      await settle(tester, 1500);
      if (shows('هاتفي جاهز').evaluate().isNotEmpty) {
        await press(tester, 'هاتفي جاهز');
        await settle(tester, 1000);
      }
      await press(tester, 'ابدأ العمل');
      await until(tester, 'at work', () => world.captain.atWork);
      expect(world.to('POST sign-in/codes'), hasLength(1), reason: 'only the first one');
    });

    testWidgets('AC-9 AC-11 activated while the app was closed: the welcome, and no picture stays', (
      tester,
    ) async {
      final app = await openJoining(
        tester,
        world: sent(papersAre: 'accepted')..sendBack('insurance', 'مقصوصة'),
      );
      app.world.cut();
      await press(tester, 'صوّرها من جديد');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await settle(tester, 600);
      expect(await app.picturesOnThePhone(), 1);
      await close(tester);
      app.world
        ..restore()
        ..activate();
      await openJoining(tester, again: app);
      await laterOn(tester, 'أهلًا بك كابتن فادي');
      await settle(tester, 1000);
      expect(await app.picturesOnThePhone(), 0);
      await press(tester, 'هيا نبدأ');
      await settle(tester, 1500);
      // From now on a captain, also after the app was closed.
      await close(tester);
      await openJoining(tester, again: app);
      expect(screen(tester), isNot(contains('أهلًا بك كابتن')));
      expect(screen(tester), isNot(contains('طلبك')));
    });

    testWidgets('CAP-8 AC-12 a car that is at work with somebody else', (tester) async {
      final world = sent(papersAre: 'accepted')..activate();
      await openJoining(tester, world: world);
      world.captain.refusals['POST captain/work'] = (409, {'code': 'car_busy'});
      if (shows('هاتفي جاهز').evaluate().isNotEmpty) {
        await press(tester, 'هاتفي جاهز');
        await settle(tester, 1000);
      }
      await press(tester, 'ابدأ العمل');
      await laterOn(tester, 'سيارتك في العمل الآن');
      expect(screen(tester), contains('تبدأ أنت حين يخرج هو من العمل.'));
      await press(tester, 'جرّب مرة أخرى');
      await laterOn(tester, 'ما زال يعمل بها.');
      world.captain.refusals.clear();
      await press(tester, 'جرّب مرة أخرى');
      await until(tester, 'at work', () => world.captain.atWork);
    });
  });

  group('leaving', () {
    Future<void> expectNothingLeft(Applicant app) async {
      await settle(app.tester, 1500);
      expect(await app.picturesOnThePhone(), 0);
      final left = jsonEncode(await keptOnThePhone());
      for (final personal in ['فادي', 'سلوم', '156640', '944000123', 'a-session', '/9j/']) {
        expect(left, isNot(contains(personal)));
      }
    }

    testWidgets('AC-10 «احذف الطلب» asks once, erases it, and leaves nothing on the phone', (tester) async {
      final app = await openJoining(tester, world: begun());
      await photograph(tester, ['portrait'], isFirst: true);
      await until(tester, 'it arrives', () => app.world.arrived.isNotEmpty);
      await press(tester, 'احذف الطلب');
      await settle(tester, 500);
      expect(screen(tester), contains('تحذف الطلب؟'));
      await press(tester, 'لا، أبقِه');
      expect(app.world.to('DELETE joining'), isEmpty);
      await press(tester, 'احذف الطلب');
      await settle(tester, 500);
      await press(tester, 'احذف الطلب وأوراقه');
      await until(tester, 'it is gone', () => app.world.isOver);
      await expectNothingLeft(app);
      // The same number begins again, with a new code.
      await comeIn(tester);
      expect(screen(tester), contains('انضم إلى نوينا'));
      expect(app.world.to('POST sign-in/codes'), hasLength(2));
    });

    testWidgets('AC-10 «اسحب الطلب» on a sent application', (tester) async {
      final app = await openJoining(tester, world: sent());
      await press(tester, 'اسحب الطلب');
      await settle(tester, 500);
      await press(tester, 'احذف الطلب وأوراقه');
      await until(tester, 'it is gone', () => app.world.isOver);
      await expectNothingLeft(app);
    });

    testWidgets('AC-10 a withdrawal whose answer was lost still ends', (tester) async {
      final app = await openJoining(tester, world: sent());
      app.world.losesAnswerTo = 'DELETE joining';
      await press(tester, 'اسحب الطلب');
      await settle(tester, 500);
      await press(tester, 'احذف الطلب وأوراقه');
      await settle(tester, 1000);
      if (shows('احذف الطلب وأوراقه').evaluate().isNotEmpty) await press(tester, 'احذف الطلب وأوراقه');
      await until(tester, 'the sign-in', () => shows('اكتب رقمك أولًا').evaluate().isNotEmpty);
      await expectNothingLeft(app);
    });

    testWidgets('AC-11 erased by the office or by time: the waiting pictures go, and the person is told', (
      tester,
    ) async {
      final app = await openJoining(tester, world: begun());
      app.world.cut();
      await photograph(tester, ['portrait'], isFirst: true);
      await settle(tester, 500);
      expect(await app.picturesOnThePhone(), 1);
      app.world
        ..over('application_over')
        ..restore();
      await laterOn(tester, 'انتهى طلبك');
      expect(shows('اكتب رقمك أولًا'), findsOneWidget);
      await expectNothingLeft(app);
      expect(app.world.arrived, isEmpty);
    });

    /// On the page of the car, with this plate in place of the old one.
    Future<void> writePlate(WidgetTester tester, String plate) async {
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await settle(tester, 1000);
      await tester.enterText(find.byType(EditableText).at(1), plate);
      await settle(tester, 300);
    }

    testWidgets('AC-4 the same plate written in another way keeps the waiting papers', (tester) async {
      final app = await openJoining(tester, world: begun());
      for (final kind in _nine) {
        if (kind != 'insurance') app.world.own[kind]!.state = 'sent';
      }
      await laterOn(tester, 'صوّرت 8 من 9');
      app.world.refusals['PUT joining/documents/insurance/pictures/1'] = (500, {'code': 'internal_error'});
      await photograph(tester, ['insurance']);
      await settle(tester, 600);
      await writePlate(tester, 'حلب156640');
      await press(tester, 'التالي');
      await settle(tester, 2000);
      expect(app.world.car!['plate'], 'حلب156640');
      expect(await app.picturesOnThePhone(), 1);
      app.world.refusals.clear();
      feels(tester, ['inactive', 'hidden', 'paused', 'hidden', 'inactive', 'resumed']);
      await until(tester, 'it arrives', () => app.world.arrived.isNotEmpty);
    });

    testWidgets('a change of the car that waits for a picture shows it, and goes out once', (tester) async {
      final app = await openJoining(tester, world: begun());
      app.world.slow['PUT joining/documents/portrait/pictures/1'] = const Duration(seconds: 8);
      await photograph(tester, ['portrait'], isFirst: true);
      await writePlate(tester, 'حلب 999111');
      await press(tester, 'التالي');
      expect(app.world.to('PUT joining'), isEmpty);
      final button = find.widgetWithText(Button, 'التالي');
      expect(tester.widget<Button>(button).busy, isTrue);
      await tester.tap(button);
      await until(tester, 'the papers', () => shows('التالية: الهوية').evaluate().isNotEmpty);
      expect(app.world.to('PUT joining'), hasLength(1));
      expect(app.world.car!['plate'], 'حلب 999111');
    });

    testWidgets('AC-4 another car takes the waiting papers of the old one away', (tester) async {
      final app = await openJoining(tester, world: begun());
      for (final kind in _nine) {
        if (kind != 'insurance') app.world.own[kind]!.state = 'sent';
      }
      await laterOn(tester, 'صوّرت 8 من 9');
      final path = 'PUT joining/documents/insurance/pictures/1';
      app.world.refusals[path] = (500, {'code': 'internal_error'});
      await photograph(tester, ['insurance']);
      await settle(tester, 600);
      expect(await app.picturesOnThePhone(), 1);
      await tester.tap(find.bySemanticsLabel('رجوع').first);
      await settle(tester, 1000);
      expect(screen(tester), contains('بأي سيارة تعمل؟'));
      await tester.enterText(find.byType(EditableText).at(1), 'حلب 999111');
      await settle(tester, 300);
      app.world.refusals.clear();
      final before = app.world.arrived.length;
      await press(tester, 'التالي');
      await settle(tester, 3000);
      expect(await app.picturesOnThePhone(), 0);
      // It belonged to the other plate. Whatever arrived did so before the change.
      expect(app.world.own['insurance']!.parts, isEmpty, reason: '${app.world.arrived.skip(before)}');
    });
  });

  group('everybody', () {
    /// Every page and every sheet, one after the other.
    Future<void> everyPage(
      WidgetTester tester,
      Applicant app,
      Future<void> Function(String page) look,
    ) async {
      final Applicant(:world, :phone) = app;
      await look('join');
      await press(tester, 'أريد من يساعدني');
      await look('the office');
      Navigator.of(tester.element(find.byType(RichText).last)).pop();
      await settle(tester, 800);
      await press(tester, 'ابدأ الطلب');
      await settle(tester, 1000);
      await look('the name');
      await tester.enterText(find.byType(EditableText).at(0), 'فادي');
      await tester.enterText(find.byType(EditableText).at(1), 'سلوم');
      await settle(tester, 300);
      await press(tester, 'التالي');
      await settle(tester, 1000);
      await look('the car');
      await press(tester, 'سيارة خاصة');
      // A choice that is half scrolled away is smaller than a thumb, and no mistake of the page.
      await tester.ensureVisible(shows('بأي سيارة تعمل؟'));
      await look('a private car');
      await press(tester, 'تكسي أصفر');
      await tester.enterText(find.byType(EditableText).at(0), 'كيا ريو 2012');
      await settle(tester, 300);
      await tester.enterText(find.byType(EditableText).at(1), 'حلب 156640');
      await settle(tester, 300);
      await press(tester, 'لا، لشخص آخر');
      await press(tester, 'التالي');
      await settle(tester, 1000);
      await look('the papers');
      await press(tester, 'ابدأ: صورتك الشخصية');
      await settle(tester, 700);
      await look('the camera');
      await press(tester, 'صوّر');
      await until(tester, 'the picture', () => shows('واضحة، أرسلها').evaluate().isNotEmpty);
      await settle(tester, 300);
      await look('the picture');
      await press(tester, 'واضحة، أرسلها');
      await until(tester, 'it arrives', () => world.arrived.isNotEmpty);
      await laterOn(tester, 'صوّرت 1 من 9');
      // Until then the row cannot be pressed, and a busy computer needs longer.
      await until(tester, 'the phone knows that it arrived', () => shows('نرسلها').evaluate().isEmpty);
      await look('one paper');
      await press(tester, 'صورتك الشخصية');
      await look('take it again');
      await press(tester, 'الصورة جيدة');
      phone.isLocked = true;
      await press(tester, 'التالية: الهوية');
      await settle(tester, 700);
      await look('a locked camera');
      phone.isLocked = false;
      await tester.tap(find.bySemanticsLabel('أغلق').last);
      await settle(tester, 1000);
      for (final kind in ['identityCard', 'drivingLicence']) {
        world.own[kind]!.state = 'sent';
      }
      await laterOn(tester, 'صوّرت 3 من 9');
      await press(tester, 'التالية: ورقة «لا حكم عليه»');
      await settle(tester, 800);
      await look('the consent');
      await press(tester, 'لا، أحضرها معي إلى المقابلة');
      await laterOn(tester, 'تحضرها معك إلى المقابلة');
      world.cut();
      await laterOn(tester, _strip);
      await look('without internet');
      world.restore();
      await press(tester, 'احذف الطلب');
      await look('deleting');
      await press(tester, 'لا، أبقِه');
      for (final MapEntry(key: kind, value: paper) in world.own.entries) {
        if (kind != 'criminalRecord') paper.state = 'sent';
      }
      await until(tester, 'all are there', () => shows('أرسل الطلب').evaluate().isNotEmpty);
      await settle(tester, 400);
      await press(tester, 'أرسل الطلب');
      await laterOn(tester, 'نراجع أوراقك');
      await look('under review');
      world.sendBack('insurance', 'الصورة مقصوصة من الأسفل');
      await laterOn(tester, 'نحتاج صورة أخرى');
      await look('sent back');
      for (final MapEntry(key: kind, value: paper) in world.own.entries) {
        if (kind != 'criminalRecord') paper.state = 'accepted';
      }
      world.meet(DateTime.utc(2027, 1, 6, 7), note: 'أحضر معك الهوية الأصلية');
      await laterOn(tester, 'نلتقي بك');
      await look('the interview');
      await press(tester, 'لا يناسبني الموعد');
      await look('another time');
      await press(tester, 'أبقي الموعد');
      world.isMet = true;
      await laterOn(tester, 'بقيت ورقة «لا حكم عليه»');
      await look('one paper left');
      world.own['criminalRecord']!.state = 'accepted';
      await laterOn(tester, 'بقيت خطوة عندنا');
      await look('one step left');
      world.reject('المقعد الخلفي بلا أحزمة.');
      await laterOn(tester, 'لم نقبل طلبك هذه المرة');
      await look('rejected');
      world.activate();
      await laterOn(tester, 'أهلًا بك كابتن فادي');
      await look('welcome');
      await settle(tester, 1500);
      world.captain.refusals['POST captain/work'] = (409, {'code': 'car_busy'});
      await press(tester, 'هيا نبدأ');
      await until(tester, 'the work', () => shows('هيا نبدأ').evaluate().isEmpty);
      await settle(tester, 1000);
      if (shows('هاتفي جاهز').evaluate().isNotEmpty) {
        await press(tester, 'هاتفي جاهز');
        await settle(tester, 1000);
      }
      await press(tester, 'ابدأ العمل');
      await laterOn(tester, 'سيارتك في العمل الآن');
      await look('a busy car');
      world.captain.refusals.clear();
      await press(tester, 'أنتظر');
    }

    /// With everything that the team can set: a phone to call and an office to come to.
    JoiningWorld withOffice() => JoiningWorld()
      ..captain.home.addAll({
        'supportPhone': '+963944000999',
        'office': {'address': 'أعزاز، شارع مخترع 1', 'hours': 'من 9:00 إلى 17:00'},
      });

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-13 by ${setting.name}, text × $textSize: nothing is cut or hidden', (tester) async {
          final app = await openJoining(
            tester,
            world: withOffice(),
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

    testWidgets('AC-13 a screen reader finds a name on everything that can be pressed', (tester) async {
      final handle = tester.ensureSemantics();
      final app = await openJoining(tester, world: withOffice(), still: true);
      await everyPage(tester, app, (page) async {
        await settle(tester, 300);
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline), reason: page);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline), reason: page);
      });
      handle.dispose();
    });

    for (final textSize in [1.0, 2.0]) {
      testWidgets('AC-1 AC-13 the sheet that says what to bring, text × $textSize', (tester) async {
        await openJoining(tester, world: withOffice(), isIn: false, textSize: textSize, still: true);
        await press(tester, 'كيف أصير كابتنًا في نوينا؟');
        await settle(tester, 800);
        await complete(tester, 'what to bring');
        for (final paper in ['هويتك ورخصة قيادتك', 'أفضّل أن أتصل']) {
          expect(screen(tester), contains(paper));
        }
        await press(tester, 'أكتب رقمي');
        await settle(tester, 800);
        expect(shows('كن كابتنًا معنا'), findsNothing);
      });
    }

    testWidgets('AC-13 with the largest text the button of the camera is seen without scrolling', (
      tester,
    ) async {
      await openJoining(tester, world: begun(), textSize: 2);
      await press(tester, 'ابدأ: صورتك الشخصية');
      await settle(tester, 800);
      expect(shows('صوّر').hitTestable(), findsOneWidget);
      expect(tester.getRect(shows('صوّر')).bottom, lessThanOrEqualTo(640));
    });
  });
}
