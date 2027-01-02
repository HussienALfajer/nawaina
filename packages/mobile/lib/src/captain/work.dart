import 'dart:math';

import 'package:nawaina_api_client/nawaina_api_client.dart' show PaperWarning, RideDiscount, WorkSuspension;

import '../customer/map_scene.dart';
import '../customer/places.dart';
import '../customer/ride.dart';
import '../l10n/texts.dart';
import '../penalties/bill.dart';
import '../writing/ride_talk.dart' show ChatOfRide, chatOfRide;
import 'money/words.dart';

List<Spot> spotsIn(Object? points) => [
  for (final point in (points as List?) ?? const [])
    (
      longitude: ((point as Map)['longitude'] as num).toDouble(),
      latitude: (point['latitude'] as num).toDouble(),
    ),
];

DateTime? _moment(Object? text) => text is String ? DateTime.parse(text) : null;

/// The part of `Work` about the account: whether it is open, and which papers end.
class Account {
  Account(this.json)
    : number = json['account'] as int,
      news = json['news'] as String?,
      suspension = json['suspension'] == null
          ? null
          : WorkSuspension.fromJson(json['suspension'] as Map<String, dynamic>),
      warnings = [
        for (final one in json['warnings'] as List) PaperWarning.fromJson(one as Map<String, dynamic>),
      ];

  factory Account.ofWork(Map<String, dynamic> work) => Account({
    for (final part in const ['account', 'news', 'suspension', 'warnings']) part: work[part],
  });

  static final none = Account(const {'account': 0, 'news': null, 'suspension': null, 'warnings': <Object>[]});

  final Map<String, dynamic> json;

  /// Rises with everything that the office or the captain changes.
  final int number;

  /// `back` after a suspension, or `car_busy`. Gone when the work begins.
  final String? news;

  /// Not during a ride: then the server says it afterwards.
  final WorkSuspension? suspension;
  final List<PaperWarning> warnings;
}

/// What an order is called, on its page and on the locked screen.
String orderWord(Texts texts, RideWay way) => switch (way) {
  RideWay.azaz => texts.newOrder,
  RideWay.toAleppo => texts.orderToAleppo,
  RideWay.fromAleppo => texts.orderFromAleppo,
};

/// A ride of another customer that this phone is asked for.
class Offer {
  const Offer(this.json);

  final Map<String, dynamic> json;

  String get id => json['id'] as String;

  /// By the clock of the server.
  DateTime get endsAt => DateTime.parse(json['endsAt'] as String);
  DateTime get sentAt => DateTime.parse(json['sentAt'] as String);
  CarType get type => CarType.of(json['vehicleType']);
  Place get from => Place.fromJson(json['from'] as Map<String, dynamic>);
  Place get to => Place.fromJson(json['to'] as Map<String, dynamic>);

  /// A ride of an hour. It is said before anything else, because few of them come.
  RideWay get way => RideWay.of(json['way']);
  String? get note => json['note'] as String?;
  int get price => json['price'] as int;

  /// What the team pays for the customer. It comes to the balance.
  RideDiscount? get discount => discountIn(json['discount']);

  /// What the captain takes in cash, in its parts.
  Bill get bill => Bill.of(json);
  int get cash => bill.due;
  Commission? get commission => Commission.of(json['commission']);
  int get metres => json['metres'] as int;
  int get minutes => json['minutes'] as int;
  int get metresToPickup => json['metresToPickup'] as int;
  int get minutesToPickup => json['minutesToPickup'] as int;
  int get customerRides => (json['customer'] as Map)['rides'] as int;
  String get name => (json['customer'] as Map)['firstName'] as String;

  /// What captains say of the customer. Null until enough of them have.
  num? get rating => (json['customer'] as Map)['rating'] as num?;
  List<Spot> get line => spotsIn(json['line']);
}

/// A ride as the server shows it to its captain, and as this phone keeps it.
class CaptainRide with WithBill {
  CaptainRide(this.json);

  @override
  final Map<String, dynamic> json;

  String get id => json['id'] as String;
  String get number => json['number'] as String;
  int get version => json['version'] as int;
  RideStage get stage => RideStage.of(json['state']);
  CarType get type => CarType.of(json['vehicleType']);
  Place get from => Place.fromJson(json['from'] as Map<String, dynamic>);
  Place get to => Place.fromJson(json['to'] as Map<String, dynamic>);
  RideWay get way => RideWay.of(json['way']);
  String? get note => json['note'] as String?;

  /// Since the start it holds what the waiting cost (RIDE-22).
  int get price => json['price'] as int;

  /// What the team pays for the customer. It comes to the balance.
  RideDiscount? get discount => discountIn(json['discount']);

  /// What the captain takes in cash.
  int get cash => bill.due;

