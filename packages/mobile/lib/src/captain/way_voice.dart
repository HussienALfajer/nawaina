import 'dart:math';

import 'guide.dart';
import 'way.dart';

/// Recorded sentences for the way, one file for each part of a sentence.
class WayVoice {
  const WayVoice({required this.folder, required this.parts});

  /// Below the assets of this package.
  final String folder;

  /// The names of the files that are there, without their ending: `in-200`, `in-100`, `now`, a turn such as `right`
  /// or `roundabout-2`, the one behind it as `then-right`, `near-mosque`, `go-on`, `to-customer`, `to-destination`,
  /// `at-customer`, `at-destination`, `new-way`, `back-to-way` and `try`.
  final Set<String> parts;

  /// The files of a sentence, without what nobody recorded.
  List<String> filesOf(List<String> sentence) => [
    for (final part in sentence)
      if (parts.contains(part)) 'packages/nawaina_mobile/$folder/$part.m4a',
  ];
}

/// The owner has chosen none yet (D-053). Without one nothing speaks, and no page speaks of it.
WayVoice? chosenVoice;

enum VoiceChoice { all, atTurn, none }

/// The file that says this turn.
String partOf(WayTurn turn) => switch (turn.kind) {
  TurnKind.right => 'right',
  TurnKind.left => 'left',
  TurnKind.slightRight => 'slight-right',
  TurnKind.slightLeft => 'slight-left',
  TurnKind.forkRight => 'fork-right',
  TurnKind.forkLeft => 'fork-left',
  TurnKind.uTurn => 'u-turn',
  TurnKind.roundabout => turn.exit == null ? 'roundabout' : 'roundabout-${turn.exit}',
};

/// When to say what along one way, every sentence once (F041).
class WayTalk {
  WayTalk(
    this.guide, {
    required this.toCustomer,
    required this.typeNear,
    required this._opening,
    bool isKept = false,
  }) : _was = isKept ? null : double.negativeInfinity;

  final Guide guide;
  final bool toCustomer;

  /// The type of the landmark beside a turn.
  final String? Function(WayTurn turn) typeNear;

  String? _opening;

  /// How far along everything is said. Null for a way that goes on after the app was closed.
  double? _was;

  /// Both turns are said in one sentence when the second follows this soon.
  static const _joined = 75.0;

  late final List<({double from, List<String> parts, bool isBefore})> _plan = _planned();

  List<({double from, List<String> parts, bool isBefore})> _planned() {
    final Way(:turns, :length) = guide.way;
    final all = <({double from, List<String> parts, bool isBefore})>[];
    var isSaid = false;
    for (final (index, turn) in turns.indexed) {
      final before = index == 0 ? 0.0 : turns[index - 1].until;
      final gap = turn.at - before;
      final next = turns.elementAtOrNull(index + 1);
      if (isSaid) {
        isSaid = false;
        continue;
      }
      isSaid = next != null && next.at - turn.until < _joined;
      final type = typeNear(turn);
      final part = partOf(turn);
      if (gap > 620) all.add((from: before + 45, parts: ['go-on'], isBefore: true));
      if (gap > 265) {
        all.add((
          from: turn.at - 205,
          parts: ['in-200', part, if (type != null) 'near-$type'],
          isBefore: true,
        ));
      } else if (gap > 165) {
        all.add((
          from: turn.at - 108,
          parts: ['in-100', part, if (type != null) 'near-$type'],
          isBefore: true,
        ));
      }
      all.add((from: turn.at, parts: ['now', part, if (isSaid) 'then-${partOf(next)}'], isBefore: false));
    }
    final last = turns.isEmpty ? 0.0 : turns.last.until;
    if (length - last > 620) all.add((from: last + 45, parts: ['go-on'], isBefore: true));
    all.add((
      from: length - min(95, (length - last) * .6),
      parts: [if (toCustomer) 'at-customer' else 'at-destination'],
      isBefore: false,
    ));
    return all;
  }

  /// What has to be said now, or null. Of two at once only the newer one.
  List<String>? next(DateTime now, VoiceChoice choice) {
    if (guide.courseAt(now) != Course.on || guide.along == null) return null;
    if (_opening case final opening?) {
      _opening = null;
      return [opening];
    }
    final along = guide.alongAt(now);
    // At more speed earlier, so that there is time to listen.
    final lead = (guide.speed * 3).clamp(36.0, 70.0);
    double placeOf(({double from, List<String> parts, bool isBefore}) one) =>
        one.parts.first == 'now' ? one.from - lead : one.from;
    var was = _was ?? along;
    // After a gap what lies far behind says nothing any more.
    if (was.isFinite && along - was > 150) was = along - 30;
    if (along <= was) return null;
    List<String>? words;
    for (final one in _plan) {
      final at = placeOf(one);
      if (at <= was || at > along || _said.contains(one.from)) continue;
      // Behind its junction a turn would be the wrong one.
      if (one.parts.first == 'now' && one.from < along - 5) continue;
      words = choice == VoiceChoice.none || choice == VoiceChoice.atTurn && one.isBefore ? words : one.parts;
      if (one.parts.first == 'now') _said.add(one.from);
    }
    _was = along;
    return words;
  }

  final _said = <double>{};
}
