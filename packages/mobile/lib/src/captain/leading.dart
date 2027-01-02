import 'dart:async';
import 'dart:math';

import 'package:clock/clock.dart';

import '../api.dart';
import '../customer/map_scene.dart';
import '../customer/places.dart';
import '../customer/ride.dart' show RideStage;
import 'guide.dart';
import 'way.dart';
import 'way_voice.dart';
import 'work.dart';

/// What the bar over the map says.
sealed class Told {
  const Told();
}

/// A new way is looked for, or has just come.
class NewWay extends Told {
  const NewWay({required this.isThere});
  final bool isThere;
}

/// The phone does not know well enough where it is.
class WeakPlace extends Told {
  const WeakPlace();
}

/// Without a new way, and driving along the saved one in the wrong direction.
class WrongWay extends Told {
  const WrongWay();
}

/// Without a new way: back to the saved one, this far in this direction, in degrees from where the car looks.
class BackToWay extends Told {
  const BackToWay(this.metres, this.turned);
  final double metres;
  final double turned;
}

class NextTurn extends Told {
  const NextTurn(this.turn, this.metres, {this.next, this.landmark, this.isNew = false});
  final WayTurn turn;
  final double metres;

  /// The one that follows at once.
  final WayTurn? next;
  final String? landmark;

  /// The way has just changed, and this turn is too near to wait until that is said.
  final bool isNew;
}

/// No turn is left.
class ToTheEnd extends Told {
  const ToTheEnd(this.metres, {this.beside = 0});
  final double metres;

  /// So far to the right of the end of the way the place itself is, or to its left when it is below 0. A street does
  /// not reach every door.
  final double beside;
}

/// Only the line is known, and no turn of it.
class AlongTheLine extends Told {
  const AlongTheLine(this.metres);
  final double metres;
}

/// So near a turn is «now».
const nowMetres = 45.0;

/// Leads the captain along one leg of a ride: to the customer, then to the destination. The phone does it alone. Only
/// for a new way it asks the server, and without an answer the saved one stays (AC-3 of S-015).
class Leading {
  Leading({
    required this.ask,
    required this.keep,
    required this.places,
    required this.isOffline,
    required this.isWaiting,
    required this.say,
    required this.choice,
    required this.onChanged,
  });

  final Future<Answer<Map<String, dynamic>>> Function(String rideId, Spot here, int? heading) ask;
  final void Function(Map<String, dynamic>? way) keep;
  final PlaceList Function() places;
  final bool Function() isOffline;

  /// Something that the captain did has not arrived at the server yet. It would answer for the leg before this one.
  final bool Function() isWaiting;
  final void Function(List<String> sentence) say;
  final VoiceChoice Function() choice;
  final void Function() onChanged;

  /// Which leg this is. Another destination is another leg.
  String? _leg;
  CaptainRide? _ride;
  Guide? _guide;
  WayTalk? _talk;

  /// The way as the server sent it, when it is not the one of the ride.
  Map<String, dynamic>? _way;

  Guide? get guide => _guide;

  /// The line that is followed.
  List<Spot>? get line => _guide?.way.line;

  Spot? _here;
  bool _isAsking = false;
  DateTime? _askedAt;
  DateTime? _offSince;
  Duration _pause = Duration.zero;

  /// The last question brought no way.
  bool _hasNone = false;
  DateTime? _newAt;
  Timer? _newEnds;
  int _passed = 0;
  bool _hasSaidBack = false;

  /// How long a new way is waited for before the app leads back to the saved one.
  static const _waits = Duration(seconds: 3);
  static const _newFor = Duration(milliseconds: 2600);

  void end() => _newEnds?.cancel();

  static String? _legOf(CaptainRide? ride) {
    final to = switch (ride?.stage) {
      RideStage.accepted => ride!.from.spot,
      RideStage.inProgress when !ride!.isStopped => ride.to.spot,
      _ => null,
    };
    return to == null ? null : '${ride!.id} ${ride.stage.word} ${to.longitude} ${to.latitude}';
  }

