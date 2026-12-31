// What comes over the pages of the customer app: see meets.dart.
import 'package:flutter_test/flutter_test.dart';

import 'calls_world.dart' show aChat, comingCall;
import 'customer_test.dart' show beenBefore, ordered;
import 'customer_world.dart';
import 'meets.dart';

Future<Customer> _home(WidgetTester tester) => open(tester, world: beenBefore());

Future<Customer> _onItsWay(WidgetTester tester, [void Function(World world)? then]) async {
  final app = await ordered(tester);
  app.world.accept();
  then?.call(app.world);
  await wait(tester, 3500);
  return app;
}

Future<Customer> _isThere(WidgetTester tester) => _onItsWay(tester, (world) => world.arrive());
Future<Customer> _riding(WidgetTester tester) => _onItsWay(
  tester,
  (world) => world
    ..arrive()
    ..start(),
);

/// Before an order.
const _free = <String, Place<Customer>>{
  'the home page': Place(_home),
  'the search': Place(_home, presses: ['ابحث عن مكان أو معلم']),
  'the map with the pin': Place(_home, presses: ['على الخريطة']),
  'the price': Place(_home, presses: ['مستشفى الحكمة التخصصي']),
  'my rides': Place(_home, presses: ['رحلاتي']),
  'my account': Place(_home, presses: ['حسابي']),
};

/// While the captain comes.
const _coming = <String, Place<Customer>>{
  'the captain on his way': Place(_onItsWay),
  'the question about cancelling': Place(_onItsWay, presses: ['ألغِ الرحلة']),
  'the page of help on a ride': Place(_onItsWay, asksForHelp: true),
};

void main() {
  setUpAll(loadFont);

  meets(
    'no internet',
    {
      ..._free,
      ..._coming,
      'the search for a captain': const Place(ordered),
      'the captain who is there': const Place(_isThere),
      'the ride': const Place(_riding),
    },
    (app) => app.world.isCut = true,
    says: 'بلا إنترنت',
    // Places and prices of before are on the phone. That an order needs the connection is said when it is sent.
    quiet: _free.keys.toSet(),
    after: const Duration(seconds: 20),
  );
  meets(
    'the captain is there',
    _coming,
    (app) => app.world.arrive(),
    says: 'وصل الكابتن',
    // The question says it itself («أحمد ينتظرك عند مكان الالتقاء»), and nothing takes the page of help away.
    quiet: {'the question about cancelling', 'the page of help on a ride'},
    after: const Duration(seconds: 4),
  );
  meets(
    'a message of the captain',
    {..._coming, 'the captain who is there': const Place(_isThere), 'the ride': const Place(_riding)},
    (app) {
      final chat = {'id': id(9001), 'isOpen': true, 'last': 1, 'unread': 1, 'text': 'أنا عند باب المسجد'};
      app.world.ride = {...app.world.ride!, 'chat': chat};
    },
    says: 'أنا عند باب المسجد',
    // It waits behind whatever the customer opened.
    quiet: {'the question about cancelling', 'the page of help on a ride'},
    after: const Duration(seconds: 4),
  );
  meets(
    'a call of the captain',
    {..._coming, 'the captain who is there': const Place(_isThere), 'the ride': const Place(_riding)},
    (app) => app.world.ride = {...app.world.ride!, 'chat': aChat, 'canCall': true, 'call': comingCall()},
    says: 'مكالمة واردة من الكابتن',
    // It rings behind it: whoever calls may be the danger.
    quiet: {'the page of help on a ride'},
    after: const Duration(seconds: 4),
  );
}
