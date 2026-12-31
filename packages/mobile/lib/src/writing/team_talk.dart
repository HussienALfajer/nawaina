import 'dart:async';

import '../api.dart';
import 'kept_writing.dart';
import 'talk.dart';

/// The one lasting conversation of a person with the team (F046). No state of a ride tells of it, so the phone asks:
/// often while somebody looks at it, less while an answer is awaited, and now and then otherwise.
class TeamTalk extends Talk {
  TeamTalk(super.api, super.kept, {required super.onChanged, required super.heard});

  /// Written here, and nobody has answered yet.
  bool isWaiting = false;
  int _unread = 0;

  /// How long each message is kept there. The proposal of the spec until the server has said it.
  int keptDays = 365;

  bool _isOpen = false;
  bool _isAway = false;

  bool get hasNews => _unread > 0 && have > readTo;

  @override
  Duration? get pause => _isAway
      ? null
      : _isOpen
      ? const Duration(seconds: 3)
      : isWaiting
      ? const Duration(seconds: 10)
      : const Duration(minutes: 1);

  /// The server knows what was read, and nothing of this conversation is kept here.
  @override
  int readTo = 0;
  @override
  List<Unsent> get unsent => kept.toTeam;
  @override
  set unsent(List<Unsent> now) => kept.toTeam = now;

  void start() => unawaited(goOn());

  /// Its page is in front, or not any more.
  void look({required bool isOpen}) {
    if (isOpen == _isOpen) return;
    _isOpen = isOpen;
    if (isOpen) {
      unawaited(goOn());
    } else {
      plan();
    }
  }

  void rest() {
    _isAway = true;
    plan();
  }

  void wake() {
    _isAway = false;
    unawaited(goOn());
  }

  @override
  Future<Answer<Said>> post(Unsent one) async {
    switch (await api.writeToTeam(one.text, key: one.key)) {
      case Got(:final value):
        isWaiting = true;
        return Got(Said(number: value.number, isMine: true, text: value.text, at: value.sentAt));
      case Refused(:final problem):
        return Refused(problem);
      case NotReachable():
        return const NotReachable();
    }
  }

  @override
  Future<Answer<Page>> fetch(int after) async {
    switch (await api.teamChat(after: after)) {
      case Got(:final value):
        final wasWaiting = isWaiting;
        isWaiting = value.isWaiting;
        _unread = value.unread;
        keptDays = value.keptDays;
        if (wasWaiting != isWaiting) onChanged();
        return Got((
          messages: [
            for (final one in value.messages)
              Said(number: one.number, isMine: one.isMine, text: one.text, at: one.sentAt, from: one.from),
          ],
          hasMore: value.hasMore,
        ));
      case Refused(:final problem):
        return Refused(problem);
      case NotReachable():
        return const NotReachable();
    }
  }

  @override
  Future<Answer<void>> tellRead(int number) => api.readTeamChat(number);
}