  /// The same with another bill, worked out here while there is no internet. The server says it again afterwards.
  Map<String, dynamic> _with(Bill next) => {
    'price': next.price + next.waiting,
    ...next.toJson(),
    if (discount case final its?) 'discount': {...its.toJson(), 'used': next.discount, 'cash': next.due},
  };

  /// What the customer gets in for at this moment: then the wait is over, and is paid with the price.
  Map<String, dynamic> _startedAt(DateTime moment) {
    final cost = waitingAt(moment);
    return {
      ..._with(bill.withWaiting(cost)),
      if (json['waiting'] case final Map<String, dynamic> its) 'waiting': {...its, 'amount': cost},
      if (json['priceAlong'] case final List<dynamic> along)
        'priceAlong': [
          for (final point in along.cast<Map<String, dynamic>>())
            {...point, 'price': (point['price'] as int) + cost},
        ],
    };
  }

  /// Later than promised by so much that the customer may cancel for nothing, and that nothing comes when nobody is
  /// there (RIDE-41, RIDE-30). Until the arrival it is about this moment.
  bool isLateAt(DateTime now) => switch ((promisedAt, terms)) {
    (final promised?, final terms?) => (since(RideStage.arrived) ?? now).isAfter(
      promised.add(Duration(minutes: terms.lateMinutes)),
    ),
    _ => false,
  };

  /// Null when nothing is taken because it did not end well, and from a server of before the commission.
  Commission? get commission => Commission.of(json['commission']);
  int get minutes => json['minutes'] as int;
  String get name => (json['customer'] as Map)['firstName'] as String;
  int get customerRides => (json['customer'] as Map)['rides'] as int;
  String? get endedBy => json['endedBy'] as String?;
  String? get stopReason => (json['stop'] as Map?)?['reason'] as String?;
  int? get received => (json['receipt'] as Map?)?['received'] as int?;

  /// What the two write to each other.
  ChatOfRide? get chat => chatOfRide(json['chat']);

  /// Whether the two can call each other inside the app, and the call of now or the last one.
  bool get canCall => json['canCall'] == true;
  Object? get call => json['call'];

  /// Whether the captain has said how it was, and until when they still can.
  bool get isRated => json['myRating'] != null;
  DateTime? get rateUntil => _moment(json['rateUntil']);

  /// «asked», «in_his_car» or «not_in_his_car», when the code that was typed without internet was wrong.
  String? get wrongCode => json['wrongCode'] as String?;
  DateTime? get noShowAt => _moment(json['noShowAt']);

  late final List<Spot> line = spotsIn(json['line']);
  List<Map<String, dynamic>> get turns => (json['turns'] as List? ?? const []).cast<Map<String, dynamic>>();

  /// The way to the customer, and how long all of it takes.
  late final List<Spot> lineToPickup = spotsIn((json['toPickup'] as Map?)?['line']);
  int? get minutesToPickup => (json['toPickup'] as Map?)?['minutes'] as int?;

  /// When this state began. Of two the later one counts: after a withdrawal it may begin again.
  DateTime? since(RideStage stage) => (json['steps'] as List)
      .cast<Map<Object?, Object?>>()
      .where((step) => step['state'] == stage.word)
      .map((step) => DateTime.parse(step['at']! as String))
      .lastOrNull;

  /// The customer got out before the destination, and pays for the way that was driven.
  bool get isStopped => stage == RideStage.inProgress && stopReason == 'customer_wants_out';

  bool get wasDriven => since(RideStage.inProgress) != null;

  /// What a stop here costs, for a phone without internet: the price of the nearest point of the way.
  int stopPrice(Spot? here) {
    if (here == null) return price;
    var best = double.infinity;
    var cost = price;
    for (final point in (json['priceAlong'] as List?) ?? const []) {
      final away = metresBetween(here, spotsIn([point]).single);
      if (away < best) (best, cost) = (away, (point as Map)['price'] as int);
    }
    return min(cost, price);
  }

  CaptainRide but(Map<String, dynamic> changed) => CaptainRide({...json, ...changed});

  /// The open connection sends the way and its prices once. Until it says others, these are them.
  CaptainRide withWayOf(CaptainRide? old) => json['line'] != null || old == null || old.id != id
      ? this
      : but({
          for (final part in const ['line', 'turns', 'priceAlong']) part: old.json[part],
        });
}

