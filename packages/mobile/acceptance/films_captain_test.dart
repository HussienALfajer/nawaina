// The movements of the captain app, one frame after the other (`pnpm pictures films`). Every run of the tests looks at
// each frame for an exception, which a test that waits until the page has come does not see. What a movement is for is
// in docs/product/brand.md, and how it is judged in the skill `motion`.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_test.dart' show arrived, atTheEnd, atWork, onTheWay, riding;
import 'captain_world.dart' show CaptainApp;
import 'customer_world.dart';
import 'films_customer_test.dart' show helpButton, sees;
import 'pictures.dart';
import 'safety_world.dart' show pressHelp;

typedef Frame = Future<void> Function();

void main() {
  setUpAll(loadFont);

  testWidgets('film: an order', (tester) async {
    final app = await atWork(tester);
    app.world.order();
    await film(
      tester,
      'captain: an order arrives',
      (_) async {},
      begins: () => sees('أقبل الرحلة'),
      lasts: const Duration(milliseconds: 1200),
      every: 2,
    );
    await film(
      tester,
      'captain: he accepts',
      (frame) => finger(tester, frame, shows('أقبل الرحلة')),
      lasts: const Duration(milliseconds: 1200),
      every: 2,
    );
    expect(screen(tester), contains('لا أستطيع الوصول'));
  });

  testWidgets('film: an order that somebody else took', (tester) async {
    final app = await atWork(tester);
    app.world.order();
    await wait(tester, 1500);
    app.world.loseOffer('taken');
    bool isTold() => screen(tester).contains('أخذ الطلب كابتن آخر');
    await film(tester, 'captain: an order goes', (_) async {}, begins: isTold);
  });

  testWidgets('film: a sheet', (tester) async {
    await onTheWay(tester);
    await film(tester, 'captain: a sheet opens', (frame) => finger(tester, frame, shows('لا أستطيع الوصول')));
    await film(tester, 'captain: a sheet closes', (frame) => finger(tester, frame, shows('أكمل الطريق')));
  });

  /// The four digits, as fast as a thumb.
  Future<void> types(WidgetTester tester, Frame frame, String code) async {
    for (final digit in code.split('')) {
      await finger(tester, frame, find.byKey(ValueKey('key-$digit')).last);
    }
  }

  testWidgets('film: the code', (tester) async {
    final CaptainApp(:world) = await arrived(tester);
    await reveal(tester, find.byKey(const ValueKey('key-0')).last);
    await film(tester, 'captain: a wrong code', (frame) => types(tester, frame, '1111'), every: 2);
    await film(
      tester,
      'captain: the right code',
      (frame) => types(tester, frame, world.code),
      lasts: const Duration(milliseconds: 1800),
      every: 3,
    );
    expect(screen(tester), contains('توقفنا قبل الوجهة'));
  });

  testWidgets('film: the end', (tester) async {
    final app = await riding(tester);
    await app.phone.standAt(hospital);
    await film(tester, 'captain: the cash', (frame) => finger(tester, frame, shows('وصلنا')));
  });

  testWidgets('film: after the cash', (tester) async {
    await atTheEnd(tester);
    final took = find.textContaining('استلمت 160', findRichText: true);
    await film(
      tester,
      'captain: he took it',
      (frame) => finger(tester, frame, took.last),
      lasts: const Duration(milliseconds: 2500),
      every: 3,
    );
  });

  testWidgets('film: help at work', (tester) async {
    await atWork(tester);
    await film(tester, 'captain: help opens', (frame) => finger(tester, frame, helpButton));
    await tester.tap(find.bySemanticsLabel('أغلق').last);
    await wait(tester, 1100);
    await pressHelp(tester);
    await film(
      tester,
      'captain: he calls for help',
      (frame) => finger(tester, frame, shows('اتصل بالشرطة')),
      lasts: const Duration(milliseconds: 1200),
      every: 1,
    );
  });
}
