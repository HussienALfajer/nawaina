// S-026: complaints, forgotten things, warnings and discounts as the small Nawainas of these tests answer them. The real
// server is in apps/server/acceptance/complaints.
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'commission_world.dart';
import 'customer_world.dart' show hospital, id, requestId;
import 'writing_world.dart' show CustomerWriting;

export 'customer_world.dart' show Json, id;

const _day = Duration(hours: 24);

mixin Cases {
  bool get isCustomer;
  bool get isCut;
  List<http.Request> get requests;
  DateTime get moment;
  void told();

  /// A server of before this slice refusesCase nothing of any of it.
  bool isOld = false;

  final complaints = <Json>[];
  final lostItems = <Json>[];
  Json? warning;

  /// Decided, and not read on this phone.
  final _unread = <String>{};

  final takesLong = <String, Duration>{};
  final refusesCase = <String, (int, Json)>{};

  /// The next request with this name arrives, and its answer is lost.
  String? losesAnswerOf;
  final _byKey = <String, (int, Object?)>{};
  int _made = 207;

  String at(Duration later) => moment.add(later).toUtc().toIso8601String();

  Json rideOf({String of = 'N-1041', int? rideId, int price = 160_00, int? due}) => {
    ...{'id': id(rideId ?? 1041), 'number': of, 'from': meeting, 'to': hospital},
    ...{'startedAt': at(const Duration(hours: -3)), 'endedAt': at(const Duration(hours: -3, minutes: 9))},
    ...{'price': price, 'cashDue': due ?? price},
  };

  Json write({
    required bool isMine,
    required String kind,
    required Json ride,
    int? paid,
    String? words,
    Duration ago = Duration.zero,
  }) {
    final number = _made++;
    final made = {
      ...{'id': id(20000 + number), 'number': 'S-$number', 'isMine': isMine, 'kind': kind},
      ...{'paid': paid, 'words': isMine ? words : null, 'state': 'open', 'madeAt': at(-ago)},
      ...{'answerBy': at(const Duration(hours: 48) - ago), 'isLate': ago > const Duration(hours: 48)},
      ...{'asked': null, 'closedAt': null, 'reason': null, 'refund': null, 'confirmed': null},
      ...{'takenBack': null, 'ride': ride},
    };
    complaints.insert(0, made);
    return made;
  }

  void become(Json one, Json what) {
    complaints[complaints.indexWhere((other) => other['id'] == one['id'])] = {
      ...complaints.firstWhere((other) => other['id'] == one['id']),
      ...what,
    };
    told();
  }

  Json fresh(Json one) => complaints.firstWhere((other) => other['id'] == one['id']);

  /// The other side is asked.
  void askAbout(Json one, {Duration ago = Duration.zero}) => become(one, {
    'asked': {
      ...{'at': at(-ago), 'until': at(_day - ago), 'isAnswered': false, 'isOver': ago > _day, 'answer': null},
    },
  });

  void otherAnswered(Json one) => become(one, {
    'asked': {...fresh(one)['asked'] as Json, 'isAnswered': true},
  });

  void decide(Json one, String reason, {int? refund, int? confirmed, bool isRead = false}) {
    if (!isRead) _unread.add(one['id'] as String);
    become(one, {
      ...{'state': 'closed', 'closedAt': at(Duration.zero), 'reason': reason, 'refund': refund},
      'confirmed': confirmed,
    });
  }

  Json lose(String words, {required String name, String state = 'asked', Json? ride}) {
    final one = {
      ...{'id': id(30000 + lostItems.length), 'words': words, 'state': state, 'askedAt': at(Duration.zero)},
      ...{'callAt': at(const Duration(hours: 1)), 'answeredAt': null, 'returnedAt': null, 'name': name},
      'ride': ride ?? rideOf(),
    };
    lostItems.insert(0, one);
    told();
    return one;
  }

  void lostIs(String state) {
    lostItems.first = {...lostItems.first, 'state': state};
    told();
  }

  Json get cases => {
    'asked': [
      for (final one in complaints)
        if (one case {'isMine': false, 'state': 'open', 'asked': {'isAnswered': false, 'isOver': false}}) one,
    ],
    'closed': [
      for (final one in complaints)
        if (_unread.contains(one['id'])) one,
    ],
    'warning': warning,
    'lostItems': lostItems,
  };

  /// A past ride with what was written about it.
  Json helped(Json ride) => isOld
      ? ride
      : {
          'helpUntil': DateTime.parse(ride['endedAt'] as String).add(_day * 7).toUtc().toIso8601String(),
          ...ride,
          'complaint': complaints
              .where((one) => one['isMine'] == true && (one['ride'] as Json)['id'] == ride['id'])
              .firstOrNull,
          'lostItem': isCustomer
              ? lostItems.where((one) => (one['ride'] as Json)['id'] == ride['id']).firstOrNull
              : null,
        };

  /// The rides of before, as their list shows them.
  List<Json> get gone;

  (int, Object?) _problem(int status, Json more) => (
    status,
    {
      ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
      ...more,
    },
  );

  (int, Object?) _of(String name, http.Request request) {
    if (refusesCase[name] case (final status, final more)?) return _problem(status, more);
    final body = request.method == 'GET' || request.body.isEmpty
        ? <String, dynamic>{}
        : jsonDecode(request.body) as Json;
    final of = request.url.pathSegments[2];
    final one = complaints.where((one) => one['id'] == of).firstOrNull;
    Json ride() {
      final its = gone.firstWhere((one) => one['id'] == of);
      return {
        for (final part in const ['id', 'number', 'from', 'to', 'startedAt', 'endedAt', 'price'])
          part: its[part],
        'cashDue': (its['discount'] as Json?)?['cash'] ?? its['price'],
      };
    }

    switch (name) {
      case 'POST rides/ID/complaint':
        if (complaints.any((one) => one['isMine'] == true && (one['ride'] as Json)['id'] == of)) {
          return _problem(409, {'code': 'complaint_exists'});
        }
        return (
          201,
          write(
            isMine: true,
            kind: body['kind'] as String,
            ride: ride(),
            paid: body['paid'] as int?,
            words: body['words'] as String?,
          ),
        );
      case 'GET complaints/ID':
        return one == null ? _problem(404, {'code': 'not_found'}) : (200, one);
      case 'POST complaints/ID/answer':
        become(one!, {
          'asked': {...one['asked'] as Json, 'isAnswered': true, 'answer': body['words']},
        });
        return (200, fresh(one));
      case 'POST complaints/ID/read':
        _unread.remove(of);
        return (200, one);
      case 'POST warnings/ID/read':
        warning = null;
        return (204, null);
      case 'POST rides/ID/lost-item':
        return (201, lose(body['words'] as String, name: 'أحمد', ride: ride()));
      case 'POST lost-items/ID/answer':
        lostIs(body['found'] == true ? 'found' : 'not_found');
        return (200, lostItems.first);
    }
    return _problem(404, {'code': 'not_found'});
  }

  static String nameOf(http.BaseRequest request) =>
      '${request.method} ${request.url.path.replaceFirst('/v1/', '')}'.replaceAll(
        RegExp(r'[0-9a-f-]{36}'),
        'ID',
      );

  static final _ours = RegExp('/(complaints|warnings|lost-items|complaint|lost-item)(/|\$)');

  /// In front of the one of the other tests, which knows nothing of all this.
  MockClient before(http.Client others) => _CasesClient(this, others);

  /// What the others answered, with what these tests add.
  Json added(String name, Json answer) => answer;
  bool adds(String name) => false;

  Iterable<http.Request> sent(String name) => requests.where((request) => nameOf(request) == name);
  Json bodyOfSent(String name) => jsonDecode(sent(name).last.body) as Json;
  Set<String> keysOf(String name) => {
    for (final one in sent(name))
      one.headers.entries.firstWhere((header) => header.key.toLowerCase() == 'idempotency-key').value,
  };
}

