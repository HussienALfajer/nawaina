// Movements of the captain app with the numbers as they are on the road: the invented Nawaina answers at once and nobody
// waits in it, so a number that falls or jumps is not seen in the other films.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'captain_test.dart' show arrived, atWork;
import 'captain_world.dart' show CaptainWorld;
import 'customer_world.dart';
import 'pictures.dart';

/// Works out the way to the customer some seconds after the acceptance, as the server does. It is no straight line:
/// around one corner it has the 850 metres that the order says, and 730 as the crow flies.
class _SlowWay extends CaptainWorld {
  static final _corner = {'longitude': 37.044623, 'latitude': market['latitude']};
  Json? _way;

  @override
  set ride(Json? value) {
    if (value != null && value['state'] == 'accepted' && _way == null) {
      final straight = (value['toPickup'] as Json)['line'] as List<Json>;
      _way = {
        'minutes': 3,
        'line': [straight.first, _corner, straight.last],
      };
      super.ride = {
        ...value,
        'toPickup': {..._way!, 'line': <Json>[]},
      };
    } else {
      super.ride = value;
    }
  }

  void findWay() => change({'toPickup': _way});
}

void main() {
  setUpAll(loadFont);

  testWidgets('film: the way comes later', (tester) async {
    final world = _SlowWay();
    await atWork(tester, world: world);
    world.order();
    await wait(tester, 1500);
    await film(
      tester,
      'captain: he accepts, and the way comes later',
      (frame) async {
        await finger(tester, frame, shows('أقبل الرحلة'));
        for (var i = 0; i < 150; i++) {
          await frame();
        }
        world.findWay();
      },
      lasts: const Duration(milliseconds: 1000),
      every: 3,
    );
  });

  testWidgets('film: the code after a while', (tester) async {
    final app = await arrived(tester);
    await wait(tester, 72000);
    await film(
      tester,
      'captain: the right code after a while',
      (frame) async {
        for (final digit in app.world.code.split('')) {
          await finger(tester, frame, find.byKey(ValueKey('key-$digit')).last);
        }
      },
      lasts: const Duration(milliseconds: 1500),
      every: 4,
    );
  });
}
