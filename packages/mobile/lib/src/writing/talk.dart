import 'dart:async';
import 'dart:collection';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../person_api.dart';
import 'kept_writing.dart';

/// A message as a page shows it.
class Said {
  const Said({
    required this.isMine,
    required this.text,
    required this.at,
    this.number,
    this.from,
    this.unsent,
    this.sentAs,
  });

  /// Null as long as the server has not counted it.
  final int? number;
  final bool isMine;
  final String text;
  final DateTime at;

  /// The first name of whoever answered for the team.
  final String? from;

  /// What was written here and has not arrived.
  final Unsent? unsent;

  /// The key it was sent with from here, so that a page knows it for the same one when the server has counted it.
  final String? sentAs;

  String get key => unsent?.key ?? sentAs ?? '$number';
}

/// A part of a conversation as the server gives it, after the number that was asked for.
typedef Page = ({List<Said> messages, bool hasMore});

/// One conversation of this phone. What is written waits here until the server has counted it, one after the other in
/// the order of writing, and what others write is fetched after the last number that is known: so nothing is missing and
/// nothing stands there twice, whatever the network does (AC-1 and AC-7 of S-024).
abstract class Talk {
  Talk(this.api, this.kept, {required this.onChanged, required this.heard});

  @protected
  final PersonApi api;
  @protected
  final KeptWriting kept;

  /// Something about it is different.
  @protected
  final void Function() onChanged;

  /// Notes whether the network answered.
  @protected
  final Answer<T> Function<T>(Answer<T> answer) heard;

  /// As many letters as the server takes.
  static const longest = 500;

  /// How soon the next try follows when something did not arrive.
  static const again = Duration(seconds: 3);

  /// What stands in the field and was not sent. It outlives its page.
  String draft = '';

  final _said = SplayTreeMap<int, Said>();

  /// Everything up to this number is here.
  int _have = 0;

  /// The last number before which nothing is missing. What was written here may already stand after a gap.
  @protected
  int get have => _have;

  /// The server has answered at least once.
  bool isKnown = false;

  /// There is something that has not been fetched.
  @protected
  bool isBehind = false;

  /// The last number that somebody read here, and the last one that the server heard of.
  @protected
  int get readTo;
  @protected
  set readTo(int number);
  int _toldRead = 0;

  Timer? _timer;
  bool _isBusy = false;
  bool _hasMore = false;
  bool _isOver = false;

  @protected
  List<Unsent> get unsent;
  @protected
  set unsent(List<Unsent> now);

  /// In their order, and what waits on this phone after them.
  List<Said> get messages => [
    ..._said.values,
    for (final one in unsent) Said(isMine: true, text: one.text, at: one.at, unsent: one),
  ];

  @protected
  Iterable<Said> get unread => _said.values.where((one) => !one.isMine && one.number! > readTo);

  bool get _waits => unsent.any((one) => one.state == UnsentState.waits);

  // --- what the subclass knows

  @protected
  Future<Answer<Said>> post(Unsent one);
  @protected
  Future<Answer<Page>> fetch(int after);
  @protected
  Future<Answer<void>> tellRead(int number);

  /// How soon the server is asked again although nothing waits. Null: only when something happens.
  @protected
  Duration? get pause => null;

  /// Whether anybody can be asked at all.
  @protected
  bool get isThere => true;

  // --- what a page does

  /// What a phone can send: without the letters that nobody sees and that no database takes.
  static String clean(String text) =>
      text.replaceAll('\r\n', '\n').replaceAll(RegExp(r'[\x00-\x09\x0B-\x1F\x7F]'), ' ').trim();

  void send(String text) {
    final cleaned = clean(text);
    if (cleaned.isEmpty || cleaned.length > longest || !isThere) return;
    _keep([...unsent, Unsent(key: const Uuid().v4(), text: cleaned, at: clock.now())]);
    onChanged();
    unawaited(goOn());
  }

  /// One that the server had not taken. It is another try, so it has another key.
  void sendAgain(Unsent one) {
    _keep([
      for (final its in unsent)
        if (its.key != one.key) its,
      one.but(key: const Uuid().v4(), state: UnsentState.waits),
    ]);
    onChanged();
    unawaited(goOn());
  }

