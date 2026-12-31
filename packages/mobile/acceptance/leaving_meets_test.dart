// S-027: what comes over the question whether an account is deleted, and over the page of a suspended customer: see
// meets.dart.
import 'package:flutter_test/flutter_test.dart';

import 'commission_test.dart' show openBooks;
import 'commission_world.dart' show Commissioned, Working;
import 'customer_test.dart' show beenBefore;
import 'customer_world.dart' hide Json, id;
import 'leaving_world.dart';
import 'meets.dart';

typedef _Phone = ({CaptainLeaving world, Working app});

Future<_Phone> _atWork(WidgetTester tester) async {
  final world = CaptainLeaving();
  final app = await openBooks(tester, world: world);
  await app.goToWork();
  return (world: world, app: app);
}

Future<_Phone> _blocked(WidgetTester tester) async {
  final phone = await _atWork(tester);
  phone.world.blockedBy('recent_ride', {'from': phone.world.at(const Duration(days: 6))});
  return phone;
}

const _leaves = <String, Place<_Phone>>{
  'the question of a captain': Place(_atWork, presses: ['حسابي', 'احذف حسابي']),
  'a captain has to wait': Place(_blocked, presses: ['حسابي', 'احذف حسابي']),
};

Future<CustomerLeaving> _open(WidgetTester tester, CustomerLeaving world) async {
  await open(tester, world: world);
  return world;
}

Future<CustomerLeaving> _customer(WidgetTester tester) => _open(tester, CustomerLeaving());
Future<CustomerLeaving> _again(WidgetTester tester) =>
    _open(tester, CustomerLeaving()..agreed = '2026-12-26');
Future<CustomerLeaving> _suspended(WidgetTester tester) =>
    _open(tester, CustomerLeaving()..stopped = 'طلبت خمس رحلات ولم تأتِ إلى أي منها.');

void main() {
  setUpAll(loadFont);

  meets('an order', _leaves, (phone) => phone.world.order(seconds: 60), says: 'أقبل الرحلة');
  meets(
    'no internet at work',
    _leaves,
    (phone) => phone.world.cut(),
    says: 'بلا إنترنت',
    // As for the customer: it is said when somebody sends.
    quiet: _leaves.keys.toSet(),
    after: const Duration(seconds: 20),
  );
  meets(
    'no internet',
    const <String, Place<CustomerLeaving>>{
      'a suspended account': Place(_suspended),
      'the question': Place(_customer, presses: ['حسابي', 'احذف حسابي']),
      'agreeing again': Place(_again),
    },
    (world) => world.isCut = true,
    says: 'بلا إنترنت',
    // It is said when somebody sends. The page of a suspended account shows what is on the phone.
    quiet: {'a suspended account', 'the question', 'agreeing again'},
    after: const Duration(seconds: 20),
  );

  testWidgets('an order that is refused leads to the page that says why', (tester) async {
    final world = CustomerLeaving()..rides = beenBefore().rides;
    await open(tester, world: world);
    await press(tester, 'مستشفى الحكمة التخصصي');
    world.stopped = 'طلبت خمس رحلات ولم تأتِ إلى أي منها.';
    await pull(tester);
    await wait(tester, 2500);
    expect(screen(tester), contains('أوقفنا حسابك'));
    expect(screen(tester), contains(world.stopped!));
    expect(world.ride, isNull);
  });
}
