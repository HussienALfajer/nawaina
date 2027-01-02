import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../penalties/bill.dart';
import '../writing/ride_talk.dart' show ChatOfRide, chatOfRide;
import 'map_scene.dart';
import 'places.dart';

enum CarType {
  taxi,
  private;

  /// A type of car that this app does not know looks like the taxi.
  static CarType of(Object? name) => name == 'private' ? private : taxi;
}

/// The two ends of the one road that we sell beside the rides inside Azaz.
enum CitySide { azaz, aleppo }

enum RideWay {
  azaz,
  toAleppo,
  fromAleppo;

  /// Of a server from before the road, or a way that this app does not know, it is a ride inside Azaz.
  static RideWay of(Object? word) => switch (word) {
    'to_aleppo' => toAleppo,
    'from_aleppo' => fromAleppo,
    _ => azaz,
  };
}

/// What a price between Azaz and Aleppo is made of. Amounts in minor units.
typedef RoadPrice = ({String point, int pointPrice, int furtherMetres, int furtherPrice});

enum RideStage {
  searching('searching'),
  accepted('accepted'),
  arrived('arrived'),
  inProgress('in_progress'),
  completed('completed'),
  noCar('no_car'),
  noShow('no_show'),
  cancelled('cancelled');

  const RideStage(this.word);
  final String word;

  static RideStage of(Object? word) =>
      values.firstWhere((stage) => stage.word == word, orElse: () => cancelled);

  bool get isOn => index <= inProgress.index;
  bool get hasCaptain => this == accepted || this == arrived || this == inProgress;
}

List<Spot> _line(Object? points) => [
  for (final point in (points as List?) ?? const [])
    (
      longitude: ((point as Map)['longitude'] as num).toDouble(),
      latitude: (point['latitude'] as num).toDouble(),
    ),
];

RideDiscount? discountIn(Object? json) =>
    json == null ? null : RideDiscount.fromJson(json as Map<String, dynamic>);

/// A price that the server holds for a few minutes, with the way it is for.
class HeldPrice {
  HeldPrice._(
    this.id,
    this.type,
    this.from,
    this.to,
    this.bill,
    this.terms,
    this.discount,
    this.metres,
    this.minutes,
    this.line,
    this.endsAt,
    this.road,
    this.way,
  );

  factory HeldPrice.of(Quote quote) => HeldPrice._(
    quote.id,
    CarType.of(quote.vehicleType.toJson()),
    Place.of(quote.from),
    Place.of(quote.to),
    Bill.of(quote.toJson()),
    quote.terms == null ? null : RideTerms.fromJson(quote.terms!.toJson()),
    discountIn(quote.toJson()['discount']),
    quote.metres,
    quote.minutes,
    _line(quote.toJson()['line']),
    quote.endsAt,
    switch (quote.toJson()['aleppo']) {
      {
        'point': final String point,
        'pointPrice': final int pointPrice,
        'furtherMetres': final int furtherMetres,
        'furtherPrice': final int furtherPrice,
      } =>
        (point: point, pointPrice: pointPrice, furtherMetres: furtherMetres, furtherPrice: furtherPrice),
      _ => null,
    },
    RideWay.of(quote.toJson()['way']),
  );

  final String id;
  final CarType type;
  final Place from;
  final Place to;

  /// What is paid in the car, in its parts.
  final Bill bill;

  /// What else may change it. Null from a server that has none.
  final RideTerms? terms;

  /// In minor units.
  int get price => bill.price;

  /// What the customer has with us and pays less because of it.
  final RideDiscount? discount;

  /// What is paid in the car.
  int get cash => bill.due;
  final int metres;
  final int minutes;
  final List<Spot> line;

  /// By the clock of the server.
  final DateTime endsAt;

  /// Null for a ride inside Azaz.
  final RoadPrice? road;
  final RideWay way;
}

typedef RideCaptain = ({
  String firstName,
  String model,
  String colour,
  String plate,
  bool hasPhoto,
  Spot? position,
  DateTime? positionAt,
  int? minutes,
  List<Spot> line,

  /// Null until enough customers have said something.
  num? rating,
});

/// Why a cancellation costs nothing.
enum FreeBecause { justAccepted, late, notNearer }

/// A ride as the server shows it to its customer, and as this phone keeps it.
class CustomerRide with WithBill {
  const CustomerRide(this.json);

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
  int get price => json['price'] as int;
  RideDiscount? get discount => discountIn(json['discount']);

  /// What is paid in the car, with everything.
  int get cash => bill.due;
  String get quoteId => json['quoteId'] as String;
  DateTime get now => DateTime.parse(json['now'] as String);
  DateTime? get searchEndsAt => switch (json['searchEndsAt']) {
    final String moment => DateTime.parse(moment),
    _ => null,
  };

  /// How long captains are looked for, from the last time that it began.
  Duration? get searchLasts => switch ((cameTo(RideStage.searching), searchEndsAt)) {
    (final from?, final to?) => to.difference(from),
    _ => null,
  };
  String? get endedBy => json['endedBy'] as String?;
  String? get code => json['code'] as String?;

  /// Whoever has it follows the ride. Null: nobody does.
  String? get shareUrl => json['shareUrl'] as String?;

  /// What the two write to each other. Null without a captain.
  ChatOfRide? get chat => chatOfRide(json['chat']);

  /// Whether the two can call each other inside the app, and the call of now or the last one.
  bool get canCall => json['canCall'] == true;
  Object? get call => json['call'];