  /// Everything that is there stands on the screen of somebody who looks at it.
  void read() {
    if (have <= readTo) return;
    readTo = have;
    unawaited(kept.keep());
    onChanged();
    unawaited(goOn());
  }

  void _keep(List<Unsent> now) {
    unsent = now;
    unawaited(kept.keep());
  }

  // --- to and from the server

  /// Sends what waits and brings what is new. Whatever comes up meanwhile is done in the same go.
  Future<void> goOn() async {
    if (_isOver || !isThere) return;
    if (_isBusy) {
      _hasMore = true;
      return;
    }
    _isBusy = true;
    _timer?.cancel();
    try {
      do {
        _hasMore = false;
        await _round();
      } while (_hasMore && !_isOver && isThere);
    } finally {
      _isBusy = false;
      plan();
    }
  }

  /// When the next go is due.
  @protected
  void plan() {
    _timer?.cancel();
    if (_isOver || _isBusy || !isThere) return;
    final isDue = _waits || isBehind || readTo > _toldRead;
    final next = isDue ? again : pause;
    if (next != null) _timer = Timer(next, () => unawaited(goOn()));
  }

  Future<void> _round() async {
    if (!await _sendAll()) return;
    if (isBehind || pause != null) {
      if (!await _fetchAll()) return;
    }
    final number = readTo;
    if (number <= _toldRead || !isThere) return;
    final answer = heard(await tellRead(number));
    // What the server refuses here it refuses again.
    if (_isOver || answer is Failed<void> && isPassing(answer)) return;
    _toldRead = max(_toldRead, number);
  }

  Future<bool> _sendAll() async {
    while (!_isOver) {
      final one = unsent.where((one) => one.state == UnsentState.waits).firstOrNull;
      if (one == null) return true;
      final answer = heard(await post(one));
      // Written into a conversation that is not this one any more.
      if (_isOver || unsent.every((its) => its.key != one.key)) return false;
      switch (answer) {
        case Got(:final value):
          _keep([
            for (final its in unsent)
              if (its.key != one.key) its,
          ]);
          _take([Said(isMine: true, text: value.text, at: value.at, number: value.number, sentAs: one.key)]);
        case final Failed<Said> failed when isPassing(failed):
          onChanged();
          return false;
        case Refused(:final problem):
          if (problem.code == 'signed_out') return false;
          final state = problem.code == 'chat_closed' || problem.status == 404
              ? UnsentState.late
              : UnsentState.failed;
          _keep([for (final its in unsent) its.key == one.key ? its.but(state: state) : its]);
        case Failed():
          return false;
      }
      onChanged();
    }
    return false;
  }

  Future<bool> _fetchAll() async {
    while (!_isOver && isThere) {
      final (after, since, wasBehind) = (_have, _changes, isBehind);
      // Whatever is said to be new from here on may be missing in this answer.
      isBehind = false;
      final answer = heard(await fetch(after));
      if (_isOver || since != _changes) return false;
      if (answer is! Got<Page>) {
        // Who has nothing there will not have it in three seconds either.
        if (answer is Failed<Page> && isPassing(answer)) isBehind = isBehind || wasBehind;
        onChanged();
        return false;
      }
      final (:messages, :hasMore) = answer.value;
      final isNew = !isKnown || messages.isNotEmpty;
      isKnown = true;
      isBehind = isBehind || hasMore;
      _have = max(_have, messages.lastOrNull?.number ?? 0);
      _take(messages);
      if (isNew) onChanged();
      if (!hasMore) return true;
    }
    return false;
  }

  void _take(List<Said> news) {
    for (final one in news) {
      // It never changes, and one from here knows how it was sent.
      _said.putIfAbsent(one.number!, () => one);
    }
    while (_said.containsKey(_have + 1)) {
      _have += 1;
    }
  }

  /// Rises when this becomes another conversation, so that an answer of the one before is not taken.
  int _changes = 0;

  @protected
  void empty() {
    _changes += 1;
    _timer?.cancel();
    _said.clear();
    draft = '';
    _have = _toldRead = 0;
    isKnown = isBehind = false;
  }

  void end() {
    _isOver = true;
    _timer?.cancel();
  }
}
