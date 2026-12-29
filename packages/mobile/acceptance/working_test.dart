// S-018: what a captain reads and sends when a paper ends, the car or the portrait changes, or the account is
// suspended, with every way in which a line and a decision come in between.
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_test.dart' show complete;
import 'customer_world.dart' show keptOnThePhone;
import 'working_world.dart';

const _stopped = 'حسابك موقوف';
const _why = 'طلب مبلغًا فوق السعر في رحلتين.';
const _said = 'الزبون أضاف محطة في الطريق، واتفقنا على المبلغ.';

Future<void> typeKeys(WidgetTester tester, String digits) async {
  for (final digit in digits.split('')) {
    final key = find.byKey(ValueKey('key-$digit')).last;
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pump(const Duration(milliseconds: 30));
  }
  await settle(tester, 1500);
}

/// He is suspended and has the page for his appeal before him.
Future<Working> writing(WidgetTester tester, {CaptainWorld? world}) async {
  final app = await openWorking(tester, world: (world ?? withPapers())..suspend(_why));
  await press(tester, 'أعترض');
  await settle(tester, 600);
  expect(screen(tester), contains('ماذا حدث من جهتك؟'));
  return app;
}

/// A yellow taxi of his own: type, name, plate.
Future<void> nameCar(WidgetTester tester, {bool isPrivate = false, bool isOwn = true}) async {
  await press(tester, isPrivate ? 'سيارة خاصة' : 'تكسي أصفر');
  await tester.enterText(find.byType(EditableText).first, 'كيا سيراتو 2016');
  await tester.enterText(find.byType(EditableText).at(1), 'حلب 224871');
  await settle(tester, 300);
  if (isPrivate) await press(tester, 'فضي');
  await press(tester, isOwn ? 'نعم، باسمي' : 'لا، لشخص آخر');
  await press(tester, 'التالي');
  await seen(tester, 'أوراق السيارة الجديدة');
  await settle(tester, 900);
}

/// Every paper that the big button asks for.
Future<void> photographAll(WidgetTester tester, List<(String, int)> papers) async {
  for (final (at, (name, parts)) in papers.indexed) {
    final button = '${at == 0 ? 'ابدأ' : 'التالية'}: $name';
    await until(tester, button, () => shows(button).evaluate().isNotEmpty);
    await settle(tester, 300);
    await press(tester, button);
    await settle(tester, 700);
    await takeParts(tester, parts);
  }
}

const _papersOfTaxi = [('أوراق السيارة', 2), ('تأمين السيارة', 1), ('صور السيارة', 4)];