  /// The ride as it is now. [kept] is what this phone wrote down before it was closed.
  void follow(CaptainRide? ride, Map<String, dynamic>? kept) {
    final leg = _legOf(ride);
    _ride = ride;
    if (leg != _leg) {
      _leg = leg;
      _guide = null;
      _talk = null;
      _way = null;
      _newAt = null;
      _askedAt = null;
      _offSince = null;
      _pause = Duration.zero;
      _hasNone = false;
      if (leg == null) return kept == null ? null : keep(null);
      final isKept = kept?['leg'] == leg;
      _way = isKept ? kept!['way'] as Map<String, dynamic>? : null;
      final along = isKept ? (kept!['along'] as num?)?.toDouble() : null;
      if (_way case final way?) {
        _begin(_read(way), from: along);
      } else if (ride!.stage == RideStage.inProgress && ride.line.length > 1) {
        _begin(
          Way(line: ride.line, seconds: ride.minutes * 60, turns: ride.turns),
          from: along,
        );
      }
    }
    _askWhenNeeded();
  }

  static Way _read(Map<String, dynamic> way) => Way(
    line: spotsIn(way['line']),
    seconds: way['seconds'] as int,
    turns: (way['turns'] as List).cast<Map<String, dynamic>>(),
  );

  void _begin(Way way, {double? from, bool isNew = false}) {
    if (way.line.length < 2) return;
    final toCustomer = _ride!.stage == RideStage.accepted;
    final guide = _guide = Guide(way, from: from, since: clock.now());
    _talk = WayTalk(
      guide,
      toCustomer: toCustomer,
      typeNear: (turn) => landmarkAt(turn.spot)?.type,
      opening: from != null
          ? null
          : isNew
          ? 'new-way'
          : toCustomer
          ? 'to-customer'
          : 'to-destination',
      isKept: from != null,
    );
    _hasSaidBack = false;
    _passed = 0;
    if (from == null) _write();
  }

  void _write() => keep({'leg': _leg, 'way': _way, 'along': _guide?.along});

  /// The phone found itself.
  void found(Spot spot, double accuracy, DateTime at) {
    if (accuracy <= Guide.guess) _here = spot;
    final guide = _guide;
    if (guide == null) return _askWhenNeeded();
    guide.found(spot, accuracy, at);
    final now = clock.now();
    final passed = guide.nextAt(now);
    if (passed != _passed) {
      _passed = passed;
      _write();
    }
    if (chosenVoice != null) {
      if (_talk?.next(now, choice()) case final words?) _speak(words);
    }
    _askWhenNeeded();
  }

  void _speak(List<String> words) {
    if (chosenVoice != null && choice() != VoiceChoice.none) say(words);
  }

  void _askWhenNeeded() {
    final now = clock.now();
    final guide = _guide;
    final (ride, here) = (_ride, _here);
    final isOff = guide?.courseAt(now) == Course.off;
    if (!isOff) {
      _offSince = null;
      _hasNone = false;
    }
    if (_leg == null || ride == null) return;
    if (guide != null && !isOff) return;
    if (isOff) _offSince ??= now;
    if (isOff && !_hasSaidBack && _isBack(now)) {
      _hasSaidBack = true;
      _speak(['back-to-way']);
    }
    if (here == null || _isAsking || isOffline() || isWaiting()) return;
    if (_askedAt != null && now.difference(_askedAt!) < _pause) return;
    unawaited(_askWay(ride.id, here));
  }

