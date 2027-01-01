import 'dart:async';
import 'dart:convert';

import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../cases/case_keeper.dart';
import '../cases/kept_cases.dart';
import '../person_api.dart';

/// What a customer owes captains who were let down, or what customers owe this captain: as the server says it, and
/// what was just done here and may not be in its next message yet (MON-21).
class PenaltyKeeper {
  PenaltyKeeper(this._api, this._kept, this._cases);

  final PersonApi _api;
  final KeptCases _kept;
  final CaseKeeper _cases;

  /// What the server answered about a single one.
  final _answered = <String, RidePenalty>{};
  final _read = <String>{};
  final _reading = <String>{};

  // --- what there is

  /// The oldest first.
  List<RidePenalty> get all => [for (final one in _kept.penalties) _newest(one.id, one)!];

  List<RidePenalty> get open => [
    for (final one in all)
      if (_isIn(one, 'open')) one,
  ];
  List<RidePenalty> get objected => [
    for (final one in all)
      if (_isIn(one, 'objected')) one,
  ];

  /// Decided or over, and not read here yet.
  List<RidePenalty> get news => [
    for (final one in all)
      if (one.isNews && !_read.contains(_newsOf(one))) one,
  ];

  /// What the next order collects.
  int get owed => open.fold(0, (sum, one) => sum + one.amount);

  /// Too many were not paid, and no order is taken before somebody has talked to us (RIDE-42).
  bool get mustTalk => _kept.mustTalk;

  /// The one with this name, as far as the phone knows it, also without internet.
  RidePenalty? one(String id) => _newest(id, _kept.penalties.where((one) => one.id == id).firstOrNull);

  RidePenalty? _newest(String id, RidePenalty? known) {
    final answered = _answered[id];
    if (known == null || answered == null) return known ?? answered;
    return _progress(answered) > _progress(known) ? answered : known;
  }

  /// Whether the captain may still say something about it.
  bool isAsked(RidePenalty one) => switch (one.objection?.asked) {
    final asked? =>
      _isIn(one, 'objected') && !asked.isAnswered && !asked.isOver && asked.until.isAfter(_cases.who.now),
    null => false,
  };

  static bool _isIn(RidePenalty one, String state) => one.state.toJson() == state;
  static String _newsOf(RidePenalty one) =>
      '${one.id} ${one.state.toJson()} ${one.objection?.decision?.toJson()}';
  static int _progress(RidePenalty one) => switch (one.state.toJson()) {
    'open' => one.objection == null ? 0 : 4,
    'objected' => one.objection?.asked == null ? 1 : (one.objection!.asked!.isAnswered ? 3 : 2),
    _ => 5,
  };

  // --- what the server says

  /// Whether something is another one now. Null comes from a server that has none of it.
  bool take(List<RidePenalty>? news, {bool? mustTalk}) {
    if (news == null) return false;
    String wordsOf(List<RidePenalty> all) => jsonEncode([for (final one in all) one.toJson()]);
    final isOther = wordsOf(news) != wordsOf(_kept.penalties) || (mustTalk ?? false) != _kept.mustTalk;
    if (!isOther) return false;
    _kept
      ..penalties = news
      ..mustTalk = mustTalk ?? false;
    unawaited(_kept.keep());
    return true;
  }

  /// One that came with a ride.
  void meet(RidePenalty one) {
    final known = _answered[one.id];
    if (known == null || _progress(one) > _progress(known)) _answered[one.id] = one;
  }

  /// How one stands now. Its page asks when it opens.
  Future<Answer<RidePenalty>> ask(String id) async {
    final answer = _cases.heard(await _api.penalty(id));
    if (answer case Got(:final value)) _learn(value);
    return answer;
  }

  void _learn(RidePenalty news) {
    _answered[news.id] = news;
    _cases.tellIfOn();
  }

  // --- what this person does

  static String objectionTo(String id) => 'objection $id';
  static String reasonFor(String id) => 'reason $id';
  static String answerAbout(String id) => 'answer penalty $id';

  /// Whether it arrived. A second try whose first had arrived finds the objection there.
  Future<bool> object(String id, String words) async {
    final what = objectionTo(id);
    final answer = await _cases.send(what, words, (key) => _api.objectTo(id, words, key: key));
    if (answer case Got(:final value)) {
      _cases.forget([what, reasonFor(id)]);
      _learn(value);
      return true;
    }
    if (answer is Refused<RidePenalty>) await ask(id);
    _cases.tellIfOn();
    return false;
  }

  Future<bool> answer(String id, String words) async {
    final what = answerAbout(id);
    final answer = await _cases.send(what, words, (key) => _api.answerPenalty(id, words, key: key));
    if (answer case Got(:final value)) {
      _cases.forget([what]);
      _learn(value);
      return true;
    }
    if (answer is Refused<RidePenalty>) await ask(id);
    _cases.tellIfOn();
    return false;
  }

  /// How it ended was seen, so the first page says no more about it.
  Future<void> read(String id) async {
    final one = news.where((one) => one.id == id).firstOrNull;
    // The page asks for it each time that it is drawn. One that was refused once is not asked for again.
    if (one == null || !_reading.add(_newsOf(one))) return;
    final answer = _cases.heard(await _api.readPenalty(id, key: const Uuid().v4()));
    if (answer is NotReachable) _reading.remove(_newsOf(one));
    if (answer is! Got<RidePenalty>) return;
    _read.add(_newsOf(one));
    _cases.tellIfOn();
  }
}