class _CasesClient extends MockClient {
  _CasesClient(this.world, this.others) : super.streaming((_, _) => throw UnimplementedError());
  final Cases world;
  final http.Client others;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final name = Cases.nameOf(request);
    if (!Cases._ours.hasMatch(request.url.path)) {
      final answer = await others.send(request);
      if (world.isOld || !world.adds(name) || answer.statusCode >= 300) return answer;
      final body = jsonDecode(utf8.decode(await answer.stream.toBytes())) as Json;
      return http.StreamedResponse(
        Stream.value(utf8.encode(jsonEncode(world.added(name, body)))),
        answer.statusCode,
      );
    }
    if (world.isCut) throw const SocketException('cut');
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = await request.finalize().toBytes();
    world.requests.add(whole);
    final key = request.method == 'GET'
        ? null
        : whole.headers.entries.firstWhere((header) => header.key.toLowerCase() == 'idempotency-key').value;
    // INV-11: the same press again changes nothing, and hears the same.
    final (status, shown) = _known(key) ?? world._of(name, whole);
    if (key != null && status < 300) world._byKey[key] = (status, shown);
    if (world.takesLong[name] case final long?) await Future<void>.delayed(long);
    if (world.losesAnswerOf == name) {
      world.losesAnswerOf = null;
      throw const SocketException('the answer is lost');
    }
    final bytes = shown == null ? const <int>[] : utf8.encode(jsonEncode(shown));
    return http.StreamedResponse(Stream.value(bytes), status);
  }

  (int, Object?)? _known(String? key) => key == null ? null : world._byKey[key];
}

/// What a discount of [has] does to this price.
Json discountOn(int price, int has) {
  final used = min(price, has);
  return {'used': used, 'cash': price - used};
}

