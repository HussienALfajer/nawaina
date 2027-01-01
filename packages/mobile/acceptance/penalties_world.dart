// S-028: waiting, cancelling, penalties and objections as the small Nawainas of these tests answer them. The real
// server is in apps/server/acceptance/penalties.
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'cases_world.dart';
import 'customer_world.dart' show requestId;

export 'cases_world.dart';

/// The starting values of Q-50, as a price promises them.
const startTerms = {
  ...{'freeMinutes': 5, 'minutePrice': 5_00, 'mostMinutes': 15, 'mostWaiting': 70_00},
  ...{'freeCancelMinutes': 2, 'lateMinutes': 5, 'penalty': 50_00},
};

/// RIDE-22, written down once more so that the apps are not their own judge.
int costOfWaiting(Duration waited) => max(0, min(waited.inMinutes, 20) - 5) ~/ 2 * 10_00;

const _day = Duration(hours: 24);

mixin Penalties {
  bool get isCustomer;
  bool get isCut;
  List<http.Request> get requests;
  DateTime get moment;
  void told();

  Json rideTerms = {...startTerms};
  List<Json> penalties = [];
  final refusesPenalty = <String, (int, Json)>{};
  final _done = <String, (int, Object?)>{};
  int _made = 31;

  String time(DateTime when) => when.toUtc().toIso8601String();

  Json owe({
    String why = 'cancelled',
    int amount = 50_00,
    Duration ago = Duration.zero,
    String ride = 'N-1061',
    String state = 'open',
  }) {
    final number = _made++;
    final one = {
      ...{'id': id(40000 + number), 'why': why, 'amount': amount, 'state': state, 'isCollecting': false},
      ...{'isNews': false, 'reason': null, 'madeAt': time(moment.subtract(ago))},
      ...{'name': isCustomer ? 'أحمد' : 'خالد', 'objection': null},
      'ride': {'id': id(int.parse(ride.substring(2))), 'number': ride},
    };
    penalties = [...penalties, one];
    told();
    return one;
  }

  Json known(Json one) => penalties.firstWhere((other) => other['id'] == one['id']);
  void turn(Json one, Json what) {
    penalties = [
      for (final other in penalties) other['id'] == one['id'] ? {...other, ...what} : other,
    ];
    told();
  }

  void objectTo(Json one, String words, {Duration ago = Duration.zero}) => turn(one, {
    'state': 'objected',
    'objection': {
      ...{'number': 'T-${_made++}', 'madeAt': time(moment.subtract(ago)), 'isLate': ago > _day * 2},
      ...{'answerBy': time(moment.subtract(ago).add(_day * 2)), 'words': isCustomer ? words : null},
      ...{'decision': null, 'reason': null, 'closedAt': null, 'asked': null},
    },
  });
  void askCaptain(Json one) => turn(one, {
    'objection': {
      ...known(one)['objection'] as Json,
      'asked': {'until': time(moment.add(_day)), 'isAnswered': false, 'isOver': false, 'answer': null},
    },
  });
  void decideOn(Json one, String reason, {required bool isWaived}) => turn(one, {
    ...{'state': isWaived ? 'waived' : 'open', 'isNews': true, 'reason': isWaived ? reason : null},
    'objection': {
      ...known(one)['objection'] as Json,
      ...{'decision': isWaived ? 'waived' : 'kept', 'reason': reason, 'closedAt': time(moment)},
    },
  });
  void waive(Json one, String reason) => turn(one, {'state': 'waived', 'isNews': true, 'reason': reason});

  /// As the page of the first screen hears it: what is over and was read is not there.
  List<Json> get shown => [
    for (final one in penalties)
      if (const {'open', 'objected'}.contains(one['state']) || one['isNews'] == true) one,
  ];
  List<Json> get openOnes => [
    for (final one in penalties)
      if (one['state'] == 'open') one,
  ];
  int get owed => openOnes.fold(0, (sum, one) => sum + (one['amount'] as int));

  Json cash({required int price, int waiting = 0, int has = 0, int collected = 0}) {
    final off = min(has, price);
    return {
      ...{'price': price, 'waiting': waiting, 'discount': off, 'penalties': collected},
      'due': price + waiting - off + collected,
    };
  }

  /// What of a request is ours. Null leaves it to the others.
  (int, Object?)? answerTo(String name, Json body);

  (int, Object?) refusal(int status, Json more) => (
    status,
    {
      ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId},
      ...more,
    },
  );

  (int, Object?)? _of(String name, String of, Json body) {
    if (refusesPenalty[name] case (final status, final more)?) return refusal(status, more);
    final one = penalties.where((one) => one['id'] == of).firstOrNull;
    switch (name) {
      case 'GET penalties/ID' when one != null:
        return (200, one);
      case 'POST penalties/ID/objection' when one != null:
        if (one['isCollecting'] == true) {
          return refusal(409, {'code': 'penalty_closed', 'reason': 'collecting'});
        }
        if (one['state'] != 'open') {
          final why = one['state'] == 'objected' ? 'objected' : one['state'];
          return refusal(409, {'code': 'penalty_closed', 'reason': why});
        }
        objectTo(one, body['words'] as String);
        return (201, known(one));
      case 'POST penalties/ID/answer' when one != null:
        final objection = one['objection'] as Json;
        turn(one, {
          'objection': {
            ...objection,
            'asked': {...objection['asked'] as Json, 'isAnswered': true, 'answer': body['words']},
          },
        });
        return (200, known(one));
      case 'POST penalties/ID/read' when one != null:
        turn(one, {'isNews': false});
        return (200, one);
    }
    return answerTo(name, body);
  }

  MockClient around(http.Client others) => _PenaltyClient(this, others);

  Iterable<http.Request> requested(String name) => requests.where((request) => Cases.nameOf(request) == name);
  Json lastBody(String name) => jsonDecode(requested(name).last.body) as Json;
  Set<String> keysFor(String name) => {
    for (final one in requested(name))
      one.headers.entries.firstWhere((header) => header.key.toLowerCase() == 'idempotency-key').value,
  };
}