  Future<void> _askWay(String rideId, Spot here) async {
    final (leg, asker) = (_leg, _guide);
    _isAsking = true;
    _askedAt = clock.now();
    final answer = await ask(rideId, here, asker?.heading?.round().remainder(360).toHeading());
    _isAsking = false;
    if (leg != _leg || asker != _guide) return onChanged();
    switch (answer) {
      case Got(:final value) when spotsIn(value['line']).length > 1:
        // Whoever is back on the way meanwhile stays there.
        if (asker != null && asker.courseAt(clock.now()) != Course.off) break;
        _way = value;
        _offSince = null;
        _hasNone = false;
        _pause = const Duration(seconds: 3);
        _begin(_read(value), isNew: asker != null);
        if (_here case final now?) _guide!.found(now, 0, clock.now());
        if (asker != null) {
          _newAt = clock.now();
          _newEnds?.cancel();
          _newEnds = Timer(_newFor + const Duration(milliseconds: 20), onChanged);
        }
      case Refused():
        _hasNone = true;
        _pause = const Duration(seconds: 20);
      default:
        _hasNone = true;
        _pause = const Duration(seconds: 3);
    }
    onChanged();
  }

  bool _isBack(DateTime now) =>
      isOffline() || _hasNone && !_isAsking || now.difference(_offSince ?? now) >= _waits;

  /// The approved place beside a turn.
  Place? landmarkAt(Spot spot) => switch (places().near(spot)) {
    (:final place, door: _, isThere: true) => Place.landmark(place),
    _ => null,
  };

  Told? get told {
    final now = clock.now();
    final guide = _guide;
    if (_leg == null) return null;
    if (guide == null) {
      final line = _ride!.lineToPickup;
      return line.length < 2 ? null : AlongTheLine(restOf(line, _here).metres);
    }
    final course = guide.courseAt(now);
    if (course == Course.weak) return const WeakPlace();
    if (course == Course.off) {
      if (!_isBack(now)) return const NewWay(isThere: false);
      if (guide.isAgainst) return const WrongWay();
      // To where the way goes on, and not to the corner at which the car has left it: that one lies behind.
      final (spot, left) = (guide.spot!, guide.along ?? 0);
      final near = guide.way.nearest(spot, from: left);
      final (:along, :away) = guide.way.nearest(spot, from: left + near.away);
      return BackToWay(away, bearingOf(spot, guide.way.spotAt(along)) - (guide.heading ?? 0));
    }
    final isNew = _newAt != null && now.difference(_newAt!) < _newFor;
    final Way(:turns, :length, :hasTurns) = guide.way;
    final along = guide.alongAt(now);
    final near = turns.elementAtOrNull(guide.nextAt(now));
    if (isNew && (near == null || near.at - along > 150)) return const NewWay(isThere: true);
    if (!hasTurns) return AlongTheLine(length - along);
    final index = guide.nextAt(now);
    final turn = turns.elementAtOrNull(index);
    if (turn == null) return ToTheEnd(length - along, beside: _besideTheEnd(guide.way));
    final next = turns.elementAtOrNull(index + 1);
    return NextTurn(
      turn,
      max(0, turn.at - along),
      next: next != null && next.at - turn.until < 120 ? next : null,
      landmark: landmarkAt(turn.spot)?.name,
      isNew: isNew,
    );
  }

  double _besideTheEnd(Way way) {
    final goal = _ride!.stage == RideStage.accepted ? _ride!.from.spot : _ride!.to.spot;
    final end = way.spotAt(way.length);
    final turned = (bearingOf(end, goal) - way.bearingAt(way.length)) * pi / 180;
    return metresBetween(end, goal) * sin(turned);
  }

  /// How far it still is and how long that takes, along the way that is followed.
  ({double metres, int minutes})? get rest {
    final guide = _guide;
    if (guide?.along == null) return null;
    final now = clock.now();
    final left = guide!.way.length - guide.alongAt(now);
    final metres = left + (guide.courseAt(now) == Course.off ? guide.away : 0);
    final share = guide.way.length == 0 ? 0 : metres / guide.way.length;
    return (metres: metres, minutes: (guide.way.seconds * share / 60).ceil().clamp(1, 24 * 60));
  }
}

extension on int {
  int toHeading() => this < 0 ? this + 360 : this;
}
