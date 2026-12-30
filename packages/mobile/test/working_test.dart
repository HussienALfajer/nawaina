// What the reviews of S-018 found in the captain's app, so that it stays repaired.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../acceptance/customer_test.dart' show complete;
import '../acceptance/working_world.dart';

void main() {
  testWidgets('AC-1 of two papers that end at once the server hears both reminders', (tester) async {
    final world = withPapers()
      ..has('drivingLicence', 7)
      ..has('insurance', -1);
    final app = await openWorking(tester, world: world);
    await until(tester, 'both', () => app.world.to('POST captain/reminders').length >= 2);
    await settle(tester, 2000);
    final told = [for (final one in app.world.to('POST captain/reminders')) app.world.bodyOf(one)['kind']];
    expect(told, unorderedEquals(['drivingLicence', 'insurance']));
    // What is most urgent stands first.
    final words = screen(tester);
    expect(words.indexOf('تأمين السيارة: انتهت'), lessThan(words.indexOf('رخصة القيادة: تنتهي')));
  });

  testWidgets('AC-9 a suspended captain is not asked again for a paper that was accepted', (tester) async {
    final app = await openWorking(
      tester,
      world: withPapers()
        ..has('insurance', -3)
        ..suspend('وثيقة منتهية', paper: 'insurance'),
    );
    expect(screen(tester), contains('تأمين السيارة: انتهت'));
    expect(shows('صوّر الجديدة'), findsOneWidget);
    app.world.accept('insurance');
    await seen(tester, 'قبلنا الجديدة: تأمين السيارة. بقي أن يقرر الفريق عودتك إلى العمل.');
    await settle(tester, 900);
    expect(shows('صوّر الجديدة'), findsNothing);
    expect(shows('أعترض'), findsOneWidget);
  });

  testWidgets('AC-10 a newer paper of the old car never goes to one of another type with its plate', (
    tester,
  ) async {
    final app = await openWorking(tester, world: withPapers()..has('insurance', -1));
    app.world.cut();
    await press(tester, 'صوّر الجديدة');
    await settle(tester, 700);
    await takeParts(tester, 1);
    await seen(tester, 'محفوظة على هاتفك');
    app.world.car = {...app.world.car, 'vehicleType': 'private'};
    app.world.account += 1;
    app.world.restore();
    await until(tester, 'the picture went', () => !screen(tester).contains('محفوظة على هاتفك'));
    await settle(tester, 8000);
    expect(app.world.pictures, isEmpty);
    expect(await app.picturesOnThePhone(), 0);
  });

  testWidgets('AC-12 on a slow line another car is named at once, and the way back stays open', (
    tester,
  ) async {
    final app = await openWorking(tester, world: withPapers()..has('drivingLicence', 7));
    app.world.slow['PUT captain/documents/drivingLicence/pictures/1'] = const Duration(seconds: 40);
    app.world.slow['PUT captain/car-change'] = const Duration(seconds: 5);
    await press(tester, 'صوّر الجديدة');
    await settle(tester, 700);
    await takeParts(tester, 2);
    await settle(tester, 900);
    await press(tester, 'حسابي');
    await press(tester, 'سيارتي');
    await settle(tester, 600);
    await press(tester, 'غيّرت سيارتي');
    await settle(tester, 600);
    await press(tester, 'تكسي أصفر');
    await tester.enterText(find.byType(EditableText).first, 'كيا سيراتو 2016');
    await tester.enterText(find.byType(EditableText).at(1), 'حلب 224871');
    await settle(tester, 300);
    await press(tester, 'نعم، باسمي');
    await press(tester, 'التالي');
    await settle(tester, 300);
    // The licence is still on its way, and does not hold up the car.
    expect(app.world.to('PUT captain/car-change'), hasLength(1));
    await app.back();
    expect(screen(tester), isNot(contains('كيا سيراتو 2016')));
    await seen(tester, 'أكمل أوراق السيارة الجديدة');
    await settle(tester, 45_000);
  });

  // The states that the pages of AC-13 in the acceptance tests do not pass.
  for (final (setting, textSize) in [(Brightness.light, 1.0), (Brightness.dark, 2.0)]) {
    testWidgets('AC-13 by ${setting.name}, text × $textSize: sent back, rejected, busy and accepted', (
      tester,
    ) async {
      const why = 'الصورة مقصوصة من الأسفل ولا يظهر التاريخ كاملًا، فصوّرها في ضوء النهار.';
      Json sent() => {
        'state': 'sent',
        'arrived': <int>[1],
        'reason': null,
      };
      Json otherCar() => {
        ...{'state': 'sent', 'reason': null, 'papers': <Json>[]},
        'car': {
          ...{'type': 'taxi', 'model': 'كيا سيراتو 2016', 'colour': 'أصفر', 'plate': 'حلب 224871'},
          'isOwn': true,
        },
      };
      // The app listens as long as the office has something of theirs.
      final world = withPapers()
        ..has('insurance', -3)
        ..portrait = sent()
        ..carChange = otherCar();
      world.papers.firstWhere((one) => one['kind'] == 'insurance')['newer'] = sent();
      final app = await openWorking(tester, world: world, setting: setting, textSize: textSize, still: true);
      Future<void> look(String page) async {
        await settle(tester, 900);
        expect(tester.takeException(), isNull, reason: page);
        await complete(tester, page);
      }

      world.sendBack('insurance', why);
      await seen(tester, 'الصورة مقصوصة');
      await look('a paper sent back');
      world.suspend('وثيقة منتهية: تأمين السيارة', paper: 'insurance');
      await seen(tester, 'السبب، ');
      await look('suspended, and the newer one sent back');
      world.accept('insurance');
      await seen(tester, 'قبلنا الجديدة');
      await look('suspended, and the newer one accepted');
      world.lift();
      await seen(tester, 'شكرًا لصبرك');
      await settle(tester, 900);
      await press(tester, 'حسابي');
      await press(tester, 'سيارتي');
      world.rejectCar('السيارة أقدم مما نقبله، ولون الأبواب لا يطابق أوراقها.');
      await seen(tester, 'السيارة أقدم مما نقبله');
      await look('another car rejected');
      await app.back();
      world.carChange = otherCar();
      world.sendBack('portrait', why);
      await seen(tester, 'الصورة مقصوصة');
      await look('a portrait sent back');
      await press(tester, 'أحمد العلي');
      await look('its sheet');
      await press(tester, 'أغلق');
      await press(tester, 'العمل');
      world.acceptCar(because: 'car_busy');
      await seen(tester, 'سيارتك الجديدة في العمل مع كابتن آخر');
      await look('the new car is busy');
    });
  }
}