class _PenaltyClient extends MockClient {
  _PenaltyClient(this.world, this.others) : super.streaming((_, _) => throw UnimplementedError());
  final Penalties world;
  final http.Client others;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final name = Cases.nameOf(request);
    final isOurs =
        request.url.path.contains('/penalties/') ||
        const {'POST rides', 'POST rides/ID/cancel', 'POST rides/give-up'}.contains(name);
    if (!isOurs) return others.send(request);
    if (world.isCut) throw const SocketException('cut');
    final bytes = await request.finalize().toBytes();
    final key = request.headers.entries
        .where((header) => header.key.toLowerCase() == 'idempotency-key')
        .firstOrNull
        ?.value;
    final body = bytes.isEmpty ? <String, dynamic>{} : jsonDecode(utf8.decode(bytes)) as Json;
    final answer =
        world._done[key] ??
        world._of(name, request.url.pathSegments[2 - (name == 'POST rides' ? 1 : 0)], body);
    final whole = http.Request(request.method, request.url)
      ..headers.addAll(request.headers)
      ..bodyBytes = bytes;
    if (answer == null) return others.send(whole);
    world.requests.add(whole);
    if (key != null && answer.$1 < 300) world._done[key] = answer;
    return http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(answer.$2))), answer.$1);
  }
}

/// Khaled, with what he owes captains who were let down.
class CustomerPenalties extends CustomerCases with Penalties {
  /// Too many were not paid, and nobody has let him order once more.
  int limit = 3;
  bool isAllowed = false;

  /// So much later is it than on the clock of the phone.
  Duration later = Duration.zero;

  /// What only the server knows of the car.
  bool isNearer = true;

  /// Whether the arrival was one that starts the charge.
  bool isSure = true;

  Json? _ending;
  Json? _told;
  final _collected = <Json>[];

  late final MockClient _whole = around(super.client);
  @override
  MockClient get client => _whole;

  /// It is so much later for the server, and with its next word for the app too.
  void passes(Duration time) => later += time;

  DateTime? _step(String state) => (ride?['steps'] as List?)
      ?.cast<Json>()
      .where((step) => step['state'] == state)
      .map((step) => DateTime.parse(step['at'] as String))
      .lastOrNull;
  DateTime? _promised;
  DateTime get promised => _promised!;
  int _waited = 0;

