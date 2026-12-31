// S-026: what comes over the pages about complaints, and where the news about one is seen: see meets.dart.
import 'package:flutter_test/flutter_test.dart';

import 'cases_captain_test.dart' show aboutHim, withRide;
import 'cases_captain_test.dart' as captain show toRide;
import 'cases_customer_test.dart' as customer show toRide;
import 'cases_customer_test.dart' show opened, paid200, type;
import 'cases_world.dart';
import 'commission_test.dart' show openBooks;
import 'commission_world.dart';
import 'meets.dart';

typedef Phone = ({CaptainCases world, Working app});

Future<Phone> _work(WidgetTester tester, [void Function(CaptainCases world)? first]) async {
  final world = withRide(
    more: {'reportUntil': DateTime.now().add(const Duration(days: 2)).toUtc().toIso8601String()},
  );
  first?.call(world);
  final app = await openBooks(tester, world: world);
  await app.goToWork();
  return (world: world, app: app);
}

Future<Phone> _atWork(WidgetTester tester) => _work(tester);
Future<Phone> _isAsked(WidgetTester tester) => _work(tester, (world) => world.askAbout(aboutHim(world)));
Future<Phone> _isWarned(WidgetTester tester) => _work(
  tester,
  (world) => world.warning = {
    ...{'id': id(77), 'words': 'لا تطلب مبلغًا فوق السعر المقفل.', 'by': 'ريم'},
    ...{'at': world.at(const Duration(hours: -1)), 'ride': 'N-1041'},
  },
);
Future<Phone> _lostSomething(WidgetTester tester) =>
    _work(tester, (world) => world.lose('مظلة', name: 'خالد'));
Future<Phone> _writes(WidgetTester tester) async {
  final phone = await _work(tester);
  await captain.toRide(tester);
  await press(tester, 'عندي مشكلة في هذه الرحلة');
  await press(tester, 'تعامل الزبون');
  await type(tester, 'صرخ في وجهي');
  return phone;
}

/// Where a captain at work can be because of a complaint, a warning or a forgotten thing.
const _cases = <String, Place<Phone>>{
  'the question of the team': Place(_isAsked, presses: ['نسألك عن رحلة N-1041']),
  'a warning that is open': Place(_isWarned, presses: ['تنبيه من فريق نوينا']),
  'the question about a forgotten thing': Place(_lostSomething),
  'a problem half written': Place(_writes),
};

Future<CustomerCases> _complained(WidgetTester tester) {
  final world = CustomerCases()..thisMorning();
  paid200(world);
  return opened(tester, world: world);
}

Future<CustomerCases> _onComplaint(WidgetTester tester) async {
  final world = await _complained(tester);
  await settle(tester, 600);
  await customer.toRide(tester);
  await tester.ensureVisible(shows('شكواك S-207'));
  await press(tester, 'شكواك S-207');
  return world;
}

void main() {
  setUpAll(loadFont);

  meets('an order over a complaint', _cases, (phone) => phone.world.order(seconds: 60), says: 'أقبل الرحلة');
  meets(
    'the team asks',
    {
      'at work': const Place(_atWork),
      'my rides': const Place(_atWork, presses: ['رحلاتي']),
      'my account': const Place(_atWork, presses: ['حسابي']),
      'a warning that is open': _cases['a warning that is open']!,
    },
    (phone) => phone.world
      ..askAbout(aboutHim(phone.world))
      ..tell(),
    says: 'نسألك عن رحلة',
    // There are 24 hours for the answer, and «العمل» has it first.
    quiet: {'my rides', 'my account', 'a warning that is open'},
  );
  meets(
    'the answer of the team',
    const <String, Place<CustomerCases>>{
      'the home page': Place(_complained),
      'the complaint': Place(_onComplaint),
      'my rides': Place(_complained, presses: ['رحلاتي']),
      'my account': Place(_complained, presses: ['حسابي']),
    },
    (world) =>
        world.decide(world.complaints.first, 'السعر المقفل لا يزيد.', refund: 40_00, confirmed: 200_00),
    says: 'صار لك خصم',
    // The home page, where every order begins, has it first.
    quiet: {'my rides', 'my account'},
    after: const Duration(seconds: 62),
  );
}
