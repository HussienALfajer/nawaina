import 'dart:math';

import '../customer/map_scene.dart';
import '../customer/places.dart' show metresBetween;

/// What a captain does at a turn, with its sign.
enum TurnKind {
  right,
  left,
  slightRight,
  slightLeft,
  forkRight,
  forkLeft,
  uTurn,
  roundabout;

  /// From the words of OSRM: https://project-osrm.org/docs/v6.0.0/api/#stepmaneuver-object. Null where nobody has to
  /// do anything: the road only gets another name, or goes on straight.
  static TurnKind? of(String type, String? modifier) {
    final isRight = modifier?.endsWith('right') ?? false;
    final isLeft = modifier?.endsWith('left') ?? false;
    return switch (type) {
      'depart' || 'arrive' || 'new name' || 'notification' || 'exit roundabout' || 'exit rotary' => null,
      'roundabout' || 'rotary' => roundabout,
      'fork' || 'off ramp' when isRight => forkRight,
      'fork' || 'off ramp' when isLeft => forkLeft,
      _ when modifier == 'uturn' => uTurn,
      _ when modifier == 'slight right' => slightRight,
      _ when modifier == 'slight left' => slightLeft,
      _ when isRight => right,
      _ when isLeft => left,
      _ => null,
    };
  }
}

/// One turn on a way. It is over behind [until]: a roundabout only where the car leaves it.
class WayTurn {
  const WayTurn({
    required this.kind,
    required this.at,
    required this.until,
    required this.spot,
    this.exit,
    this.leaves,
  });

  final TurnKind kind;

  /// In metres from the start of the way.
  final double at;
  final double until;
  final Spot spot;
  final int? exit;

  /// Where the exit of a roundabout leads, in degrees to the right of straight on. Null where nobody knows it.
  final double? leaves;
}

/// The point of a way that is nearest to a place.
typedef OnWay = ({double along, double away});

/// Degrees from north, in the direction of the hand of a clock.
double bearingOf(Spot from, Spot to) =>
    atan2((to.longitude - from.longitude) * cos(from.latitude * pi / 180), to.latitude - from.latitude) *
    180 /
    pi;

/// By how many degrees two directions differ, from 0 to 180.
double turnedBy(double one, double other) => (((one - other + 540) % 360) - 180).abs();

Spot between(Spot a, Spot b, double part) => (
  longitude: a.longitude + (b.longitude - a.longitude) * part,
  latitude: a.latitude + (b.latitude - a.latitude) * part,
);

/// A way with its turns, measured from its start. It does not change; a new way is another one.
class Way {
  Way({required this.line, required this.seconds, List<Map<String, dynamic>> turns = const []})
    : _along = _lengthsOf(line) {
    _readTurns(turns);
  }

  final List<Spot> line;

  /// How long the whole of it takes.
  final int seconds;
  final List<double> _along;
  final turns = <WayTurn>[];

  /// Somebody told us where to turn. Without it there is only the line.
  bool hasTurns = false;

  double get length => _along.last;

  static List<double> _lengthsOf(List<Spot> line) {
    final along = <double>[0];
    for (var i = 1; i < line.length; i += 1) {
      along.add(along.last + metresBetween(line[i - 1], line[i]));
    }
    return along;
  }

  void _readTurns(List<Map<String, dynamic>> steps) {
    hasTurns = steps.isNotEmpty;
    final whole = steps.fold<num>(0, (sum, step) => sum + (step['metres'] as num));
    final places = <double>[];
    var passed = 0.0;
    var from = 0;
    for (final step in steps) {
      final at = step['at'] as Map;
      final spot = (
        longitude: (at['longitude'] as num).toDouble(),
        latitude: (at['latitude'] as num).toDouble(),
      );
      // A way may cross itself. Then the metres say which of two points is meant.
      final expected = whole == 0 ? 0.0 : passed / whole * length;
      var best = double.infinity;
      var index = from;
      for (var i = from; i < line.length; i += 1) {
        final cost = metresBetween(line[i], spot) * 20 + (_along[i] - expected).abs();
        if (cost < best) (best, index) = (cost, i);
      }
      from = index;
      places.add(_along[index]);
      passed += step['metres'] as num;
    }
    for (final (index, step) in steps.indexed) {
      final kind = TurnKind.of(step['type'] as String, step['modifier'] as String?);
      if (kind == null) continue;
      final next = steps.elementAtOrNull(index + 1);
      final leaves = kind == TurnKind.roundabout && (next?['type'] as String? ?? '').startsWith('exit ');
      turns.add(
        WayTurn(
          kind: kind,
          at: places[index],
          until: leaves ? places[index + 1] : places[index],
          spot: spotAt(places[index]),
          exit: step['exit'] as int?,
          leaves: leaves ? bearingAt(places[index + 1] + 14) - bearingAt(places[index] - 14) : null,
        ),
      );
    }
  }

  /// The piece of the line on which this metre lies: its first point.
  int _pieceAt(double metres) {
    var (low, high) = (0, max(0, line.length - 2));
    while (low < high) {
      final middle = (low + high + 1) ~/ 2;
      if (_along[middle] <= metres) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return low;
  }

  Spot spotAt(double metres) {
    if (line.length < 2) return line.first;
    final at = _pieceAt(metres);
    final long = _along[at + 1] - _along[at];
    return between(line[at], line[at + 1], long == 0 ? 0 : ((metres - _along[at]) / long).clamp(0.0, 1.0));
  }

  /// Where the street leads there. Over a few metres, because a line has corners and a car has none.
  double bearingAt(double metres, {double over = 12}) =>
      bearingOf(spotAt(max(0, min(metres, length - over))), spotAt(min(length, metres + over)));

  /// The line between two of its metres.
  List<Spot> part(double from, double to) {
    if (line.length < 2 || to <= from) return const [];
    return [
      spotAt(from),
      for (final (index, metres) in _along.indexed)
        if (metres > from && metres < to) line[index],
      spotAt(to),
    ];
  }

  /// The nearest point between two of its metres, or on all of it.
  OnWay nearest(Spot spot, {double from = 0, double? to}) {
    final end = min(length, to ?? length);
    final start = min(max(0.0, from), end);
    var best = (along: start, away: metresBetween(spot, spotAt(start)));
    if (line.length < 2) return best;
    final wide = cos(spot.latitude * pi / 180);
    for (var i = _pieceAt(start); i < line.length - 1 && _along[i] <= end; i += 1) {
      final (a, b) = (line[i], line[i + 1]);
      final long = _along[i + 1] - _along[i];
      if (long == 0) continue;
      final (ax, ay) = ((a.longitude - spot.longitude) * wide, a.latitude - spot.latitude);
      final (dx, dy) = ((b.longitude - a.longitude) * wide, b.latitude - a.latitude);
      final part = (-(ax * dx + ay * dy) / (dx * dx + dy * dy))
          .clamp(
            max(0.0, (start - _along[i]) / long),
            max(max(0.0, (start - _along[i]) / long), min(1.0, (end - _along[i]) / long)),
          )
          .toDouble();
      final away = metresBetween(spot, between(a, b, part));
      if (away < best.away) best = (along: _along[i] + long * part, away: away);
    }
    return best;
  }
}