  /// Whether the customer has said how it was, and until when they still can.
  bool get isRated => json['myRating'] != null;
  DateTime? get rateUntil => switch (json['rateUntil']) {
    final String moment => DateTime.parse(moment),
    _ => null,
  };
  bool get asksWhetherInHisCar => json['question'] == 'in_his_car';

  /// Why it ended before the destination, and whether the customer said that this is wrong.
  /// On the road to Aleppo we ask them (D-098).
  ({String reason, bool isDisputed, bool isAsked, int? agreedPrice})? get stop => switch (json['stop']) {
    {'reason': final String reason, 'isDisputed': final bool isDisputed} => (
      reason: reason,
      isDisputed: isDisputed,
      isAsked: (json['stop'] as Map)['isAsked'] == true,
      agreedPrice: (json['stop'] as Map)['agreedPrice'] as int?,
    ),
    _ => null,
  };

  /// How long the captain stood there before the ride ended.
  Duration get waited {
    final (from, to) = (cameTo(RideStage.arrived), cameTo(RideStage.noShow));
    return from == null || to == null ? Duration.zero : to.difference(from);
  }

  /// When the ride came to this stage, the last time.
  DateTime? cameTo(RideStage stage) => (json['steps'] as List)
      .cast<Map<Object?, Object?>>()
      .where((step) => step['state'] == stage.word)
      .map((step) => DateTime.parse(step['at']! as String))
      .lastOrNull;

  /// From the acceptance to the start. Null from a server that names no costs.
  RideCancelling? get cancelling => switch (json['cancelling']) {
    final Map<String, dynamic> its => RideCancelling.fromJson(its),
    _ => null,
  };

  /// What cancelling costs at this moment, and why it is free. The two times go on without another word of the server,
  /// so that no page says «free» when it is not (RIDE-41). Whether the car came nearer only the server knows.
  ({int costs, FreeBecause? why}) costOfCancelling(DateTime now) {
    final its = cancelling;
    if (its == null) return (costs: 0, why: null);
    if (now.isBefore(its.freeUntil)) return (costs: 0, why: FreeBecause.justAccepted);
    if (isTooLate(now) || cameLate) return (costs: 0, why: FreeBecause.late);
    return switch (its.why?.toJson()) {
      'not_nearer' => (costs: 0, why: FreeBecause.notNearer),
      null || 'just_accepted' || 'late' => (costs: its.penalty, why: null),
      _ => (costs: 0, why: null),
    };
  }

  /// The car stands there, and it came so late that nobody owes anything for this ride.
  bool get cameLate => cancelling?.lateFrom == null && cancelling?.why?.toJson() == 'late';

  /// The captain is later than promised by more than what is usual.
  bool isTooLate(DateTime now) => !(cancelling?.lateFrom?.isAfter(now) ?? true);

  ({int price, int received, DateTime at})? get receipt => switch (json['receipt']) {
    {'price': final int price, 'received': final int received, 'at': final String at} => (
      price: price,
      received: received,
      at: DateTime.parse(at),
    ),
    _ => null,
  };

  /// The open connection sends the way once. Until it says another one, this is the way.
  CustomerRide withWayOf(CustomerRide? old) {
    final captain = json['captain'] as Map<String, dynamic>?;
    final before = old?.json['captain'] as Map<String, dynamic>?;
    final isSame =
        captain != null &&
        captain['line'] == null &&
        before?['line'] != null &&
        old!.id == id &&
        old.stage == stage &&
        old.quoteId == quoteId &&
        before!['plate'] == captain['plate'];
    return isSame
        ? CustomerRide({
            ...json,
            'captain': {...captain, 'line': before['line']},
          })
        : this;
  }

  RideCaptain? get captain {
    final captain = json['captain'] as Map<String, dynamic>?;
    if (captain == null) return null;
    final position = captain['position'] as Map<String, dynamic>?;
    final at = captain['positionAt'] as String?;
    return (
      firstName: captain['firstName'] as String,
      model: captain['model'] as String,
      colour: captain['colour'] as String,
      plate: captain['plate'] as String,
      hasPhoto: captain['hasPhoto'] as bool,
      position: position == null ? null : _line([position]).single,
      positionAt: at == null ? null : DateTime.parse(at),
      minutes: captain['minutes'] as int?,
      line: _line(captain['line']),
      rating: captain['rating'] as num?,
    );
  }

  bool _passed(RideStage stage) =>
      (json['steps'] as List).any((step) => (step as Map)['state'] == stage.word);

  /// The customer cancelled it, before the ride began.
  bool get wasGivenUp =>
      stage == RideStage.cancelled && endedBy == 'customer' && !_passed(RideStage.inProgress);

  /// A captain had accepted before this search began.
  bool get wasWithdrawn => stage == RideStage.searching && _passed(RideStage.accepted);
}

/// The present ride of the customer, by the clock of the server.
class Present {
  const Present(
    this.now,
    this.ride, {
    this.cases,
    this.discount,
    this.suspension,
    this.penalties,
    this.mustTalk,
  });

  Present.of(CurrentRide current)
    : this(
        current.now,
        current.ride == null ? null : CustomerRide(current.ride!.toJson()),
        cases: current.cases,
        discount: current.discount,
        suspension: current.suspension,
        penalties: current.penalties,
        mustTalk: current.mustTalk,
      );

  final DateTime now;
  final CustomerRide? ride;

  /// Complaints and forgotten things, and what is taken off the next ride. Null from a server that has none.
  final Cases? cases;
  final int? discount;

  /// Only while this customer cannot order.
  final CustomerSuspension? suspension;

  /// What they owe captains who were let down, and whether they have to talk to us first.
  final List<RidePenalty>? penalties;
  final bool? mustTalk;
}
