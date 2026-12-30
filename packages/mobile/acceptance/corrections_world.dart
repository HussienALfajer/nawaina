// S-022: the small Nawaina of S-021, whose team answers a report, corrects a line and gives cash back.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:clock/clock.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'commission_world.dart';
import 'customer_world.dart' show id, requestId;

export 'commission_world.dart';

const officeShop = 'مكتب نوينا، اعزاز';
const refused = 'قال الزبون إنه دفع السعر كاملًا. إن كان عندك دليل فاتصل بنا.';

class CorrectionsWorld extends CommissionWorld {
  CorrectionsWorld({super.balance = 0, this.most = 0}) {
    shops = [
      {...MoneyWorld.aShop(1, shop), 'isOffice': false},
      {...MoneyWorld.aShop(2, officeShop, address: 'شارع مخترع، الطابق الأول'), 'isOffice': true},
    ];
  }

  /// What the captain can take home.
  int most;

  /// By ride: what the captain reported, and what became of it.
  final reports = <String, Json>{};

  /// Rides that nobody can report any more.
  final tooLate = <String>{};

  /// What arrived and counted.
  final reported = <(String, int)>[];
  final payouts = <String>[];

  Json _withReport(Json one) => {
    ...one,
    'report': reports[one['id']],
    'reportUntil':
        one['state'] == 'completed' && !reports.containsKey(one['id']) && !tooLate.contains(one['id'])
        ? after(const Duration(hours: 48))
        : null,
  };

  @override
  List<Json> get rides => [for (final one in super.rides) _withReport(one)];
  @override
  Json? get ride => switch (super.ride) {
    final one? => _withReport(one),
    _ => null,
  };

  /// A ride of before, with its commission.
  String drove(int number, Duration ago, {int received = 160_00}) {
    final one = past(number, hospital, at: clock.now().add(ahead).subtract(ago), received: received);
    super.rides = [
      ...super.rides,
      {
        ...one,
        'commission': {...cutOf(160_00), 'day': CommissionWorld.dayOf(clock.now().add(ahead).subtract(ago))},
      },
    ];
    return one['id'] as String;
  }

  void answer(String rideId, {required bool isYes, int returned = 0, String words = refused}) {
    reports[rideId] = {
      ...reports[rideId]!,
      ...{'state': isYes ? 'accepted' : 'refused', 'returned': isYes ? returned : 0},
      'words': isYes ? null : words,
    };
    if (isYes) balance += returned;
    tell();
  }

  /// The team gave the commission of this ride back from its page.
  void giveCommissionBack(String rideId) {
    super.rides = [
      for (final one in super.rides)
        one['id'] == rideId
            ? {
                ...one,
                'commission': {...one['commission'] as Json, 'isReturned': true},
              }
            : one,
    ];
    balance += 16_00;
    tell();
  }

  int _made = 960;

  /// The office has written what it gives back, and the captain is asked.
  void giveBack(int amount, {Duration left = const Duration(minutes: 15), String by = 'دعاء'}) {
    handover = {
      ...{'id': id(_made++), 'kind': 'payout', 'state': 'waiting', 'amount': amount, 'shop': officeShop},
      ...{'by': by, 'createdAt': after(left - const Duration(minutes: 15)), 'endsAt': after(left)},
      ...{'endedAt': null, 'isOutdated': false},
    };
    tell();
  }

  void write(
    String kind,
    int amount, {
    String? takesBack,
    String? shop,
    String? reason,
    String? by,
    String? approvedBy,
    bool isTakenBack = false,
    Duration ago = Duration.zero,
    Json? ride,
  }) => lines = [
    {
      ...{'id': id(_made++), 'kind': kind, 'amount': amount, 'balanceAfter': balance, 'shop': shop},
      ...{'at': clock.now().add(ahead).subtract(ago).toUtc().toIso8601String(), 'reason': reason, 'by': by},
      ...{'approvedBy': approvedBy, 'takesBack': takesBack, 'isTakenBack': isTakenBack},
      'ride': ?ride,
    },
    ...lines,
  ];

  late final _withCorrections = _CorrectionsClient(this, super.client);
  @override
  MockClient get client => _withCorrections;
}