/// How far it still is along a way, and how much of the way that is. A captain who drives another street is as far
/// as the nearest point of the way, and the way to there.
({double metres, double share}) restOf(List<Spot> line, Spot? here) {
  final lengths = [for (var i = 1; i < line.length; i += 1) metresBetween(line[i - 1], line[i])];
  final whole = lengths.fold<double>(0, (sum, one) => sum + one);
  if (here == null || whole == 0) {
    final straight = here == null || line.isEmpty ? whole : metresBetween(here, line.last);
    return (metres: straight, share: 1);
  }
  final wide = cos(here.latitude * pi / 180);
  var nearest = double.infinity;
  var rest = whole;
  var after = whole;
  for (final (at, length) in lengths.indexed) {
    after -= length;
    final (a, b) = (line[at], line[at + 1]);
    final (ax, ay) = ((a.longitude - here.longitude) * wide, a.latitude - here.latitude);
    final (dx, dy) = ((b.longitude - a.longitude) * wide, b.latitude - a.latitude);
    final long = dx * dx + dy * dy;
    final part = long == 0 ? 0.0 : (-(ax * dx + ay * dy) / long).clamp(0.0, 1.0);
    final away = metresBetween(here, (
      longitude: a.longitude + (b.longitude - a.longitude) * part,
      latitude: a.latitude + (b.latitude - a.latitude) * part,
    ));
    if (away < nearest) {
      nearest = away;
      rest = after + length * (1 - part);
    }
  }
  final metres = rest + (nearest > 40 ? nearest : 0);
  return (metres: metres, share: metres / whole);
}

/// Something the captain did to a ride. It is written down before it leaves, and goes again with the same key and
/// the same time until the server has answered (INV-11, AC-5).
class Step {
  const Step(this.json);

  factory Step.now({
    required String key,
    required String rideId,
    required String what,
    required Map<String, dynamic> more,
    required ({Spot spot, double accuracy})? at,
    required DateTime happenedAt,
  }) => Step({
    'key': key,
    'rideId': rideId,
    'do': what,
    'body': {
      'place': at == null ? null : {'longitude': at.spot.longitude, 'latitude': at.spot.latitude},
      'accuracy': at?.accuracy,
      'happenedAt': happenedAt.toUtc().toIso8601String(),
      ...more,
    },
  });

  final Map<String, dynamic> json;

  String get key => json['key'] as String;
  String get rideId => json['rideId'] as String;

  /// The last word of its address: `arrive`, `start`, `no-show`, `stop` or `finish`.
  String get what => json['do'] as String;
  Map<String, dynamic> get body => json['body'] as Map<String, dynamic>;
  DateTime get happenedAt => DateTime.parse(body['happenedAt'] as String);

  /// The ride as it is after this step, or null when the step does not follow from how it is now.
  CaptainRide? on(CaptainRide ride, {required Duration ahead, required Duration noShowAfter}) {
    final at = happenedAt.add(ahead);
    CaptainRide to(RideStage stage, Map<String, dynamic> more) => ride.but({
      'state': stage.word,
      'steps': [
        ...ride.json['steps'] as List,
        {'state': stage.word, 'at': at.toUtc().toIso8601String()},
      ],
      ...more,
    });
    switch ((what, ride.stage)) {
      case ('arrive', RideStage.accepted):
        return to(RideStage.arrived, {
          'toPickup': null,
          'noShowAt': at
              .add(ride.terms == null ? noShowAfter : Duration(minutes: ride.terms!.freeMinutes))
              .toUtc()
              .toIso8601String(),
        });
      case ('start', RideStage.arrived):
        return to(RideStage.inProgress, {...ride._startedAt(at), 'noShowAt': null});
      case ('no-show', RideStage.arrived):
        return to(RideStage.noShow, {'endedBy': 'captain'});
      case ('stop', RideStage.inProgress) when body['reason'] == 'car_broken':
        return to(RideStage.cancelled, {
          'endedBy': 'captain',
          ...ride._with(const Bill(price: 0, due: 0)),
          'stop': {'reason': 'car_broken', 'isDisputed': false},
        });
      case ('stop', RideStage.inProgress) when ride.stopReason == null:
        return ride.but({
          // Only the way costs less now. The waiting stays as it was.
          ...ride._with(
            ride.bill.at(
              max(0, (body['shownPrice'] as int) - ride.bill.waiting),
              fixed: ride.discount?.fixed,
            ),
          ),
          'stop': {'reason': 'customer_wants_out', 'isDisputed': false},
        });
      case ('finish', RideStage.inProgress):
        return to(RideStage.completed, {
          'endedBy': 'captain',
          ...ride._with(ride.bill.paidWith(body['received'] as int)),
          'receipt': {'price': ride.price, 'received': body['received'], 'at': at.toUtc().toIso8601String()},
        });
      default:
        return null;
    }
  }
}

/// The point of a way that lies [metres] in front of the car, or its end.
Spot? aheadOn(List<Spot> line, Spot here, double metres) {
  if (line.isEmpty) return null;
  final left = restOf(line, here).metres;
  var rest = 0.0;
  for (var at = line.length - 1; at > 0; at -= 1) {
    rest += metresBetween(line[at - 1], line[at]);
    if (rest > left - metres) return line[at];
  }
  return line.last;
}
