// What comes over the pages of the captain app: see meets.dart.
import 'package:flutter_test/flutter_test.dart';

import 'calls_world.dart' show aChat, comingCall;
import 'captain_test.dart' show arrived, atTheEnd, atWork, onTheWay, riding;
import 'captain_world.dart' show CaptainApp;
import 'customer_world.dart' show id, loadFont;
import 'meets.dart';

/// Where a captain can be who waits for an order.
const _free = <String, Place<CaptainApp>>{
  'at work': Place(atWork),
  'my rides': Place(atWork, presses: ['رحلاتي']),
  'my car': Place(atWork, presses: ['حسابي', 'سيارتي']),
  'about me': Place(atWork, presses: ['حسابي', 'أحمد العلي']),
  'the page of help': Place(atWork, asksForHelp: true),
  'the end of a ride': Place(atTheEnd, presses: ['استلمت 160 ل.س']),
};

/// One who drives to the customer or waits for him, who can still cancel.
const _before = <String, Place<CaptainApp>>{
  'the way': Place(onTheWay),
  'the reasons': Place(onTheWay, presses: ['لا أستطيع الوصول']),
  'the code': Place(arrived),
};

/// And one with the customer in his car.
const _riding = <String, Place<CaptainApp>>{
  'the ride': Place(riding),
  'the page of help on a ride': Place(riding, asksForHelp: true),
  'the cash': Place(atTheEnd),
};

void main() {
  setUpAll(loadFont);

  meets('an order', _free, (app) => app.world.order(seconds: 60), says: 'أقبل الرحلة');
  meets('the question whether he is here', _free, (app) => app.world.askIfHere(), says: 'هل ما زلت هنا؟');
  meets('the customer cancels', _before, (app) => app.world.cancel(), says: 'ألغى خالد الرحلة');
  meets(
    'a message of the customer',
    {..._before, ..._riding},
    (app) {
      final chat = {'id': id(9001), 'isOpen': true, 'last': 1, 'unread': 1, 'text': 'أنا عند الباب الثاني'};
      app.world
        ..ride = {...app.world.ride!, 'chat': chat}
        ..tell();
    },
    says: 'أنا عند الباب الثاني',
    // It waits behind whatever the captain opened, and with the cash in hand the customer stands beside him.
    quiet: {'the reasons', 'the page of help on a ride', 'the cash'},
    after: const Duration(seconds: 4),
  );
  meets(
    'a call of the customer',
    {..._before, ..._riding},
    (app) {
      app.world
        ..ride = {...app.world.ride!, 'chat': aChat, 'canCall': true, 'call': comingCall()}
        ..tell();
    },
    says: 'مكالمة واردة من الزبون',
    // It rings behind it: whoever calls may be the danger.
    quiet: {'the page of help on a ride'},
    after: const Duration(seconds: 4),
  );
  meets(
    'no internet',
    {..._free, ..._before, ..._riding},
    (app) => app.world.cut(),
    says: 'بلا إنترنت',
    // What these show is on the phone, and nothing in them waits for the connection.
    quiet: {'my rides', 'my car', 'about me'},
    after: const Duration(seconds: 20),
  );
}
