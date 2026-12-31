// The movements of a call, one frame after the other (`pnpm pictures films`). See films_customer_test.dart.
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';

import 'calls_world.dart';
import 'customer_world.dart';
import 'films_customer_test.dart' show sees;
import 'pictures.dart';
import 'writing_test.dart' show soon;

void main() {
  setUpAll(loadFont);

  testWidgets('film: a call of the customer', (tester) async {
    final phone = inventedPhone();
    final (world, _) = await khaledWaits(tester);
    await film(
      tester,
      'customer: he calls',
      (frame) => finger(tester, frame, shows('اتصل')),
      lasts: const Duration(milliseconds: 2400),
      every: 4,
    );
    world
      ..otherRings()
      ..otherAnswers();
    await film(tester, 'customer: the other one answers', (_) async {}, begins: () => sees('0:00'));
    phone.line.listener.onSound(CallSound.clear);
    await wait(tester, 500);
    await film(
      tester,
      'customer: the network goes',
      (_) async => phone.line.listener.onSound(CallSound.gone),
    );
    await film(tester, 'customer: he hangs up', (frame) => finger(tester, frame, shows('إنهاء')));
    expect(sees('راسله'), isTrue, reason: screen(tester));
  });

  testWidgets('film: somebody calls', (tester) async {
    inventedPhone();
    final (world, _) = await khaledWaits(tester);
    world.isCalled();
    await film(
      tester,
      'customer: the captain calls',
      (_) async {},
      begins: () => sees('مكالمة واردة من الكابتن'),
      lasts: const Duration(milliseconds: 2400),
      every: 4,
    );
    world.ends('no_answer');
    await soon(tester);
    expect(sees('أعد الاتصال'), isTrue, reason: screen(tester));
  });
}
