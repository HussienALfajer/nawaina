import 'dart:async';
import 'dart:math';

import '../api.dart';
import 'kept_writing.dart';
import 'talk.dart';

/// The conversation of a ride as every state of the ride tells of it.
typedef ChatOfRide = ({String id, bool isOpen, int last, int unread, String? text});

ChatOfRide? chatOfRide(Object? json) => switch (json) {
  {'id': final String id, 'isOpen': final bool isOpen, 'last': final int last, 'unread': final int unread} =>
    (id: id, isOpen: isOpen, last: last, unread: unread, text: json['text'] as String?),
  _ => null,
};

/// What customer and captain of one ride write to each other. It belongs to the ride and to this captain: the next one
/// gets an empty one (RIDE-35).
class RideTalk extends Talk {
  RideTalk(super.api, super.kept, {required super.onChanged, required super.heard});

  String? _rideId;
  ChatOfRide? _chat;

  /// The ride that this phone is on, with a captain or without one.
  String? _now;

  /// What was written on this ride and never arrived, for whoever has left the conversation or finds another one in its
  /// place: how many, the words of the last one, and to whom. Nothing that somebody wrote may vanish without a word.
  ({int count, String text, String name})? get lost {
    final late = [
      for (final its in kept.left)
        if (its.rideId == _now && its.one.state != UnsentState.waits) (its.one, its.name),
      for (final one in unsent)
        if (one.state == UnsentState.late && !_seen.contains(one.key)) (one, kept.otherName),
    ];
    return switch (late.lastOrNull) {
      (final last, final name) => (count: late.length, text: last.text, name: name),
      null => null,
    };
  }

  /// The words of the last one that still waits here.
  String? get waiting => unsent.where((one) => one.state == UnsentState.waits).lastOrNull?.text;

  /// Those that said it themselves, in the conversation.
  final _seen = <String>{};

  @override
  void read() {
    _dropLost();
    _seen.addAll([
      for (final one in unsent)
        if (one.state == UnsentState.late) one.key,
    ]);
    super.read();
  }

  void _dropLost() => _keepLeft([
    for (final its in kept.left)
      if (its.one.state == UnsentState.waits) its,
  ]);

  void _keepLeft(List<LeftBehind> now) {
    if (now.length == kept.left.length && now.indexed.every((its) => its.$2 == kept.left[its.$1])) return;
    kept.left = now;
    unawaited(kept.keep());
  }

  Timer? _settling;
  bool _isSettling = false;
  bool _hasEnded = false;

  /// Asks for each one left behind whether it arrived, with the key it was sent with. Until then nobody says that it
  /// did not.
  Future<void> _settle() async {
    if (_isSettling || _hasEnded) return;
    _settling?.cancel();
    _isSettling = true;
    var isOver = false;
    while (!_hasEnded && !isOver) {
      final its = kept.left.where((its) => its.one.state == UnsentState.waits).firstOrNull;
      if (its == null) break;
      final answer = heard(await api.write(its.rideId, its.chatId, its.one.text, key: its.one.key));
      if (_hasEnded) break;
      final (:rideId, :chatId, :name, :one) = its;
      switch (answer) {
        case Got():
          _keepLeft([
            for (final other in kept.left)
              if (other.one.key != one.key) other,
          ]);
        case final Failed<Object?> failed when isPassing(failed):
          _settling = Timer(Talk.again, () => unawaited(_settle()));
          isOver = true;
        case Refused(:final problem) when problem.code == 'signed_out':
          isOver = true;
        case Failed():
          _keepLeft([
            for (final other in kept.left)
              if (other.one.key != one.key)
                other
              // On another ride by now, or on none: nobody has a page any more on which it could be said.
              else if (rideId == _now)
                (rideId: rideId, chatId: chatId, name: name, one: one.but(state: UnsentState.late)),
          ]);
      }
      onChanged();
    }
    _isSettling = false;
  }

  @override
  Future<void> goOn() {
    unawaited(_settle());
    return super.goOn();
  }

  @override
  void end() {
    _hasEnded = true;
    _settling?.cancel();
    super.end();
  }

  /// When it was closed, by the clock of the server.
  DateTime? closedAt;

  /// How long the messages are kept there. The number of the decision until the server has said it (D-077).
  int keptDays = 30;

