// S-020: the small Nawaina of the other tests of a captain, with a balance, a shop that writes top-ups and a line that
// can be cut in between.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:clock/clock.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'customer_world.dart' show id, requestId;
import 'working_world.dart';

export 'working_world.dart';

const shop = 'مكتبة الأمل';

class MoneyWorld extends CaptainWorld {
  MoneyWorld({this.balance = 248_00, this.isOpen = true, this.hasBegun = true}) {
    this
      ..has('drivingLicence', 400)
      ..has('insurance', 200)
      ..has('identityCard', 900);
  }

  int balance;
  bool isOpen;
  bool hasBegun;
  Json? handover;

  /// Newest first, as `GET /v1/captain/balance` tells them.
  List<Json> lines = [];

  /// How many of them come at once.
  int page = 20;
  List<Json> shops = [aShop(1, shop), aShop(2, 'مكتب نوينا', address: 'شارع مخترع، الطابق الأول')];

  /// What arrived under «confirm» and «decline» and did something.
  final answers = <String>[];
  int _made = 700;

  static Json aShop(
    int number,
    String name, {
    String address = 'قرب مدرسة مخترعة',
    int opensAt = 0,
    int closesAt = 24,
    int? closedDay,
  }) => {
    ...{'id': id(900 + number), 'shop': name, 'address': address, 'phone': '+96393300070$number'},
    ...{'opensAt': opensAt, 'closesAt': closesAt, 'closedDay': closedDay},
  };

  Json get money => {'balance': balance, 'topUpsOpen': isOpen, 'hasBegun': hasBegun, 'handover': handover};

  @override
  Json get work => {...super.work, 'money': money};

  /// The shop has written an amount, and the captain is asked.
  void topUp(
    int amount, {
    Duration left = const Duration(minutes: 15),
    Duration whole = const Duration(minutes: 15),
    bool isTold = true,
  }) {
    if (handover case final old?) _ended[old['id'] as String] = old['state'] as String;
    handover = {
      ...{'id': id(_made++), 'state': 'waiting', 'amount': amount, 'shop': shop},
      ...{'createdAt': after(left - whole), 'endsAt': after(left), 'endedAt': null},
    };
    if (isTold) tell();
  }

  /// What happens while the phone still waits for an answer that never comes.
  void Function()? whenLost;

  /// How the ones before the last ended, as only the server knows.
  final _ended = <String, String>{};

  void end(String state, {bool isTold = true}) {
    handover = {...handover!, 'state': state, 'endedAt': this.now};
    if (isTold) tell();
  }

  void _pay() {
    final amount = handover!['amount'] as int;
    balance += amount;
    hasBegun = true;
    add(amount);
    end('confirmed', isTold: false);
  }

  void add(int amount, {Duration ago = Duration.zero, int? after}) => lines = [
    {
      ...{'id': id(_made++), 'kind': 'topUp', 'amount': amount, 'balanceAfter': after ?? balance},
      ...{'at': clock.now().add(ahead).subtract(ago).toUtc().toIso8601String(), 'shop': shop},
    },
    ...lines,
  ];

  /// So the clock of the server says this hour of this day in Syria, which is three hours ahead of UTC.
  void itIs(int weekday, int hour, [int minute = 0]) {
    final now = clock.now().toUtc();
    var there = DateTime.utc(now.year, now.month, now.day, hour, minute);
    while (there.weekday != weekday) {
      there = there.add(const Duration(days: 1));
    }
    ahead = there.subtract(const Duration(hours: 3)).difference(now);
  }

  final _answered = <String, http.Response>{};
  late final MockClient _withMoney = _MoneyClient(this, super.client);

  /// In front of the one of the other tests, which knows nothing of money.
  @override
  MockClient get client => _withMoney;

  http.Response _json(int status, Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);

  http.Response? _of(String name, http.Request request) {
    if (refusals[name] case (final status, final more)?) {
      return _json(status, {
        ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
        ...more,
      });
    }
    switch (name) {
      case 'GET captain/balance':
        final before = request.url.queryParameters['before'];
        final from = before == null ? 0 : int.parse(before);
        final until = from + page < lines.length ? from + page : lines.length;
        return _json(200, {
          ...{'now': this.now, 'balance': balance, 'lines': lines.sublist(from, until)},
          'next': until < lines.length ? '$until' : null,
        });
      case 'GET captain/agents':
        return _json(200, {'now': this.now, 'agents': shops});
      case 'POST captain/handovers/ID/confirm' || 'POST captain/handovers/ID/decline':
        return _answered.putIfAbsent(keyOf(request), () {
          final confirms = name.endsWith('confirm');
          final state = _ended[request.url.pathSegments[3]] ?? handover!['state'];
          if (state != 'waiting') {
            return _json(409, {
              ...{'type': 'about:blank', 'title': 'over', 'status': 409, 'requestId': requestId},
              ...{'code': 'handover_over', 'reason': state},
            });
          }
          answers.add(confirms ? 'confirm' : 'decline');
          confirms ? _pay() : end('declined', isTold: false);
          return _json(200, money);
        });
    }
    return null;
  }
}

class _MoneyClient extends MockClient {
  _MoneyClient(this.world, this.others) : super.streaming((_, _) => throw UnimplementedError());
  final MoneyWorld world;
  final MockClient others;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final path = request.url.path.replaceFirst('/v1/', '');
    if (!path.startsWith('captain/handovers/') && path != 'captain/balance' && path != 'captain/agents') {
      return others.send(request);
    }
    if (world.isCut) throw const SocketException('cut');
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = await request.finalize().toBytes();
    world.requests.add(whole);
    final name = '${request.method} $path'.replaceAll(RegExp(r'[0-9a-f-]{36}'), 'ID');
    final answer = world._of(name, whole)!;
    if (world.slow[name] case final long?) await Future<void>.delayed(long);
    if (world.losesAnswerTo == name) {
      world.losesAnswerTo = null;
      world.whenLost?.call();
      throw const SocketException('the answer is lost');
    }
    return http.StreamedResponse(Stream.value(answer.bodyBytes), answer.statusCode, headers: answer.headers);
  }
}

/// The numbers that the app gave to the phone to call.
List<String> hearsCalls(WidgetTester tester) {
  final calls = <String>[];
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('nawaina/phone'), (
    call,
  ) async {
    if (call.method == 'dial') calls.add(call.arguments as String);
    return null;
  });
  return calls;
}

/// A name that a screen reader says of something that can be pressed.
Future<void> pressNamed(WidgetTester tester, Pattern name) async {
  final found = find.bySemanticsLabel(name);
  expect(found, findsWidgets, reason: screen(tester));
  await tester.ensureVisible(found.last);
  await tester.pump();
  await tester.tap(found.last);
  await wait(tester, 1100);
}
