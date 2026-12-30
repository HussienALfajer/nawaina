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
/// gets an empty one (RIDE-20).
class RideTalk extends Talk {
  RideTalk(super.api, super.kept, {required super.onChanged, required super.heard});

  String? _rideId;
  ChatOfRide? _chat;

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
  void follow(String? rideId, ChatOfRide? chat, {required bool isOn}) {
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
    _rideId = rideId;
    // The ride may end on this phone before the server has heard of it.
    final now = _chat = (
      id: chat.id,
      isOpen: chat.isOpen && isOn,
      last: chat.last,
      unread: chat.unread,
      text: chat.text,
    );
    if (before?.id != now.id || now.last > before!.last || before.isOpen && !now.isOpen) {
      // An empty one has nothing to bring.
      isBehind = now.last > last || !now.isOpen || unsent.isNotEmpty;
      isKnown = isKnown || now.last == 0;
      unawaited(goOn());
    }
  }

  void _forget(String? chatId) {
    kept
      ..chatId = chatId
      ..toRide = const []
      ..read = 0;
    unawaited(kept.keep());
  }

  /// What the other one wrote and nobody has read here: how many, and the words of the last one.
  ({int count, String text})? get news {
    final chat = _chat;
    if (chat == null || !chat.isOpen || chat.unread == 0 || chat.last <= readTo) return null;
    final here = unread;
    final text = here.lastOrNull?.text ?? chat.text;
    if (text == null) return null;
    // A phone that has all of them knows it better than a state of a moment ago.
    return (count: last >= chat.last ? max(1, min(here.length, chat.unread)) : chat.unread, text: text);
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
