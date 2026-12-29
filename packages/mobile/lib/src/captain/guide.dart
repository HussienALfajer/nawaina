import 'dart:math';

import '../customer/map_scene.dart';
import '../customer/places.dart' show metresBetween;
import 'way.dart';

/// How well a car follows its way.
enum Course {
  /// It is on the way, and the next turn is right.
  on,

  /// The phone does not know well enough where it is. No turn is said, because it could be the wrong one.
  weak,

  /// It drives another street, or the wrong way along this one.
  off,
}

/// Follows one [way] with every place that the phone finds. It knows no page, no network and no clock but the times
/// it is given, so that a recorded drive tests it.
class Guide {
  Guide(this.way, {double? from, required DateTime since})
    : _along = from,
      _lastGood = since,
      _isKept = from != null;

  final Way way;

  /// A place that is less exact is a guess.
  static const guess = 30.0;

  /// So long a guess, or nothing at all, changes nothing. A phone looks once a second.
  static const _patience = Duration(seconds: 5);

  /// Further away from the way than this it is another street.
  static const offAfter = 50.0;

  /// Whoever comes back to the way is this near to it.
  static const _back = 25.0;
  static const _againstMetres = 30.0;

  double? _along;
  DateTime _lastGood;
  final bool _isKept;

  /// Until it has been on the way once: a way that begins on the street before a yard is not left by whoever still
  /// stands in the yard.
  bool _hasJoined = false;

  /// Where a car that has not been on the way yet was nearest to it.
  ({Spot spot, double away})? _nearest;

  Spot? _spot;
  DateTime? _at;
  double _speed = 0;
  final _recent = <({DateTime at, Spot spot, double? along})>[];

  /// Where the car was when its direction was read the last time.
  Spot? _from;
  double? _heading;
  double _against = 0;
  int _offs = 0;
  bool _isOff = false;
  double _away = 0;
  OnWay? _rejoins;

  /// In metres a second.
  double get speed => _speed;

  /// The direction in which the car drives, in degrees from north. Null while nobody knows it.
  double? get heading => _heading;

  /// The last good place of the car.
  Spot? get spot => _spot;

  /// It drives along the way, but in the wrong direction.
  bool get isAgainst => _isOff && _against >= _againstMetres && _away <= offAfter;

  /// How far it is from the way.
  double get away => _away;

  /// How far along the way it was when it was found last. Null before that.
  double? get along => _along;

  Course courseAt(DateTime now) {
    if (now.difference(_lastGood) > _patience) return Course.weak;
    return _isOff ? Course.off : Course.on;
  }

  /// How far along the car is by now: it has gone on since it was found.
  double alongAt(DateTime now) {
    final (along, at) = (_along, _at);
    if (along == null || at == null || _isOff) return along ?? 0;
    final passed = (now.difference(at).inMilliseconds / 1000).clamp(0.0, 1.5);
    return min(way.length, along + _speed * passed);
  }

  /// The next turn that has not been passed. The instruction changes shortly before the junction, never behind it: at
  /// more speed earlier.
  int nextAt(DateTime now) {
    final along = alongAt(now);
    final ahead = _speed < 1 ? -3.0 : (_speed * 1.2).clamp(6.0, 12.0);
    var before = double.negativeInfinity;
    for (final (index, turn) in way.turns.indexed) {
      // Of two turns close together the second is shown as well, until the car is there, and not left out with the first.
      if (turn.until > along + min(ahead, max(0, turn.until - before - 8))) return index;
      before = turn.until;
    }
    return way.turns.length;
  }

  void found(Spot spot, double accuracy, DateTime at) {
    if (accuracy > guess) return;
    if (_at != null && !at.isAfter(_at!)) return;
    final seconds = _at == null ? 0.0 : at.difference(_at!).inMilliseconds / 1000;
    final silent = at.difference(_lastGood).inMilliseconds / 1000;
    _lastGood = at;
    _read(spot, seconds);
    _spot = spot;
    _at = at;
    _follow(spot, silent);
    _measure(spot, at);
  }

