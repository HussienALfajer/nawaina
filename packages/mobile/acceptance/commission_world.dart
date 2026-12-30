// S-021: the small Nawaina of S-020, where every ride also shows what is taken for it. The amounts are given by the
// test, as only the server works them out.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:clock/clock.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'customer_world.dart' show id, requestId;
import 'money_world.dart';

export 'money_world.dart';

/// What the offer, the receipt and the line of the account show about one ride.
Json cutOf(
  int price, {
  int? amount,
  bool isFree = false,
  String? limit,
  int? cap,
  int? left,
  int rate = 1000,
}) => {
  ...{'amount': isFree ? 0 : amount ?? price * rate ~/ 10000},
  ...{'wouldBe': amount ?? price * rate ~/ 10000},
  ...{'isFree': isFree, 'rate': rate, 'limit': limit, 'cap': cap, 'left': left},
};

/// 10%, and at most 100, 200 and 3,750 SYP.
const usualTerms = {
  ...{'rate': 1000, 'capRide': 100_00, 'capDay': 200_00, 'capMonth': 3750_00, 'margin': 200_00},
};

/// The first moment of the 1st of April 2027 in Syria.
const firstOfApril = '2027-03-31T21:00:00.000Z';

class CommissionWorld extends MoneyWorld {
  CommissionWorld({super.balance, String state = 'enough', int? covers = 17, String? freeUntil})
    : standing = {
        ...{'state': state, 'covers': covers, 'margin': 200_00, 'freeUntil': freeUntil},
      };

  CommissionWorld.free({String? until, int balance = 0})
    : this(balance: balance, state: 'free', covers: null, freeUntil: until);

  Json standing;
  Json terms = usualTerms;
  List<Json> announced = [];
  Json caps = {
    'day': {'taken': 52_00, 'cap': 200_00},
    'month': {'taken': 1180_00, 'cap': 3750_00},
  };
  Json? free;

  /// Of the offer, and of the ride that comes from it.
  Json? costs;

  /// By «period», or «period day» for an earlier or later one.
  final earnings = <String, Json>{};

  /// Until it is completed, the answer to it does not come.
  Completer<void>? holdsEarnings;

  final _cuts = <String, Json>{};

  @override
  Json get money => {...super.money, 'standing': standing};

  @override
  Json? get offer => switch (super.offer) {
    final one? => {...one, 'commission': costs},
    _ => null,
  };

  @override
  Json? get ride => switch (super.ride) {
    final one? => {
      ...one,
      'commission': const {'accepted', 'arrived', 'in_progress', 'completed'}.contains(one['state'])
          ? costs
          : null,
    },
    _ => null,
  };

  @override
  List<Json> get rides => [
    for (final one in super.rides)
      {
        ...one,
        if (_cuts[one['id']] case final its?) 'commission': {...its, 'day': dayOf(clock.now().add(ahead))},
      },
  ];

  /// The Syrian day of a moment.
  static String dayOf(DateTime moment) =>
      moment.toUtc().add(const Duration(hours: 3)).toIso8601String().substring(0, 10);

  /// A ride that ends takes its commission with it, in one step.
  @override
  void change(Json what) {
    final its = costs;
    if (what['state'] == 'completed' && its != null) {
      final taken = its['amount'] as int;
      _cuts[super.ride!['id'] as String] = its;
      balance -= taken;
      if (taken > 0) {
        addRide('مستشفى الحكمة التخصصي', super.ride!['price'] as int, its, of: super.ride!['id'] as String);
      }
    }
    super.change(what);
  }

  int _written = 850;

  void addRide(String to, int price, Json its, {Duration ago = Duration.zero, int? after, String? of}) =>
      lines = [
        {
          ...{'id': id(_written++), 'kind': 'commission', 'amount': -(its['amount'] as int)},
          ...{'balanceAfter': after ?? balance, 'shop': null},
          'at': clock.now().add(ahead).subtract(ago).toUtc().toIso8601String(),
          'ride': {'id': of ?? id(_written), 'to': to, 'price': price, ...its},
        },
        ...lines,
      ];

  /// As the server says it to every open phone.
  void stands(int balance, String state, int? covers) {
    this.balance = balance;
    standing = {...standing, 'state': state, 'covers': covers};
    tell();
  }

  late final _withCommission = _CommissionClient(this, super.client);

  @override
  MockClient get client => _withCommission;
}