  @override
  void accept({int minutes = 4}) {
    _promised = moment.add(Duration(minutes: minutes));
    super.accept(minutes: minutes);
  }

  Duration get _sinceArrival => moment.difference(_step('arrived')!);

  @override
  void start() {
    _waited = isSure && _step('arrived') != null ? costOfWaiting(_sinceArrival) : 0;
    super.start();
  }

  @override
  void finish({int? received}) {
    final due = (dressedRide['cash'] as Json)['due'] as int;
    final paid = received ?? due;
    super.finish(received: paid);
    for (final one in _collected) {
      turn(one, {'isCollecting': false, if (paid >= due) 'state': 'paid'});
    }
  }

  /// RIDE-41: what it costs at this moment.
  int get costs {
    final accepted = _step('accepted');
    if (accepted == null) return 0;
    final arrived = _step('arrived');
    final isLate = (arrived ?? moment).difference(_promised!) > const Duration(minutes: 5);
    final isFree = moment.difference(accepted) < Duration(minutes: rideTerms['freeCancelMinutes'] as int);
    return isFree || isLate || !isNearer ? 0 : rideTerms['penalty'] as int;
  }

  /// In the order of the server.
  String? get _whyFree {
    if (costs > 0) return null;
    final free = Duration(minutes: rideTerms['freeCancelMinutes'] as int);
    if (moment.difference(_step('accepted')!) < free) return 'just_accepted';
    final came = _step('arrived') ?? moment;
    return came.difference(_promised!) > const Duration(minutes: 5) ? 'late' : 'not_nearer';
  }

  void ends({
    required String state,
    required String by,
    bool isPaid = false,
    String? why,
    bool byTeam = false,
  }) {
    change({'state': state, 'endedBy': by, 'code': null, 'searchEndsAt': null});
    final one = isPaid
        ? owe(why: state == 'no_show' ? 'no_show' : 'cancelled', amount: rideTerms['penalty'] as int)
        : null;
    _ending = {'why': why, 'byTeam': byTeam, 'calls': 0, 'penalty': one};
  }

  @override
  (int, Object?)? answerTo(String name, Json body) {
    switch (name) {
      case 'POST rides/give-up' when ride != null && costs > 0:
        // It would cost something by now, so it stays.
        return (200, {'ride': _dressed(ride!)});
      case 'POST rides':
        final unpaid = penalties.where((one) => const {'open', 'objected'}.contains(one['state'])).length;
        if (unpaid >= limit && !isAllowed) return refusal(409, {'code': 'penalties_open'});
        _told = {...rideTerms};
        _ending = null;
        _waited = 0;
        _collected
          ..clear()
          ..addAll(openOnes);
        for (final one in _collected) {
          turn(one, {'isCollecting': true});
        }
      case 'POST rides/ID/cancel' when ride!['state'] != 'searching':
        final now = costs;
        if (now > (body['shownPenalty'] as int? ?? 0)) {
          return refusal(409, {'code': 'cancel_costs_more', 'costs': now});
        }
        final why = _whyFree;
        ends(state: 'cancelled', by: 'customer', isPaid: now > 0, why: why);
        return (200, added('GET rides/ID', ride!));
    }
    return null;
  }

  Json get dressedRide => _dressed(ride!);