void main() {
  setUpAll(loadFont);

  group('a paper that ends', () {
    testWidgets('AC-1 is said on the page of the work, and Nawaina hears once that it was shown', (
      tester,
    ) async {
      final app = await openWorking(tester, world: withPapers()..has('drivingLicence', 7));
      expect(screen(tester), contains('رخصة القيادة: تنتهي بعد 7 أيام.'));
      expect(screen(tester), isNot(contains('تأمين السيارة: ')));
      app.world.tell();
      await settle(tester, 8000);
      final shown = app.world.to('POST captain/reminders').toList();
      expect(shown, hasLength(1));
      expect(app.world.bodyOf(shown.single), {'kind': 'drivingLicence'});
    });

    for (final (days, words) in [
      (30, 'تنتهي بعد 30 يومًا.'),
      (2, 'تنتهي بعد يومين.'),
      (1, 'تنتهي غدًا.'),
      (0, 'تنتهي اليوم.'),
    ]) {
      testWidgets('AC-1 $days days before', (tester) async {
        await openWorking(tester, world: withPapers()..has('insurance', days));
        expect(screen(tester), contains('تأمين السيارة: $words'));
      });
    }

    testWidgets('AC-1 without internet it is still said, and counted when it is back', (tester) async {
      final app = await openWorking(tester, world: withPapers()..has('insurance', 7));
      await close(tester);
      final before = app.world.to('POST captain/reminders').length;
      app.world.cut();
      await openWorking(tester, again: app);
      expect(screen(tester), contains('تأمين السيارة: تنتهي بعد 7 أيام.'));
      app.world.restore();
      await until(tester, 'the reminder', () => app.world.to('POST captain/reminders').length == before + 1);
    });

    testWidgets('AC-1 my papers say when each one ends, and show no picture', (tester) async {
      await openWorking(tester, world: withPapers()..has('drivingLicence', 7));
      await press(tester, 'حسابي');
      expect(screen(tester), contains('رخصة القيادة: تنتهي قريبًا'));
      await press(tester, 'وثائقي');
      await settle(tester, 600);
      expect(screen(tester), contains('نذكّرك قبل أن تنتهي وثيقة. ولا تظهر صورها على الهاتف حفاظًا عليك.'));
      for (final name in ['رخصة القيادة', 'تأمين السيارة', 'الهوية']) {
        expect(shows(name), findsOneWidget);
      }
      expect(screen(tester), contains('تنتهي بعد 7 أيام'));
      expect(screen(tester), contains(RegExp(r'تنتهي في \d+ \S+( \S+)? 20\d\d')));
      expect(shows('صوّر الجديدة: رخصة القيادة'), findsOneWidget);
    });

    testWidgets('AC-2 ended yesterday: it is said, and the work and its orders go on', (tester) async {
      final app = await openWorking(tester, world: withPapers()..has('insurance', -1));
      const words = 'تأمين السيارة: انتهت أمس. قد نوقف حسابك حتى تصل الجديدة.';
      expect(screen(tester), contains(words));
      await press(tester, 'ابدأ العمل');
      await app.phone.standAt(market);
      expect(app.world.atWork, isTrue);
      expect(screen(tester), contains(words));
      app.world.order();
      await settle(tester, 1500);
      expect(shows('أقبل الرحلة'), findsOneWidget);
    });

    testWidgets(
      'AC-3 the newer one goes from the notice, both sides, and the old one stays until the answer',
      (tester) async {
        final app = await openWorking(tester, world: withPapers()..has('drivingLicence', 7));
        await press(tester, 'صوّر الجديدة');
        await settle(tester, 700);
        await takeParts(tester, 2);
        await seen(tester, 'نراجع رخصة القيادة الجديدة، وتجد الجواب هنا.');
        expect(
          [for (final one in app.world.pictures) (one.$1, one.$2, one.$3)],
          [('own', 'drivingLicence', 1), ('own', 'drivingLicence', 2)],
        );
        await press(tester, 'تمام');
        expect(screen(tester), contains('وصلت الجديدة: رخصة القيادة. نراجعها.'));
        expect(shows('صوّر الجديدة'), findsNothing);
        expect(await app.picturesOnThePhone(), 0);
        await press(tester, 'حسابي');
        expect(screen(tester), contains('نراجع الجديدة'));

        app.world.sendBack('drivingLicence', 'الصورة مقصوصة من الأسفل');
        await press(tester, 'العمل');
        await seen(tester, 'رخصة القيادة: نحتاج صورة أخرى. الصورة مقصوصة من الأسفل');
        await press(tester, 'صوّر الجديدة');
        await settle(tester, 700);
        await takeParts(tester, 2);
        await seen(tester, 'نراجع رخصة القيادة الجديدة، وتجد الجواب هنا.');
        await press(tester, 'تمام');
        app.world.accept('drivingLicence');
        await until(tester, 'nothing is left', () => !screen(tester).contains('رخصة القيادة'));
      },
    );

    testWidgets('AC-3 a paper that is still good can be sent anew from its sheet', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'حسابي');
      expect(screen(tester), contains('كلها سارية'));
      await press(tester, 'وثائقي');
      await settle(tester, 600);
      await press(tester, 'تأمين السيارة');
      expect(screen(tester), contains('إن صارت عندك وثيقة أحدث، فأرسل صورتها. تعمل بالقديمة حتى نراجعها.'));
      expect(screen(tester), contains('فريق نوينا'));
      await press(tester, 'أرسل الجديدة');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await seen(tester, 'نراجع تأمين السيارة الجديدة، وتجد الجواب هنا.');
      await press(tester, 'تمام');
      expect(screen(tester), contains('وصلت الجديدة، ونراجعها'));
      expect(app.world.pictures.single.$2, 'insurance');
    });

    testWidgets(
      'AC-12 photographed without internet it is kept, also when the app is closed, and goes once',
      (tester) async {
        final app = await openWorking(tester, world: withPapers()..has('insurance', -1));
        app.world.cut();
        await press(tester, 'صوّر الجديدة');
        await settle(tester, 700);
        await takeParts(tester, 1);
        await seen(tester, 'محفوظة على هاتفك');
        expect(shows('وصلت'), findsNothing);
        expect(await app.picturesOnThePhone(), 1);
        await close(tester);
        await openWorking(tester, again: app);
        expect(await app.picturesOnThePhone(), 1);
        expect(screen(tester), contains('محفوظة على هاتفك'));
        app.world.restore();
        await until(tester, 'it arrives', () => app.world.pictures.isNotEmpty);
        await settle(tester, 8000);
        expect(app.world.pictures, hasLength(1));
        expect(await app.picturesOnThePhone(), 0);
        expect(screen(tester), contains('وصلت الجديدة: تأمين السيارة. نراجعها.'));
      },
    );

    testWidgets('AC-12 when the answer is lost the same picture goes again with the same key', (
      tester,
    ) async {
      final app = await openWorking(tester, world: withPapers()..has('insurance', 7));
      app.world.losesAnswerTo = 'PUT captain/documents/insurance/pictures/1';
      await press(tester, 'صوّر الجديدة');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await seen(tester, 'وصلت الجديدة: تأمين السيارة');
      final sent = app.world.to('PUT captain/documents/insurance/pictures/1').toList();
      expect(sent.length, greaterThan(1));
      expect(sent.map(app.world.keyOf).toSet(), hasLength(1));
      expect(app.world.pictures, hasLength(1));
    });

    testWidgets('INV-12 whoever signs out is warned, and no picture stays', (tester) async {
      final app = await openWorking(tester, world: withPapers()..has('insurance', 7));
      app.world.cut();
      await press(tester, 'صوّر الجديدة');
      await settle(tester, 700);
      await takeParts(tester, 1);
      expect(await app.picturesOnThePhone(), 1);
      await press(tester, 'حسابي');
      await press(tester, 'تسجيل الخروج');
      expect(screen(tester), contains('على هاتفك صور لم تصل إلينا بعد.'));
      await press(tester, 'تسجيل الخروج');
      await settle(tester, 2000);
      expect(await app.picturesOnThePhone(), 0);
      expect(jsonEncode(await keptOnThePhone()), isNot(contains('insurance')));
    });
  });

  group('a suspension', () {
    testWidgets('AC-4 AC-6 at work: the work ends, and he reads the exact words and no name', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'ابدأ العمل');
      await app.phone.standAt(market);
      app.world
        ..order()
        ..suspend(_why);
      await settle(tester, 1500);
      expect(screen(tester), contains(_stopped));
      expect(screen(tester), contains('لا تصلك طلبات الآن. رحلاتك وحسابك مفتوحة لك.'));
      expect(screen(tester), contains(_why));
      expect(shows('ابدأ العمل'), findsNothing);
      expect(shows('أقبل الرحلة'), findsNothing);
      expect(app.phone.isWorking, isFalse);
      expect(app.phone.ringing, isNull);
      await press(tester, 'رحلاتي');
      await press(tester, 'العمل');
      expect(screen(tester), contains(_stopped));
    });

    testWidgets('AC-4 pressed before he heard of it, «ابدأ العمل» leads to the reason', (tester) async {
      final app = await openWorking(tester);
      // Off work nobody tells the phone.
      app.world.suspend(_why);
      await press(tester, 'ابدأ العمل');
      await seen(tester, _stopped);
      expect(screen(tester), contains(_why));
      expect(app.world.atWork, isFalse);
    });

    testWidgets('AC-4 without internet a closed app still knows it', (tester) async {
      final app = await openWorking(tester, world: withPapers()..suspend(_why));
      await close(tester);
      app.world.cut();
      await openWorking(tester, again: app);
      expect(screen(tester), contains(_stopped));
      expect(screen(tester), contains(_why));
    });

    testWidgets('AC-5 during a ride nothing is said before its receipt', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'ابدأ العمل');
      await app.phone.standAt(market);
      app.world.order();
      await settle(tester, 1500);
      await press(tester, 'أقبل الرحلة');
      app.world.suspend(_why);
      await settle(tester, 4000);
      expect(screen(tester), isNot(contains(_stopped)));
      await app.phone.standAt(meeting);
      await press(tester, 'وصلت');
      await settle(tester, 1000);
      await typeKeys(tester, app.world.code);
      await app.phone.standAt(hospital);
      await press(tester, 'وصلنا');
      expect(screen(tester), isNot(contains(_stopped)));
      await press(tester, 'استلمت 160 ل.س');
      await settle(tester, 3000);
      expect(screen(tester), isNot(contains(_why)));
      expect(screen(tester), contains('160'));
      // The page of the receipt leads on, whichever words it uses for it.
      final on = ['أكمل العمل', 'تمام', 'التالي'].firstWhere((word) => shows(word).evaluate().isNotEmpty);
      await press(tester, on);
      await seen(tester, _stopped);
      expect(screen(tester), contains(_why));
    });

    testWidgets('AC-6 AC-7 he answers with words and a picture, and reads by when somebody answers', (
      tester,
    ) async {
      final app = await writing(tester);
      expect(screen(tester), contains(_why));
      expect(shows('أرسل الاعتراض'), findsNothing);
      expect(shows('اكتب ما حدث أولًا'), findsOneWidget);
      await write(tester, 'لا');
      expect(shows('اكتب ما حدث أولًا'), findsOneWidget);
      await write(tester, _said);
      await press(tester, 'أضف صورة');
      await settle(tester, 700);
      await press(tester, 'صوّر');
      await until(tester, 'the picture', () => shows('أعد التصوير').evaluate().isNotEmpty);
      await settle(tester, 300);
      await sayClear(tester, 'واضحة، أضفها');
      expect(shows('صورة واحدة'), findsOneWidget);
      // The words stood there meanwhile.
      expect(tester.widget<EditableText>(find.byType(EditableText).last).controller.text, _said);
      await press(tester, 'أرسل الاعتراض');
      await seen(tester, 'كتبت لنا');
      final body = app.world.bodyOf(app.world.to('POST captain/appeals').single);
      expect(body['words'], _said);
      expect(PapersPhone.numberOf(body['picture'] as String), app.camera.taken.last);
      expect(screen(tester), contains(_said));
      expect(screen(tester), contains(RegExp(r'يجيبك شخص من الفريق قبل \S+ \d+ .+، \d\d:\d\d\.')));
      expect(shows('أعترض'), findsNothing);
      expect(await app.picturesOnThePhone(), 0);
    });

    testWidgets('AC-7 after 48 hours he reads that it went to the owner', (tester) async {
      final app = await writing(tester);
      await write(tester, _said);
      await press(tester, 'أرسل الاعتراض');
      await seen(tester, 'كتبت لنا');
      app.world.beLate();
      await seen(tester, 'تأخرنا عليك، ونعتذر. وصل اعتراضك إلى مدير نوينا نفسه، وهو من يجيبك.');
      expect(screen(tester), isNot(contains('يجيبك شخص من الفريق')));
      expect(screen(tester), contains(_stopped));
    });

    testWidgets('AC-8 after an answer that keeps it he can write again', (tester) async {
      final app = await writing(tester);
      await write(tester, _said);
      await press(tester, 'أرسل الاعتراض');
      await seen(tester, 'كتبت لنا');
      app.world.keep('راجعنا الرحلتين، ولم يكن فيهما محطة.');
      await seen(tester, 'جوابنا على اعتراضك');
      expect(screen(tester), contains('راجعنا الرحلتين، ولم يكن فيهما محطة.'));
      await press(tester, 'عندي شيء جديد أقوله');
      await settle(tester, 600);
      // The old words went, and are not written twice.
      expect(tester.widget<EditableText>(find.byType(EditableText).last).controller.text, isEmpty);
      await write(tester, 'هذا رقم الزبون الذي اتفق معي');
      await press(tester, 'أرسل الاعتراض');
      await until(tester, 'two', () => app.world.to('POST captain/appeals').length == 2);
      await seen(tester, 'هذا رقم الزبون الذي اتفق معي');
    });

    testWidgets('AC-8 lifted: he reads it while the app is open, and starts the work himself', (
      tester,
    ) async {
      final app = await openWorking(tester, world: withPapers()..suspend(_why));
      app.world.lift();
      await seen(tester, 'عدت إلى العمل. شكرًا لصبرك.');
      // The page before is still leaving.
      await settle(tester, 900);
      expect(screen(tester), isNot(contains(_stopped)));
      expect(app.world.atWork, isFalse);
      await press(tester, 'ابدأ العمل');
      await settle(tester, 1500);
      expect(app.world.atWork, isTrue);
      await press(tester, 'أوقف العمل');
      expect(screen(tester), isNot(contains('شكرًا لصبرك')));
    });

    testWidgets('AC-9 for an ended paper the big button photographs it, and he stays suspended', (
      tester,
    ) async {
      final app = await openWorking(
        tester,
        world: withPapers()
          ..has('insurance', -3)
          ..suspend('انتهى تأمين سيارتك.', paper: 'insurance'),
      );
      await press(tester, 'صوّر الجديدة');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await seen(tester, 'نراجع تأمين السيارة الجديدة، وتجد الجواب هنا.');
      await press(tester, 'تمام');
      expect(screen(tester), contains('وصلت الجديدة من تأمين السيارة. نراجعها ثم نعيدك إلى العمل.'));
      expect(shows('أعترض'), findsOneWidget);
      app.world.sendBack('insurance', 'التاريخ غير واضح');
      await seen(tester, 'التاريخ غير واضح');
      expect(shows('صوّر الجديدة'), findsOneWidget);
      app.world.accept('insurance');
      await settle(tester, 12000);
      expect(screen(tester), contains(_stopped));
    });

    testWidgets('AC-12 without internet an appeal is not sent, the page says so, and the words stay', (
      tester,
    ) async {
      final app = await writing(tester);
      await write(tester, _said);
      app.world.cut();
      await until(tester, 'it is offline', () => shows('ينتظر الإنترنت').evaluate().isNotEmpty);
      await settle(tester, 9000);
      expect(app.world.to('POST captain/appeals'), isEmpty);
      expect(tester.widget<EditableText>(find.byType(EditableText).last).controller.text, _said);
      // Also for whoever goes back meanwhile.
      await app.back();
      await press(tester, 'أعترض');
      await settle(tester, 600);
      expect(tester.widget<EditableText>(find.byType(EditableText).last).controller.text, _said);
      app.world.restore();
      await until(tester, 'it can be sent', () => shows('أرسل الاعتراض').evaluate().isNotEmpty);
      await settle(tester, 3000);
      // Nothing left by itself.
      expect(app.world.to('POST captain/appeals'), isEmpty);
      await press(tester, 'أرسل الاعتراض');
      await seen(tester, 'كتبت لنا');
    });

    testWidgets('AC-12 the answer to an appeal takes long, and its button cannot be pressed twice', (
      tester,
    ) async {
      final app = await writing(tester);
      app.world.slow['POST captain/appeals'] = const Duration(seconds: 5);
      await write(tester, _said);
      await press(tester, 'أرسل الاعتراض');
      await press(tester, 'أرسل الاعتراض');
      expect(screen(tester), contains('ماذا حدث من جهتك؟'));
      await seen(tester, 'كتبت لنا');
      expect(app.world.to('POST captain/appeals'), hasLength(1));
    });

    testWidgets('AC-12 the answer to an appeal is lost: once more, with the same key', (tester) async {
      final app = await writing(tester);
      app.world.losesAnswerTo = 'POST captain/appeals';
      await write(tester, _said);
      await press(tester, 'أرسل الاعتراض');
      await settle(tester, 6000);
      if (shows('أرسل الاعتراض').evaluate().isNotEmpty) await press(tester, 'أرسل الاعتراض');
      await seen(tester, 'كتبت لنا');
      expect(app.world.to('POST captain/appeals').map(app.world.keyOf).toSet(), hasLength(1));
    });
  });

  group('another car', () {
    testWidgets('AC-10 named, photographed and sent, while the present one goes on', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      await press(tester, 'غيّرت سيارتي');
      await settle(tester, 600);
      expect(screen(tester), contains('تعمل بسيارتك الحالية حتى نوافق ونفحص الجديدة.'));
      await nameCar(tester);
      expect(screen(tester), contains('للسيارة كيا سيراتو 2016، لوحة حلب 224871.'));
      expect(app.world.bodyOf(app.world.to('PUT captain/car-change').single)['car'], {
        ...{'type': 'taxi', 'model': 'كيا سيراتو 2016', 'colour': 'أصفر', 'plate': 'حلب 224871'},
        'isOwn': true,
      });
      await photographAll(tester, _papersOfTaxi);
      await until(tester, 'all arrived', () => app.world.pictures.length == 7);
      await seen(tester, 'أرسلها للمراجعة');
      await settle(tester, 600);
      await press(tester, 'أرسلها للمراجعة');
      await seen(
        tester,
        'نراجع سيارتك الجديدة: كيا سيراتو 2016، لوحة حلب 224871. تعمل بهذه حتى نوافق ونفحص الجديدة في المكتب.',
      );
      expect(screen(tester), contains('حلب 123456'));
      expect(app.world.carChange!['state'], 'sent');

      app.world.sendBackOfCar('insurance', 'التأمين باسم سيارة أخرى');
      await seen(tester, 'التأمين باسم سيارة أخرى');
      await press(tester, 'صوّرها من جديد');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await until(tester, 'it arrives', () => app.world.pictures.length == 8);
      app.world.acceptCar();
      await seen(tester, 'حلب 224871');
      await until(tester, 'nothing waits', () => shows('غيّرت سيارتي').evaluate().isNotEmpty);
    });

    testWidgets('AC-10 a private car of somebody else asks for its permit and the consent', (tester) async {
      await openWorking(tester);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      await press(tester, 'غيّرت سيارتي');
      await settle(tester, 600);
      await nameCar(tester, isPrivate: true, isOwn: false);
      expect(screen(tester), contains('صوّر 6 أوراق'));
      for (final name in ['تصريح النقل بالتطبيق', 'موافقة صاحب السيارة', 'هوية صاحب السيارة']) {
        expect(screen(tester), contains(name));
      }
    });

    testWidgets('AC-10 not finished today: tomorrow it goes on where it was', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      await press(tester, 'غيّرت سيارتي');
      await settle(tester, 600);
      await nameCar(tester);
      await photographAll(tester, [_papersOfTaxi.first]);
      app.world.cut();
      await close(tester);
      app.world.restore();
      await openWorking(tester, again: app);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      await press(tester, 'أكمل أوراق السيارة الجديدة');
      await seen(tester, 'صوّرت 1 من 3');
      expect(shows('التالية: تأمين السيارة'), findsOneWidget);
    });

    testWidgets('AC-10 not accepted: the reason, and another try', (tester) async {
      final world = withPapers()
        ..carChange = {
          'state': 'rejected',
          'reason': 'السيارة أقدم مما نقبله.',
          'papers': <Json>[],
          'car': {'type': 'taxi', 'model': 'كيا', 'colour': 'أصفر', 'plate': 'حلب 1', 'isOwn': true},
        };
      await openWorking(tester, world: world);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      expect(screen(tester), contains('السيارة أقدم مما نقبله.'));
      expect(shows('غيّرت سيارتي'), findsOneWidget);
    });

    testWidgets('AC-10 somebody else is at work with it: he is told why his work ended', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'ابدأ العمل');
      await app.phone.standAt(market);
      app.world
        ..carChange = {
          ...{'state': 'sent', 'reason': null, 'papers': <Json>[]},
          'car': {
            'type': 'taxi',
            'model': 'كيا سيراتو',
            'colour': 'أصفر',
            'plate': 'حلب 224871',
            'isOwn': true,
          },
        }
        ..acceptCar(because: 'car_busy');
      await seen(tester, 'سيارتك الجديدة في العمل مع كابتن آخر، فأوقفنا عملك الآن. ابدأ حين يخرج هو.');
      expect(shows('ابدأ العمل'), findsOneWidget);
      expect(app.phone.isWorking, isFalse);
      await until(tester, 'the car', () => screen(tester).contains('حلب 224871'));
    });

    testWidgets('AC-12 a car is not named without internet, and what was written stays', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      await press(tester, 'غيّرت سيارتي');
      await settle(tester, 600);
      app.world.cut();
      await press(tester, 'تكسي أصفر');
      await tester.enterText(find.byType(EditableText).first, 'كيا سيراتو 2016');
      await tester.enterText(find.byType(EditableText).at(1), 'حلب 224871');
      await press(tester, 'نعم، باسمي');
      if (shows('التالي').evaluate().isNotEmpty) await press(tester, 'التالي');
      await until(tester, 'it is offline', () => shows('ينتظر الإنترنت').evaluate().isNotEmpty);
      expect(app.world.carChange, isNull);
      app.world.restore();
      await until(tester, 'it is back', () => shows('التالي').evaluate().isNotEmpty);
      await press(tester, 'التالي');
      await seen(tester, 'للسيارة كيا سيراتو 2016، لوحة حلب 224871.');
    });
  });

  group('the portrait', () {
    testWidgets('AC-11 a new one goes from «بياناتي» and waits for the review', (tester) async {
      final app = await openWorking(tester);
      await press(tester, 'حسابي');
      await press(tester, 'أحمد العلي');
      expect(screen(tester), contains('يرى الزبون اسمك الأول وصورتك، فلا يتغيران إلا بعد مراجعتنا.'));
      await press(tester, 'أرسل صورة جديدة');
      await settle(tester, 700);
      await takeParts(tester, 1);
      await until(tester, 'it arrives', () => app.world.portrait?['state'] == 'sent');
      expect(app.world.pictures.single.$2, 'portrait');
      app.world.sendBack('portrait', 'الصورة غير واضحة');
      await until(tester, 'why', () => screen(tester).contains('الصورة غير واضحة'));
    });
  });

  group('everybody', () {
    Future<void> everyPage(WidgetTester tester, Working app, Future<void> Function(String page) look) async {
      final Working(:world) = app;
      await look('two warnings');
      await press(tester, 'حسابي');
      await look('account');
      await press(tester, 'أحمد العلي');
      await look('about me');
      await press(tester, 'أغلق');
      await press(tester, 'وثائقي');
      await settle(tester, 600);
      await look('my papers');
      await press(tester, 'الهوية');
      await look('one paper');
      await press(tester, 'أغلق');
      await app.back();
      await press(tester, 'سيارتي');
      await settle(tester, 600);
      await look('my car');
      await press(tester, 'غيّرت سيارتي');
      await settle(tester, 600);
      await look('the new car');
      await nameCar(tester, isPrivate: true, isOwn: false);
      await look('its papers');
      for (final paper in world.carChange!['papers'] as List<Json>) {
        paper['state'] = 'sent';
      }
      world.carChange!['state'] = 'sent';
      world.sendBackOfCar('insurance', 'التأمين باسم سيارة أخرى');
      await app.back();
      await seen(tester, 'التأمين باسم سيارة أخرى');
      await look('a car under review');
      await app.back();
      await press(tester, 'العمل');
      world.suspend('انتهى تأمين سيارتك.', paper: 'insurance');
      await press(tester, 'ابدأ العمل');
      await seen(tester, _stopped);
      await settle(tester, 900);
      await look('suspended for a paper');
      await press(tester, 'أعترض');
      await settle(tester, 600);
      await look('an empty appeal');
      await write(tester, _said);
      await look('an appeal');
      await press(tester, 'أرسل الاعتراض');
      await seen(tester, 'كتبت لنا');
      await settle(tester, 900);
      await look('it waits');
      world.beLate();
      await seen(tester, 'تأخرنا عليك');
      await look('it is late');
      world.keep('راجعنا الرحلتين، ولم يكن فيهما محطة.');
      await seen(tester, 'جوابنا على اعتراضك');
      await settle(tester, 600);
      await look('answered');
      world.lift();
      await seen(tester, 'شكرًا لصبرك');
      await settle(tester, 900);
      await look('back at work');
    }

    CaptainWorld full() => withPapers()
      ..home['supportPhone'] = '+963944000999'
      ..has('drivingLicence', 7)
      ..has('insurance', -1);

    for (final setting in Brightness.values) {
      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-13 by ${setting.name}, text × $textSize: nothing is cut or hidden', (tester) async {
          final app = await openWorking(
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

    testWidgets('AC-13 a screen reader finds a name on everything that can be pressed', (tester) async {
      final handle = tester.ensureSemantics();
      final app = await openWorking(tester, world: full(), still: true);
      await everyPage(tester, app, (page) async {
        await settle(tester, 300);
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline), reason: page);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline), reason: page);
      });
      handle.dispose();
    });
  });
}
