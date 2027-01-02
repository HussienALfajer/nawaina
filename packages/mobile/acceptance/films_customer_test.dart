// The movements of the customer app, one frame after the other (`pnpm pictures films`). Every run of the tests looks at
// each frame for an exception, which a test that waits until the page has come does not see. What a movement is for is
// in docs/product/brand.md, and how it is judged in the skill `motion`.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'customer_test.dart' show beenBefore, ordered;
import 'aleppo_world.dart' as aleppo;
import 'customer_world.dart';
import 'pictures.dart';

bool sees(String text) => shows(text).evaluate().isNotEmpty;
Finder get back => find.bySemanticsLabel('رجوع').first;
Finder get helpButton =>
    find.byWidgetPredicate((widget) => widget is Semantics && widget.properties.label == 'طوارئ').last;

void main() {
  setUpAll(loadFont);

  testWidgets('film: entering', (tester) async {
    final world = beenBefore();
    final client = MockClient((request) async {
      http.Response answer(Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), 201);
      if (request.url.path.endsWith('sign-in/codes')) {
        final until = DateTime.now().toUtc().add(const Duration(minutes: 5)).toIso8601String();
        return answer({'number': world.me['number'], 'expiresAt': until});
      }
      if (request.url.path.endsWith('sign-in/sessions')) {
        return answer({'token': 'a-token', 'person': world.me});
      }
      final again = http.Request(request.method, request.url)
        ..headers.addAll(request.headers)
        ..bodyBytes = request.bodyBytes;
      return http.Response.fromStream(await world.client.send(again));
    });
    // The first opening only puts up the phone, the map and the place of the customer.
    await open(tester, world: world);
    await close(tester);
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({'installed': true});
    await tester.pumpWidget(await nawaina(MobileApp.customer, client));
    await wait(tester, 1500);
    await tester.enterText(find.byType(EditableText).first, '0944000123');
    await wait(tester, 600);
    await reveal(tester, shows('أرسل الرمز'));
    await film(
      tester,
      'customer: asking for the code',
      (frame) => finger(tester, frame, shows('أرسل الرمز')),
    );
    await film(
      tester,
      'customer: entering',
      (frame) async {
        for (final digit in '123456'.split('')) {
          await finger(tester, frame, find.byKey(ValueKey('key-$digit')));
        }
      },
      lasts: const Duration(milliseconds: 3200),
      every: 3,
    );
    expect(screen(tester), contains('إلى أين يا خالد؟'));
  });

  testWidgets('film: the pages of the home', (tester) async {
    await open(tester, world: beenBefore());
    await film(
      tester,
      'customer: the search opens',
      (frame) => finger(tester, frame, shows('ابحث عن مكان أو معلم')),
    );
    await film(tester, 'customer: the search closes', (frame) => finger(tester, frame, back));
    await film(tester, 'customer: a tab', (frame) => finger(tester, frame, shows('حسابي')));
    await film(tester, 'customer: night falls', (frame) => finger(tester, frame, shows('الوضع الليلي')));
    await film(
      tester,
      'customer: back to the first tab',
      (frame) => finger(tester, frame, shows('الرئيسية')),
    );
    await film(
      tester,
      'customer: the price',
      (frame) => finger(tester, frame, shows('مستشفى الحكمة التخصصي')),
      lasts: const Duration(milliseconds: 1500),
      every: 2,
    );
  });

  testWidgets('film: to Aleppo and back', (tester) async {
    final world = aleppo.roadWorld(hasBeen: true);
    await open(tester, world: world);
    await film(
      tester,
      'customer: which door',
      (frame) => finger(tester, frame, shows('مستشفى الحكمة التخصصي')),
    );
    await film(tester, 'customer: a door is chosen', (frame) => finger(tester, frame, shows('باب الإسعاف')));
    await film(tester, 'customer: back from the door', (frame) => finger(tester, frame, back));
    await aleppo.search(tester);
    await aleppo.reach(tester, 'كراجات حلب');
    await film(
      tester,
      'customer: the price to Aleppo',
      (frame) => finger(tester, frame, shows('كراجات حلب')),
    );
  });

  testWidgets('film: a car near somebody in Aleppo', (tester) async {
    final world = aleppo.roadWorld()..slow['POST quotes/ID/captain-near'] = const Duration(milliseconds: 900);
    await open(
      tester,
      world: world,
      phoneSays: () => at(aleppo.atTheGarage.longitude, aleppo.atTheGarage.latitude),
    );
    await aleppo.search(tester);
    await aleppo.reach(tester, 'سوق الخضار');
    await film(
      tester,
      'customer: asks for a captain near, and there is none',
      (frame) => finger(tester, frame, shows('سوق الخضار')),
      lasts: const Duration(milliseconds: 2600),
      every: 2,
    );
    world.isCaptainNear = true;
    await film(
      tester,
      'customer: asks again, and there is one',
      (frame) => finger(tester, frame, shows('اسأل مرة ثانية')),
      lasts: const Duration(milliseconds: 2600),
      every: 2,
    );
  });

  testWidgets('film: the ride', (tester) async {
    final world = beenBefore();
    await open(tester, world: world);
    await press(tester, 'مستشفى الحكمة التخصصي');
    await film(
      tester,
      'customer: the pull that orders',
      (frame) async {
        final touch = await tester.startGesture(Offset(310, tester.getCenter(shows('اسحب لتطلب')).dy));
        for (var i = 0; i < 18; i++) {
          await touch.moveBy(const Offset(-16, 0));
          await frame();
        }
        await touch.up();
      },
      lasts: const Duration(milliseconds: 1500),
      every: 2,
    );
    world.accept();
    await film(
      tester,
      'customer: a captain is found',
      (_) async {},
      begins: () => sees('يصل خلال 4 دقائق'),
      lasts: const Duration(milliseconds: 1300),
      every: 2,
    );
    world.arrive();
    await film(tester, 'customer: the captain is there', (_) async {}, begins: () => sees('وصل الكابتن'));
    world.start();
    await film(
      tester,
      'customer: the ride starts',
      (_) async {},
      begins: () => sees('تصل خلال 3 دقائق'),
      lasts: const Duration(milliseconds: 1300),
      every: 2,
    );
    world.finish();
    await film(
      tester,
      'customer: the end',
      (_) async {},
      begins: () => sees('نوينا…') || sees('نوينا… ووصلنا'),
      lasts: const Duration(milliseconds: 3000),
      every: 3,
    );
  });

  testWidgets('film: help on a ride', (tester) async {
    final app = await ordered(tester);
    app.world.accept();
    await wait(tester, 3500);
    await film(tester, 'customer: help opens', (frame) => finger(tester, frame, helpButton));
    await film(
      tester,
      'customer: help closes',
      (frame) => finger(tester, frame, find.bySemanticsLabel('أغلق').last),
    );
  });
}