  Json _dressed(Json its) {
    final isOn = const {'accepted', 'arrived'}.contains(its['state']);
    final arrived = _step('arrived');
    final waiting = its['state'] == 'arrived' && isSure ? costOfWaiting(_sinceArrival) : _waited;
    final accepted = _step('accepted');
    final has = (withDiscount(its)['discount'] as Json?)?['used'] as int? ?? 0;
    final penalty = _ending?['penalty'] as Json?;
    final said = cash(
      price: its['price'] as int,
      waiting: waiting,
      has: has,
      collected: _collected.fold(0, (sum, one) => sum + (one['amount'] as int)),
    );
    return {
      ...its,
      // As on the server: with the start the price holds the waiting.
      if (const {'in_progress', 'completed'}.contains(its['state'])) 'price': (its['price'] as int) + waiting,
      ...{'cash': said, 'penaltyCount': _collected.length, 'terms': _told ?? rideTerms},
      'promisedAt': accepted == null ? null : time(_promised!),
      'waiting': arrived == null
          ? null
          : {
              'since': isSure ? time(arrived) : null,
              'freeUntil': isSure ? time(arrived.add(const Duration(minutes: 5))) : null,
              ...{'amount': waiting, 'most': 70_00},
            },
      'cancelling': !isOn
          ? null
          : {
              ...{'costs': costs, 'penalty': rideTerms['penalty']},
              'why': _whyFree,
              'freeUntil': time(accepted!.add(Duration(minutes: rideTerms['freeCancelMinutes'] as int))),
              'lateFrom': arrived == null ? time(_promised!.add(const Duration(minutes: 5))) : null,
            },
      'ending': _ending == null ? null : {..._ending!, 'penalty': penalty == null ? null : known(penalty)},
    };
  }

  @override
  Json added(String name, Json answer) {
    final its = super.added(name, answer);
    return switch (name) {
      'GET rides/current' => {
        ...its,
        'ride': its['ride'] == null ? null : _dressed(its['ride'] as Json),
        ...{'owed': owed, 'penalties': shown},
        'mustTalk':
            !isAllowed &&
            penalties.where((one) => const {'open', 'objected'}.contains(one['state'])).length >= limit,
      },
      'GET rides' => its,
      'POST quotes' || 'POST rides/ID/destination' => _pricedQuote(its, isNew: name == 'POST quotes'),
      _ => _dressed(its),
    };
  }

  Json _pricedQuote(Json its, {required bool isNew}) {
    final used = (its['discount'] as Json?)?['used'] as int? ?? 0;
    final ones = isNew ? openOnes : _collected;
    return {
      ...its,
      'cash': cash(
        price: its['price'] as int,
        waiting: isNew ? 0 : _waited,
        has: used,
        collected: ones.fold(0, (sum, one) => sum + (one['amount'] as int)),
      ),
      ...{'penaltyCount': ones.length, 'terms': rideTerms},
    };
  }
}

/// Ahmad, whom customers let down.
class CaptainPenalties extends CaptainCases with Penalties {
  CaptainPenalties({super.balance = 312_00});

  /// What the customer of the next order owes other captains, and what they owe this one.
  int others = 0;
  int own = 0;
  bool isSure = true;
  int calls = 0;
  int _collected = 0;
  int _ofThemOwn = 0;
  int _waited = 0;
  DateTime? _arrived;
  DateTime? _promised;
  Json? _ending;

  late final MockClient _whole = around(super.client);
  @override
  MockClient get client => _whole;
  @override
  (int, Object?)? answerTo(String name, Json body) => null;

  @override
  Json get work => {...super.work, 'penalties': shown};

  @override
  Json? get offer => switch (super.offer) {
    final one? => {
      ...one,
      'cash': cash(price: one['price'] as int, has: gift, collected: others + own),
      ...{'penaltyCount': others + own == 0 ? 0 : 1, 'ownPenalties': own},
    },
    _ => null,
  };

  int get waitsFor => _arrived == null || !isSure ? 0 : costOfWaiting(moment.difference(_arrived!));