/// One ride of a day in «دخلي».
Json earned(String day, String to, String time, int received, Json its) => {
  ...{'from': day, 'to': day, 'rideId': id(received ~/ 100 + time.hashCode % 1000), 'destination': to},
  ...{'at': '${day}T$time:00.000+03:00', 'received': received, 'commission': its['amount']},
  ...{'isFree': its['isFree'], 'rides': 1},
  'ride': {'id': id(received ~/ 100), 'to': to, 'price': received, ...its},
};

/// A day of a week, or a week of a month.
Json earnedIn(String from, String to, int rides, int received, int commission, {bool isFree = false}) => {
  ...{'from': from, 'to': to, 'rideId': null, 'destination': null, 'at': null, 'received': received},
  ...{'commission': commission, 'isFree': isFree, 'rides': rides, 'ride': null},
};

Json earningsOf(
  String period,
  String from,
  String to,
  List<Json> parts, {
  String? earlier,
  String? later,
  String? first = '2026-12-12',
}) {
  int sum(String of) => parts.fold(0, (all, one) => all + (one[of] as int));
  return {
    ...{'period': period, 'from': from, 'to': to, 'earlier': earlier, 'later': later, 'first': first},
    ...{'received': sum('received'), 'commission': sum('commission'), 'rides': sum('rides')},
    'kept': sum('received') - sum('commission'),
    'isFree': parts.isNotEmpty && parts.every((one) => one['isFree'] as bool),
    'parts': parts,
  };
}

class _CommissionClient extends MockClient {
  _CommissionClient(this.world, this.others) : super.streaming((_, _) => throw UnimplementedError());
  final CommissionWorld world;
  final MockClient others;

  http.StreamedResponse _json(int status, Object body) =>
      http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(body))), status);

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final name = '${request.method} ${request.url.path.replaceFirst('/v1/', '')}';
    if (name == 'GET captain/balance') {
      final answer = await others.send(request);
      if (answer.statusCode != 200) return answer;
      return _json(200, {
        ...jsonDecode(await answer.stream.bytesToString()) as Json,
        ...{'standing': world.standing, 'terms': world.terms, 'announced': world.announced},
        ...{'caps': world.caps, 'free': world.free},
      });
    }
    if (name != 'GET captain/earnings') return others.send(request);
    if (world.isCut) throw const SocketException('cut');
    final whole = http.Request(request.method, request.url)..headers.addAll(request.headers);
    world.requests.add(whole);
    if (world.slow[name] case final long?) await Future<void>.delayed(long);
    await world.holdsEarnings?.future;
    if (world.isCut) throw const SocketException('cut');
    if (world.refusals[name] case (final status, final more)?) {
      return _json(status, {
        ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
        ...more,
      });
    }
    final query = request.url.queryParameters;
    final found = world.earnings[[query['period'], ?query['at']].join(' ')];
    if (found == null) fail('Nobody wrote the earnings of $query');
    return _json(200, {'now': world.now, ...found});
  }
}

extension Commissioned on Working {
  CommissionWorld get books => world as CommissionWorld;

  /// Ahmad is at work and stands at the market.
  Future<void> goToWork() async {
    await press(tester, 'ابدأ العمل');
    await phone.standAt(market);
    await settle(tester, 600);
  }

  /// An order comes and stands on the screen.
  Future<void> getOrder(int price, Json? cut) async {
    books
      ..costs = cut
      ..order(price: price, note: null);
    await settle(tester, 1500);
  }

  /// From the order to the cash. With [isCut] the line is lost at the door.
  Future<void> drive({bool isCut = false}) async {
    await press(tester, 'أقبل الرحلة');
    await settle(tester, 1200);
    await phone.standAt(meeting);
    await press(tester, 'وصلت');
    await settle(tester, 1000);
    for (final digit in books.code.split('')) {
      final key = find.byKey(ValueKey('key-$digit')).last;
      await tester.ensureVisible(key);
      await tester.tap(key);
      await tester.pump(const Duration(milliseconds: 30));
    }
    await settle(tester, 1800);
    if (isCut) books.cut();
    await phone.standAt(hospital);
    await press(tester, 'وصلنا');
    await settle(tester, 900);
  }

  Future<void> finish(int price, Json? cut, {bool isCut = false}) async {
    await getOrder(price, cut);
    await drive(isCut: isCut);
    await press(tester, 'استلمت ${price ~/ 100} ل.س');
    await settle(tester, 2500);
    expect(screen(tester), contains('اكتملت الرحلة'));
  }
}

/// The value that stands beside or below a name, as a person reads it.
String valueOf(WidgetTester tester, String name) {
  final lines = screen(tester).split('\n');
  final at = lines.lastIndexOf(name);
  expect(at, isNonNegative, reason: '«$name» is not on the screen:\n${lines.join('\n')}');
  return lines[at + 1];
}