  bool get isOpen => _chat?.isOpen ?? false;

  @override
  bool get isThere => _chat != null;

  @override
  int get readTo => kept.read;
  @override
  set readTo(int number) => kept.read = number;
  @override
  List<Unsent> get unsent => kept.toRide;
  @override
  set unsent(List<Unsent> now) => kept.toRide = now;

  /// Told with every state of the ride. A ride without a captain has none.
  void follow(String? rideId, ChatOfRide? chat, {required bool isOn, String? name}) {
    if (rideId != _now) {
      _now = rideId;
      _keepLeft([
        for (final its in kept.left)
          if (its.rideId == rideId || its.one.state == UnsentState.waits) its,
      ]);
      // Also those that waited when the app was closed.
      unawaited(_settle());
    }
    if (rideId == null || chat == null) {
      if (_chat == null && kept.chatId == null) return;
      empty();
      _rideId = _chat = closedAt = null;
      _forget(null);
      return;
    }
    final before = _chat;
    if (before?.id != chat.id) {
      empty();
      closedAt = null;
      if (kept.chatId != chat.id) _forget(chat.id);
    }
    _rideId = kept.rideId = rideId;
    kept.otherName = name ?? kept.otherName;
    // The ride may end on this phone before the server has heard of it.
    final now = _chat = (
      id: chat.id,
      isOpen: chat.isOpen && isOn,
      last: chat.last,
      unread: chat.unread,
      text: chat.text,
    );
    // Whatever was lost before belongs to a part of the ride that is long over.
    if (before?.id == now.id && before!.isOpen && !now.isOpen) _dropLost();
    if (before?.id != now.id || now.last > before!.last || before.isOpen && !now.isOpen) {
      // An empty one has nothing to bring.
      isBehind = now.last > have || !now.isOpen || unsent.isNotEmpty;
      isKnown = isKnown || now.last == 0;
      unawaited(goOn());
    }
  }

  /// The conversation of before is over. Whether what waited in it arrived is asked once more.
  void _forget(String? chatId) {
    if (kept case KeptWriting(chatId: final before?, :final rideId?, otherName: final name)) {
      kept.left = [
        ...kept.left,
        for (final one in unsent)
          if (!_seen.contains(one.key)) (rideId: rideId, chatId: before, name: name, one: one),
      ];
    }
    kept
      ..chatId = chatId
      ..toRide = const []
      ..read = 0;
    unawaited(kept.keep());
    unawaited(_settle());
  }

  /// What the other one wrote and nobody has read here: how many, and the words of the last one.
  ({int count, String text})? get news {
    final chat = _chat;
    if (chat == null || !chat.isOpen || chat.unread == 0 || chat.last <= readTo) return null;
    final here = unread;
    final text = here.lastOrNull?.text ?? chat.text;
    if (text == null) return null;
    // A phone that has all of them knows it better than a state of a moment ago.
    return (count: have >= chat.last ? max(1, min(here.length, chat.unread)) : chat.unread, text: text);
  }

  @override
  Future<Answer<Said>> post(Unsent one) async =>
      switch (await api.write(_rideId!, _chat!.id, one.text, key: one.key)) {
        Got(:final value) => Got(_read(value.number, value.text, value.sentAt, isMine: true)),
        Refused(:final problem) => Refused(problem),
        NotReachable() => const NotReachable(),
      };

  @override
  Future<Answer<Page>> fetch(int after) async {
    final id = _chat!.id;
    switch (await api.rideChat(_rideId!, after: after)) {
      case Got(:final value):
        // The captain left while it was asked for. The next state says which conversation there is now.
        if (value.id != id || _chat?.id != id) return const Got((messages: [], hasMore: false));
        closedAt = value.closedAt;
        keptDays = value.keptDays;
        return Got((
          messages: [
            for (final one in value.messages) _read(one.number, one.text, one.sentAt, isMine: one.isMine),
          ],
          hasMore: value.hasMore,
        ));
      case Refused(:final problem):
        return Refused(problem);
      case NotReachable():
        return const NotReachable();
    }
  }

  static Said _read(int number, String text, DateTime at, {required bool isMine}) =>
      Said(number: number, isMine: isMine, text: text, at: at);

  @override
  Future<Answer<void>> tellRead(int number) => api.readRideChat(_rideId!, _chat!.id, number);
}
