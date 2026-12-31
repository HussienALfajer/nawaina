// S-027: what moves while an account is suspended or deleted, one frame after the other. See
// films_customer_test.dart.
import 'package:flutter_test/flutter_test.dart';

import 'commission_test.dart' show openBooks;
import 'customer_world.dart';
import 'films_cases_test.dart' show until;
import 'films_customer_test.dart' show sees;
import 'leaving_world.dart';
import 'pictures.dart';

const _delete = 'احذف حسابي';

void main() {
  setUpAll(loadFont);

  testWidgets('film: a customer leaves', (tester) async {
    final world = CustomerLeaving();
    await open(tester, world: world);
    await press(tester, 'حسابي');
    await reveal(tester, shows(_delete));
    world.takesLong[getDeletion] = const Duration(milliseconds: 500);
    await film(
      tester,
      'leaving: the question comes',
      (frame) => finger(tester, frame, shows(_delete)),
      lasts: const Duration(milliseconds: 1400),
      every: 2,
    );
    world.losesAnswerOf = deleteMe;
    await film(
      tester,
      'leaving: nobody answered',
      (frame) => finger(tester, frame, shows(_delete).last),
      lasts: const Duration(milliseconds: 900),
    );
    await film(
      tester,
      'leaving: the account is gone',
      (frame) => finger(tester, frame, shows(_delete).last),
      lasts: const Duration(milliseconds: 1500),
      every: 2,
    );
    await film(
      tester,
      'leaving: to the sign-in',
      (frame) => finger(tester, frame, shows('تمام')),
      lasts: const Duration(milliseconds: 1000),
    );
  });

  testWidgets('film: a suspended customer', (tester) async {
    final world = CustomerLeaving()..rides = [];
    await open(tester, world: world);
    world.stopped = 'طلبت خمس رحلات ولم تأتِ إلى أي منها.';
    await film(tester, 'suspended: opened with it', (_) async {
      await close(tester);
      await open(tester, world: world, again: true);
    });
    await film(tester, 'suspended: to my rides', (frame) => finger(tester, frame, shows('رحلاتي ووصولاتها')));
    await press(tester, 'الرئيسية');
    world.stopped = null;
    await film(tester, 'suspended: it is over', (_) => until(tester, () => sees('إلى أين يا خالد؟')));
  });

  testWidgets('film: agreeing again', (tester) async {
    final world = CustomerLeaving()..agreed = '2026-12-26';
    await open(tester, world: world);
    await until(tester, () => sees('أوافق'));
    await wait(tester, 800);
    await film(tester, 'leaving: agreed again', (frame) => finger(tester, frame, shows('أوافق')));
  });

  testWidgets('film: a captain leaves', (tester) async {
    final world = CaptainLeaving();
    await openBooks(tester, world: world);
    await press(tester, 'حسابي');
    await press(tester, _delete);
    await film(
      tester,
      'leaving: a captain is thanked',
      (frame) => finger(tester, frame, shows(_delete).last),
      lasts: const Duration(milliseconds: 1500),
      every: 2,
    );
  });
}