class _CorrectionsClient extends MockClient {
  _CorrectionsClient(this.world, this.others) : super.streaming((_, _) => throw UnimplementedError());
  final CorrectionsWorld world;
  final MockClient others;
  final _answered = <String, (int, Object)>{};

  (int, Object) _problem(int status, String code, [String? reason]) => (
    status,
    {
      ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId, 'code': code},
      'reason': ?reason,
    },
  );

  (int, Object)? _of(String name, http.Request request) {
    if (world.refusals[name] case (final status, final more)?) {
      return (status, {..._problem(status, '').$2 as Json, ...more});
    }
    final its = request.url.pathSegments[3];
    if (name.endsWith('non-payment')) {
      final ride = world.rides.firstWhere((one) => one['id'] == its);
      if (world.reports.containsKey(its)) return _problem(409, 'transition_refused');
      if (ride['reportUntil'] == null) return _problem(409, 'report_too_late');
      final amount = world.bodyOf(request)['amount'] as int;
      if (amount >= (ride['price'] as int)) return _problem(400, 'invalid');
      world.reported.add((its, amount));
      world.reports[its] = {'state': 'sent', 'amount': amount, 'returned': 0, 'words': null};
      return (200, world.rides.firstWhere((one) => one['id'] == its));
    }
    final handover = world.handover!;
    if (handover['state'] != 'waiting') return _problem(409, 'handover_over', handover['state'] as String);
    if (name.endsWith('decline')) {
      world
        ..payouts.add('decline')
        ..end('declined', isTold: false);
      return (200, world.money);
    }
    final amount = handover['amount'] as int;
    if (amount > world.most) {
      world
        ..handover = {...handover, 'isOutdated': true}
        ..end('cancelled', isTold: false);
      return _problem(409, 'more_than_refundable');
    }
    world
      ..payouts.add('confirm')
      ..balance -= amount
      ..most -= amount
      ..write('payout', -amount, by: 'دعاء', shop: officeShop)
      ..end('confirmed', isTold: false);
    return (200, world.money);
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final path = request.url.path.replaceFirst('/v1/', '');
    final name = '${request.method} $path'.replaceAll(RegExp(r'[0-9a-f-]{36}'), 'ID');
    if (name == 'GET captain/balance') {
      final answer = await others.send(request);
      if (answer.statusCode != 200) return answer;
      final its = jsonDecode(await answer.stream.bytesToString()) as Json;
      return _json(200, {
        ...its,
        'refund': {'most': world.most},
      });
    }
    final isMine =
        name == 'POST captain/rides/ID/non-payment' ||
        (path.startsWith('captain/handovers/') && world.handover?['kind'] == 'payout');
    if (!isMine) return others.send(request);
    if (world.isCut) throw const SocketException('cut');
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = await request.finalize().toBytes();
    world.requests.add(whole);
    final (status, body) = _answered.putIfAbsent(world.keyOf(whole), () => _of(name, whole)!);
    if (world.slow[name] case final long?) await Future<void>.delayed(long);
    if (world.losesAnswerTo == name) {
      world.losesAnswerTo = null;
      throw const SocketException('the answer is lost');
    }
    return _json(status, body);
  }

  static http.StreamedResponse _json(int status, Object body) =>
      http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(body))), status);
}

Future<void> typeAmount(WidgetTester tester, String digits) async {
  for (final digit in digits.split('')) {
    final key = find.byKey(ValueKey('key-$digit')).last;
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pump(const Duration(milliseconds: 60));
  }
  await settle(tester, 200);
}

extension Corrected on Working {
  CorrectionsWorld get office => world as CorrectionsWorld;
  String get rideId => world.ride!['id'] as String;

  /// To the receipt of a ride at 150, for which the customer gave this much.
  Future<void> receive(int amount, {Json? cut, bool isCut = false}) async {
    await goToWork();
    await getOrder(150_00, cut ?? cutOf(150_00));
    await drive(isCut: isCut);
    if (amount == 150_00) {
      await press(tester, 'استلمت 150 ل.س');
    } else {
      await press(tester, 'استلمت مبلغًا آخر');
      await typeAmount(tester, '${amount ~/ 100}');
      await press(tester, 'سجّل ${amount ~/ 100} ل.س');
    }
    await settle(tester, 2500);
    expect(screen(tester), contains('اكتملت الرحلة'));
  }
}
