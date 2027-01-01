// Movements of S-028: what cancelling costs on its way to the paper of the end and to the objection, the meter while a
// captain waits, and a captain who leaves without his customer.
import 'package:flutter_test/flutter_test.dart';

import 'commission_world.dart';
import 'penalties_captain_test.dart' as captain;
import 'penalties_customer_test.dart';
import 'penalties_world.dart';
import 'pictures.dart';

void main() {
  setUpAll(loadFont);

  testWidgets('film: he cancels late and objects', (tester) async {
    final world = await opened(tester);
    await orders(tester, world);
    await passes(tester, world, const Duration(minutes: 3));
    for (final (name, button) in [
      ('customer: the sheet says what it costs', 'ألغِ الرحلة'),
      ('customer: the paper of a late cancellation', 'نعم، ألغِ الرحلة'),
      ('customer: from the paper to the objection', 'هذا غير صحيح، أعترض'),
    ]) {
      await film(
        tester,
        name,
        (frame) => finger(tester, frame, shows(button)),
        lasts: const Duration(milliseconds: 1400),
        every: 4,
      );
      await wait(tester, 1500);
    }
    await press(tester, 'تأخر عن موعده');
    await film(
      tester,
      'customer: the objection is on its way to us',
      (frame) => finger(tester, frame, shows('أرسل الاعتراض')),
      lasts: const Duration(milliseconds: 1400),
      every: 4,
    );
  });

  testWidgets('film: the meter of the wait', (tester) async {
    final world = await opened(tester);
    await orders(tester, world);
    world.arrive();
    await passes(tester, world, const Duration(minutes: 1));
    for (final (name, later) in [
      ('customer: the free minutes end', const Duration(minutes: 4)),
      ('customer: the wait costs something', const Duration(minutes: 2)),
      ('customer: and then more', const Duration(minutes: 2)),
    ]) {
      world.passes(later);
      await film(tester, name, (_) async {}, lasts: const Duration(milliseconds: 4200), every: 12);
    }
  });

  testWidgets('film: he leaves without his customer', (tester) async {
    final app = await captain.opened(tester);
    final its = app.world as CaptainPenalties;
    Future<void> passes(Duration time) async {
      its
        ..ahead += time
        ..tell();
      await settle(tester, 1200);
    }

    await app.goToWork();
    await app.getOrder(160_00, cutOf(160_00));
    await press(tester, 'أقبل الرحلة');
    await settle(tester, 1200);
    await app.phone.standAt(meeting);
    await press(tester, 'وصلت');
    await settle(tester, 1000);
    await passes(const Duration(minutes: 7));
    for (final name in ['captain: the sheet before he leaves', 'captain: the paper of his wait']) {
      await film(
        tester,
        name,
        (frame) => finger(tester, frame, shows('لم يأتِ، أذهب').hitTestable()),
        lasts: const Duration(milliseconds: 1400),
        every: 4,
      );
      await settle(tester, 1500);
    }
  });
}
