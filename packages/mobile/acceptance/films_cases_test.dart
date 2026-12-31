// S-026: what moves while a complaint, a forgotten thing and a discount are read, one frame after the other. See
// films_customer_test.dart.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'cases_captain_test.dart' show aboutHim;
import 'cases_customer_test.dart' show opened, paid200, toRide, type;
import 'cases_world.dart';
import 'commission_test.dart' show openBooks;
import 'commission_world.dart' show Commissioned, cutOf;
import 'customer_world.dart' hide Json, id;
import 'films_customer_test.dart' show sees;
import 'pictures.dart';

/// The page asks every half a minute: this passes unfilmed, up to the first frame that shows it.
Future<void> until(WidgetTester tester, bool Function() isThere) async {
  for (var i = 0; i < 2000 && !isThere(); i++) {
    await tester.pump(const Duration(milliseconds: 16));
  }
  expect(isThere(), isTrue, reason: screen(tester));
}

void main() {
  setUpAll(loadFont);

  testWidgets('film: a complaint', (tester) async {
    final world = CustomerCases()..thisMorning();
    await opened(tester, world: world);
    await toRide(tester);
    await reveal(tester, shows('عندي مشكلة في هذه الرحلة'));
    await film(
      tester,
      'cases: what is it about',
      (frame) => finger(tester, frame, shows('عندي مشكلة في هذه الرحلة')),
    );
    await film(tester, 'cases: one kind', (frame) => finger(tester, frame, shows('دفعت أكثر من السعر')));
    await film(tester, 'cases: paid more', (frame) async {
      await tester.enterText(find.byType(EditableText).first, '200');
    });
    await type(tester, 'قال إن الطريق أطول', field: 1);
    tester.testTextInput.hide();
    await wait(tester, 600);
    world.takesLong['POST rides/ID/complaint'] = const Duration(milliseconds: 600);
    await film(
      tester,
      'cases: it is sent',
      (frame) => finger(tester, frame, shows('أرسل الشكوى')),
      lasts: const Duration(milliseconds: 1600),
      every: 2,
    );
    world.askAbout(world.complaints.first);
    await film(
      tester,
      'cases: the captain is asked',
      (_) =>
          until(tester, () => sees('أجاب، وقرأنا جوابه') || tester.any(find.textContaining('ننتظر جوابه'))),
    );
    world
      ..discount = 40_00
      ..decide(world.complaints.first, 'أكد الكابتن أنه أخذ 200.', refund: 40_00, confirmed: 200_00);
    await film(tester, 'cases: the decision', (_) => until(tester, () => sees('صار لك خصم 40 ل.س')));
  });

  testWidgets('film: a notice and a forgotten thing', (tester) async {
    final world = CustomerCases()..thisMorning();
    world.decide(paid200(world), 'دفعت 160، وهو السعر المتفق عليه.');
    await opened(tester, world: world);
    await film(
      tester,
      'cases: from the first page to the answer',
      (frame) => finger(tester, frame, shows('وصل جوابنا عن شكواك S-207.')),
    );
    // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
    await tester.binding.handlePopRoute();
    await film(tester, 'cases: read, so the notice goes', (_) async {});
    await toRide(tester);
    await reveal(tester, shows('نسيت شيئًا في السيارة'));
    await press(tester, 'نسيت شيئًا في السيارة');
    await type(tester, 'حقيبة سوداء');
    tester.testTextInput.hide();
    await wait(tester, 600);
    await film(tester, 'cases: asked for a thing', (frame) => finger(tester, frame, shows('اسأل الكابتن')));
  });

  testWidgets('film: a captain who is asked', (tester) async {
    final world = CaptainCases();
    final app = await openBooks(tester, world: world);
    await app.goToWork();
    final one = aboutHim(world);
    world.askAbout(one);
    await film(tester, 'cases: a question comes', (_) async {}, begins: () => sees('نسألك عن رحلة N-1041'));
    await film(
      tester,
      'cases: the question opens',
      (frame) => finger(tester, frame, shows('نسألك عن رحلة N-1041')),
    );
    await reveal(tester, shows('نعم، طلبت زيادة'));
    await film(
      tester,
      'cases: an answer is chosen',
      (frame) => finger(tester, frame, shows('نعم، طلبت زيادة')),
    );
    await film(tester, 'cases: the answer goes', (frame) => finger(tester, frame, shows('أرسل جوابي')));
    await press(tester, 'تمام');
    world.refund(one, 'أكد فريقنا أنك أخذت 200 بدل 160.', 40_00);
    // A deduction is said, and nothing plays beside it.
    await film(
      tester,
      'cases: a deduction',
      (_) async {},
      begins: () => sees('خصمنا 40 ل.س من رصيدك، وأعدناها إلى زبون.'),
    );
  });

  testWidgets('film: a warning and a thing in the car', (tester) async {
    final world = CaptainCases();
    final app = await openBooks(tester, world: world);
    await app.goToWork();
    world.warning = {
      ...{'id': id(77), 'words': 'لا تطلب مبلغًا فوق السعر المقفل.', 'by': 'ريم'},
      ...{'at': world.at(const Duration(hours: -1)), 'ride': 'N-1041'},
    };
    world.told();
    await film(tester, 'cases: a warning', (_) async {}, begins: () => sees('تنبيه من فريق نوينا'));
    await film(
      tester,
      'cases: the warning opens',
      (frame) => finger(tester, frame, shows('تنبيه من فريق نوينا')),
    );
    await film(tester, 'cases: it was read', (frame) => finger(tester, frame, shows('قرأته')));
    world.lose('حقيبة سوداء، في المقعد الخلفي', name: 'خالد');
    await film(
      tester,
      'cases: something was forgotten',
      (_) async {},
      begins: () => sees('نسي خالد شيئًا في سيارتك'),
    );
    await film(tester, 'cases: found', (frame) => finger(tester, frame, shows('وجدته')));
  });

  testWidgets('film: a discount in the hand of the captain', (tester) async {
    final world = CaptainCases()..gift = 50_00;
    final app = await openBooks(tester, world: world);
    await app.goToWork();
    world
      ..costs = cutOf(160_00)
      ..order(note: null);
    await film(tester, 'cases: an offer with a discount', (_) async {}, begins: () => sees('تستلم نقدًا'));
    await app.drive();
    await film(tester, 'cases: the cash is there', (frame) => finger(tester, frame, shows('استلمت 110 ل.س')));
  });
}