/// Khaled, who may have a discount.
class CustomerCases extends CustomerWriting with Cases {
  /// In minor units. It is fixed on a ride when a captain accepts, and used when the ride is over.
  int discount = 0;
  int? _fixed;

  @override
  bool get isCustomer => true;
  @override
  List<Json> get gone => [for (final one in rides) helped(one)];
  late final MockClient _client = before(super.client);
  @override
  MockClient get client => _client;

  @override
  bool adds(String name) =>
      const {'GET rides/current', 'GET rides', 'POST quotes', 'POST rides/ID/destination'}.contains(name) ||
      RegExp('^(GET|POST) rides(/ID)?(/(answers|cancel))?\$').hasMatch(name);

  @override
  Json added(String name, Json answer) => switch (name) {
    'GET rides/current' => {
      ...answer,
      'ride': answer['ride'] == null ? null : withDiscount(answer['ride'] as Json),
      'discount': discount,
      'cases': cases,
    },
    'GET rides' => {
      'rides': [for (final one in answer['rides'] as List) helped(one as Json)],
    },
    _ => withDiscount(answer),
  };

  Json withDiscount(Json its) {
    final (price, has) = (its['price'] as int, _fixed ?? discount);
    if (has == 0) return {...its, 'discount': null};
    final on = discountOn(price, has);
    return {
      ...its,
      'discount': {...on, 'left': has - (on['used'] as int)},
    };
  }

  @override
  void accept({int minutes = 4}) {
    _fixed = discount;
    super.accept(minutes: minutes);
  }

  @override
  void finish({int? received}) {
    final on = discountOn(ride!['price'] as int, _fixed ?? 0);
    discount -= on['used'] as int;
    super.finish(received: received ?? on['cash'] as int);
  }

  /// The ride of this morning, from which most of these tests begin.
  Json thisMorning({int? used, int number = 1041}) {
    final one = {
      ...past(number, hospital, at: this.clock().subtract(const Duration(hours: 3))),
      if (used != null) ...{
        'discount': {...discountOn(160_00, used), 'left': 0},
        'received': 160_00 - used,
      },
    };
    rides = [one, ...rides];
    return one;
  }
}

/// Ahmad, with his balance.
class CaptainCases extends CommissionWorld with Cases {
  CaptainCases({super.balance = 134_00});

  /// What the customer of the next order has.
  int gift = 0;
  int? _fixed;

  @override
  bool get isCustomer => false;
  @override
  DateTime get moment => clock.now().add(ahead);
  @override
  void told() => tell();
  @override
  List<Json> get gone => rides;
  @override
  List<Json> get rides => [
    for (final one in super.rides) helped({..._discounts[one['id']] ?? {}, ...one}),
  ];
  final _discounts = <String, Json>{};

  late final MockClient _client = before(super.client);
  @override
  MockClient get client => _client;

  @override
  Json get work => isOld ? super.work : {...super.work, 'cases': cases};

  Json _with(Json one, int? has) => {
    ...one,
    'discount': has == null || has == 0 ? null : {...discountOn(one['price'] as int, has), 'fixed': has},
  };

  @override
  Json? get offer => switch (super.offer) {
    final one? => _with(one, gift),
    _ => null,
  };
  @override
  Json? get ride => switch (super.ride) {
    final one? => _with(one, _fixed),
    _ => null,
  };
  @override
  set ride(Json? now) {
    if (now != null && now['state'] == 'accepted' && super.ride?['id'] != now['id']) _fixed = gift;
    super.ride = now;
  }

  /// A ride that ends brings what the team pays for the customer, in the same step as its commission.
  @override
  void change(Json what) {
    if (what['state'] == 'completed' && (_fixed ?? 0) > 0) {
      final on = discountOn(super.ride!['price'] as int, _fixed!);
      balance += on['used'] as int;
      _discounts[super.ride!['id'] as String] = {
        'discount': {...on, 'fixed': _fixed},
      };
      addLine('discount', on['used'] as int, ride: 'N-1041');
    }
    super.change(what);
  }

  int _line = 960;
  void addLine(String kind, int amount, {required String ride, Json? complaint}) => lines = [
    {
      ...{'id': id(_line++), 'kind': kind, 'amount': amount, 'balanceAfter': balance, 'shop': null},
      ...{'at': at(Duration.zero), if (complaint != null) 'reason': complaint['reason']},
      'about': {
        ...{'ride': ride, 'rideId': id(1041)},
        ...{'complaint': complaint?['number'], 'complaintId': complaint?['id']},
      },
    },
    ...lines,
  ];

  /// The team gives a customer back what this captain took too much.
  void refund(Json one, String reason, int amount) {
    balance -= amount;
    final due = (one['ride'] as Json)['cashDue'] as int;
    decide(one, reason, refund: amount, confirmed: due + amount);
    addLine('refund', -amount, ride: (one['ride'] as Json)['number'] as String, complaint: fresh(one));
    tell();
  }
}