  /// The direction, from where the car was.
  void _read(Spot spot, double seconds) {
    final before = _spot;
    // Nobody drives faster than 180 km/h: the phone had been wrong before, or is now.
    if (before != null && seconds > 0 && metresBetween(before, spot) / seconds > 50) {
      _recent.clear();
      _from = null;
    }
    final from = _from ??= spot;
    if (metresBetween(from, spot) >= 8) {
      _heading = bearingOf(from, spot);
      _from = spot;
      _turnedHeading = true;
    } else {
      _turnedHeading = false;
    }
  }

  /// The speed, over some seconds: from one second to the next a phone that finds itself a little beside the car would
  /// read half as much again.
  void _measure(Spot spot, DateTime at) {
    _recent
      ..removeWhere((one) => at.difference(one.at) > const Duration(milliseconds: 3500))
      ..add((at: at, spot: spot, along: _isOff ? null : _along));
    final first = _recent.first;
    final seconds = at.difference(first.at).inMilliseconds / 1000;
    if (seconds <= 0) {
      _speed = 0;
      return;
    }
    final (from, to) = (first.along, _recent.last.along);
    final metres = from != null && to != null && to >= from && to - from < 50 * seconds
        ? to - from
        : metresBetween(first.spot, spot);
    _speed = metres / seconds;
    // What a phone that stands finds around itself is no speed.
    if (_speed < 1) _speed = 0;
  }

  bool _turnedHeading = false;

  void _follow(Spot spot, double silent) {
    final before = _along;
    if (before == null || (!_hasJoined && !_isKept)) return _join(spot);

    final far = 60 + max(_speed, 15) * max(1, silent) * 1.3;
    final near = way.nearest(spot, from: before - 40, to: before + far);
    final isJoined = _hasJoined;
    if (near.away <= guess) {
      _hasJoined = true;
      _rejoins = null;
      _goOn(near, before);
      return;
    }
    // Somewhere else on the way: back after a short cut, or after minutes without a place.
    final other = way.nearest(spot);
    if (other.away <= _back && _agrees(other)) {
      final isNear = other.along > before && other.along - before < 250;
      final again = _rejoins != null && (other.along - _rejoins!.along).abs() < 60 + _speed * 3;
      if (isNear || again || !isJoined) {
        _hasJoined = true;
        _rejoins = null;
        _set(other);
        return;
      }
      _rejoins = other;
    } else {
      _rejoins = null;
    }
    if (near.away <= offAfter && other.away <= offAfter) {
      _goOn(near, before);
      return;
    }
    _leave(min(near.away, other.away));
  }

  /// A way on which the car has not been yet: from wherever it stands. Whoever drives on without coming nearer is on
  /// another street, for example after the customer has chosen another destination.
  void _join(Spot spot) {
    final near = way.nearest(spot);
    if (near.away <= guess) {
      _hasJoined = true;
      _set(near);
      return;
    }
    final nearest = _nearest;
    if (nearest == null || near.away < nearest.away - 10) _nearest = (spot: spot, away: near.away);
    final passed = metresBetween(_nearest!.spot, spot);
    if (near.away <= offAfter || !_isOff && passed < offAfter) {
      _set(near);
      _away = near.away;
    } else {
      _along = near.along;
      _leave(near.away);
    }
  }

  bool _agrees(OnWay on) =>
      _heading == null || _speed < 2 || turnedBy(_heading!, way.bearingAt(on.along)) < 100;

  void _goOn(OnWay near, double before) {
    // The wrong way along it: read from the direction, because the nearest point alone only goes back.
    final isAgainst = _turnedHeading && _speed >= 2 && turnedBy(_heading!, way.bearingAt(near.along)) > 120;
    if (isAgainst) {
      _against += max(8, (before - near.along).abs());
      if (_against >= _againstMetres) return _leave(near.away, isSure: true);
      return;
    }
    if (_turnedHeading) _against = 0;
    if (_isOff && _against > 0) return;
    // What the phone finds beside itself does not turn the metres back.
    final along = near.along < before && before - near.along < 15 ? before : near.along;
    _set((along: along, away: near.away));
  }

  void _set(OnWay on) {
    _along = on.along;
    _away = on.away;
    _isOff = false;
    _offs = 0;
    _against = 0;
  }

  /// One place alone may be wrong. The second one is not.
  void _leave(double away, {bool isSure = false}) {
    _away = away;
    _offs += 1;
    if (isSure || _offs >= 2) _isOff = true;
  }
}