  @override
  Json? get ride {
    final its = super.ride;
    if (its == null) return null;
    final state = its['state'];
    final waiting = state == 'arrived' ? waitsFor : _waited;
    final price = its['price'] as int;
    final penalty = _ending?['penalty'] as Json?;
    final isCharged = const {'in_progress', 'completed'}.contains(state);
    return {
      ...its,
      if (isCharged) ...{
        'price': price + waiting,
        if (its['priceAlong'] case final List<dynamic> along?)
          'priceAlong': [
            for (final point in along.cast<Json>()) {...point, 'price': (point['price'] as int) + waiting},
          ],
      },
      // A car that broke down costs nothing, and neither does a ride that nobody drove.
      'cash': state == 'cancelled' || state == 'no_show'
          ? {...cash(price: 0), 'price': price}
          : cash(
              price: price,
              waiting: waiting,
              has: (its['discount'] as Json?)?['fixed'] as int? ?? 0,
              collected: _collected,
            ),
      ...{'penaltyCount': _collected == 0 ? 0 : 1, 'ownPenalties': _ofThemOwn, 'terms': rideTerms},
      'chat': {
        ...{
          'id': id(1088),
          'isOpen': const {'accepted', 'arrived'}.contains(state),
          'last': 0,
        },
        ...{'unread': 0, 'text': null},
      },
      'promisedAt': _promised == null ? null : time(_promised!),
      'waiting': _arrived == null
          ? null
          : {
              'since': isSure ? time(_arrived!) : null,
              'freeUntil': isSure ? time(_arrived!.add(const Duration(minutes: 5))) : null,
              ...{'amount': waiting, 'most': 70_00},
            },
      'ending': _ending == null
          ? null
          : {..._ending!, 'calls': calls, 'penalty': penalty == null ? null : known(penalty)},
    };
  }

  @override
  set ride(Json? now) {
    if (now == null) {
      super.ride = null;
      return;
    }
    if (now['state'] == 'accepted' && super.ride?['id'] != now['id']) {
      _arrived = null;
      _ending = null;
      _waited = 0;
      _collected = others + own;
      _ofThemOwn = own;
      _promised = moment.add(const Duration(minutes: 4));
    }
    // What the getter above adds is not kept a second time. Since the start every price holds the waiting.
    final has = super.ride?['state'] == 'in_progress' && now['state'] != 'cancelled' ? _waited : 0;
    super.ride = {
      for (final MapEntry(:key, :value) in now.entries)
        if (!const {
          ...{'cash', 'penaltyCount', 'ownPenalties', 'terms', 'promisedAt', 'waiting', 'ending', 'chat'},
        }.contains(key))
          key: switch (key) {
            'price' => (value as int) - has,
            'priceAlong' when value != null && has > 0 => [
              for (final point in (value as List<dynamic>).cast<Json>())
                {...point, 'price': (point['price'] as int) - has},
            ],
            _ => value,
          },
    };
  }

  bool get isLate => _arrived != null && _arrived!.difference(_promised!) > const Duration(minutes: 5);

  @override
  void change(Json what) {
    final state = what['state'];
    if (state == 'arrived') _arrived = moment;
    if (state == 'in_progress') _waited = waitsFor;
    if (state == 'no_show') {
      final isPaid = isSure && !isLate;
      _ending = {
        ...{'byTeam': false, 'why': isPaid ? null : (isLate ? 'late' : 'place')},
        'penalty': isPaid ? owe(why: 'no_show') : null,
      };
    }
    if (state == 'completed') _pays((what['receipt'] as Json)['received'] as int);
    super.change(what);
  }

  /// What is paid of the penalties goes on to the captain who was let down. What is not, this ride did not collect.
  void _pays(int received) {
    final due = (ride!['cash'] as Json)['due'] as int;
    if (received < due) _collected = _ofThemOwn = 0;
    final moved = _collected - _ofThemOwn;
    final its = ride!;
    _paid[its['id'] as String] = {
      for (final part in const ['price', 'cash', 'penaltyCount', 'ownPenalties']) part: its[part],
    };
    if (moved == 0) return;
    balance -= moved;
    addLine('penalty', -moved, ride: its['number'] as String);
  }

  final _paid = <String, Json>{};
  @override
  List<Json> get rides => [
    for (final one in super.rides) {...one, ...?_paid[one['id']]},
  ];

  /// Another ride of the customer has paid one that is owed to this captain.
  void paysOff(Json one) {
    final amount = one['amount'] as int;
    balance += amount;
    addLine('penalty', amount, ride: (one['ride'] as Json)['number'] as String);
    turn(one, {'state': 'paid', 'isNews': true});
  }

  /// The customer cancels while this captain is on the way.
  void cancelled({bool isPaid = false, String? why, bool byTeam = false}) {
    _ending = {'byTeam': byTeam, 'why': why, 'penalty': isPaid ? owe() : null};
    change({'state': 'cancelled', 'endedBy': 'customer'});
    tell();
  }
}
