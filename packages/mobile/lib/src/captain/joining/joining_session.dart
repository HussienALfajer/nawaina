import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

import '../../api.dart';
import '../kept.dart';
import 'joining_api.dart';
import 'kept_joining.dart';
import 'papers.dart';

/// How a paper stands for the person: what the server has and what still waits on this phone, seen together.
enum PaperLook { missing, begun, sending, waits, failed, arrived, accepted, sentBack, toBring }

class PaperNow {
  const PaperNow(this.kind, this.look, {required this.lacks, this.reason, this.isUnderway = false});
  final PaperKind kind;
  final PaperLook look;

  /// The pictures that nobody has taken yet, from 1.
  final List<int> lacks;

  /// Why it was sent back.
  final String? reason;

  /// It was sent back, and all of the new pictures are on this phone.
  final bool isUnderway;

  /// Nobody has to do anything about it now.
  bool get isReady => switch (look) {
    PaperLook.missing || PaperLook.begun || PaperLook.failed || PaperLook.sentBack => false,
    _ => true,
  };
}

/// The application of the person on this phone. Pictures go out one after the other, by themselves, as soon as there
/// is a network; everything else needs an answer at once.
class JoiningSession extends ChangeNotifier {
  JoiningSession(this.api, this.shelf, {required this.onOver});

  final JoiningApi api;
  final KeptCaptain shelf;

  /// It was withdrawn, and the server has forgotten the person.
  final VoidCallback onOver;

  KeptJoining get kept => shelf.joining;
  Joining? get joining => kept.joining;

  /// How often the app looks whether the office has answered, and whether the network is back.
  static const _looksEvery = Duration(seconds: 10);
  static const _triesEvery = Duration(seconds: 4);

  /// After our server failed. The person can also press.
  static const _triesFailedEvery = Duration(seconds: 60);

  bool isOffline = false;

  /// The first look failed, and nothing is known.
  Failed<Object?>? trouble;

  /// A picture that our server could not take. It is gone from the phone, and has to be taken again.
  PaperKind? refused;

  /// Somebody else changed the application while the person pressed something.
  bool hasChanged = false;

  Timer? _next;
  Timer? _nextFailed;
  bool _isOver = false;
  bool _isResting = false;

  /// Counts what the server was told, so that an older picture of the application never covers a newer one.
  int _told = 0;

  void start() {
    unawaited(kept.tidy());
    unawaited(_look());
    unawaited(_send());
    unawaited(_lookHome());
  }

  /// The page is about to fall away.
  void leave() {
    _isOver = true;
    _next?.cancel();
    _nextFailed?.cancel();
  }

  @override
  void dispose() {
    leave();
    super.dispose();
  }

  /// Nobody looks at the screen. What is on its way goes on.
  void rest() {
    _isResting = true;
    _next?.cancel();
  }

  void wake() {
    _isResting = false;
    _failed.clear();
    unawaited(_look());
    unawaited(_send());
  }

  void _tell() {
    if (!_isOver) notifyListeners();
  }

  Answer<Value> _heard<Value>(Answer<Value> answer) {
    isOffline = answer is NotReachable<Value>;
    return answer;
  }

  /// Something that changes the application. A look that began before its answer may show how it was before.
  Future<Answer<Value>> _change<Value>(Future<Answer<Value>> Function() send) async {
    _told += 1;
    final answer = _heard(await send());
    _told += 1;
    return answer;
  }

  /// Whom to call, for the pages that offer it.
  Future<void> _lookHome() async {
    if (await api.home() case Got(:final value)) {
      if (_isOver) return;
      await shelf.keepHome(value);
      _tell();
    }
  }

  // --- what the server says

  bool _isLooking = false;

  Future<void> look() => _look();

  Future<void> _look() async {
    if (_isLooking || _isOver) return;
    _isLooking = true;
    _next?.cancel();
    final told = _told;
    final answer = _heard(await api.read());
    _isLooking = false;
    if (_isOver) return;
    switch (answer) {
      case Got(:final value):
        trouble = null;
        // Something was sent meanwhile, and its own answer is newer.
        if (told == _told) await _take(value);
        unawaited(_send());
      case final Failed<Joining> failed:
        if (joining == null) trouble = failed;
    }
    _tell();
    if (_isOver || _isResting) return;
    _next = Timer(isOffline ? _triesEvery : _looksEvery, () => unawaited(_look()));
  }

  Future<void> _take(Joining now) async {
    final before = joining;
    final isSame = before != null && jsonEncode(before.toJson()) == jsonEncode(now.toJson());
    kept.joining = now;
    if (now.state == JoiningState.activated) {
      // From here on it is the account of a captain. No paper stays on the phone.
      final welcome = kept.joining;
      if (kept.waiting.isNotEmpty) await kept.drop(kept.waiting);
      kept
        ..consent = null
        ..joining = welcome;
      await kept.keep();
      return;
    }
    await _dropWhatIsOfNoUse();
    if (!isSame) await kept.keep();
  }

  /// Papers of another car, and those that the application does not ask for any more.
  Future<void> _dropWhatIsOfNoUse() async {
    final now = joining!;
    final mark = carMark(now);
    final needed = {for (final paper in now.papers) paper.kind.toJson()};
    await kept.drop([
      for (final one in kept.waiting)
        if (!needed.contains(one.kind.name) || one.car != null && one.car != mark) one,
    ]);
  }

  // --- the papers

  /// Our server failed at these. They wait for a press, or for the next minute.
  final _failed = <PaperKind>{};

  bool get hasRecordConsent => kept.consent?.isGiven ?? joining?.hasConsent ?? false;

  List<PaperNow> get papers => [
    for (final paper in joining?.papers ?? const <JoiningPaper>[])
      if (PaperKind.values.asNameMap()[paper.kind.toJson()] case final kind?) _paper(kind, paper),
  ];

  PaperNow _paper(PaperKind kind, JoiningPaper paper) {
    final here = {
      for (final one in kept.waiting)
        if (one.kind == kind) one.part,
    };
    final state = paper.state;
    if (kind == PaperKind.criminalRecord && here.isEmpty) {
      // The answer is on its way, and the person has already gone on.
      if (kept.consent case (isGiven: false, key: _)) {
        return const PaperNow(PaperKind.criminalRecord, PaperLook.toBring, lacks: []);
      }
    }
    // A picture for a paper that was sent back, or that has ended, begins it anew.
    final isOpen = state == JoiningPaperState.arriving || state == JoiningPaperState.sent;
    final lacks = [
      for (var part = 1; part <= paper.pictures; part += 1)
        if (!here.contains(part) && !(isOpen && paper.arrived.contains(part))) part,
    ];
    if (here.isEmpty) {
      return PaperNow(
        kind,
        switch (state) {
          JoiningPaperState.sent => PaperLook.arrived,
          JoiningPaperState.accepted => PaperLook.accepted,
          JoiningPaperState.sentBack => PaperLook.sentBack,
          JoiningPaperState.toBring => PaperLook.toBring,
          JoiningPaperState.arriving => PaperLook.begun,
          _ => PaperLook.missing,
        },
        lacks: state == JoiningPaperState.sent || state == JoiningPaperState.accepted ? const [] : lacks,
        reason: paper.reason,
      );
    }
    return PaperNow(
      kind,
      _failed.contains(kind)
          ? PaperLook.failed
          : lacks.isNotEmpty && state != JoiningPaperState.sent
          ? PaperLook.begun
          : isOffline
          ? PaperLook.waits
          : PaperLook.sending,
      lacks: lacks,
      reason: paper.reason,
      isUnderway: isSent && lacks.isEmpty,
    );
  }

  /// What the big button leads to: first what did not arrive, then what nobody has photographed.
  PaperNow? get next {
    final all = papers;
    return all.where((one) => one.look == PaperLook.failed).firstOrNull ??
        all.where((one) => !one.isReady).firstOrNull;
  }

  bool get isSent => joining?.state == JoiningState.sent;

  /// Everything has arrived, and nothing is left on this phone.
  bool get isAllThere => kept.waiting.isEmpty && kept.consent == null;

  /// Keeps one side and sends it as soon as it can. Throws where the phone has no room.
  Future<void> keepPicture(PaperKind kind, int part, Uint8List picture) async {
    refused = null;
    await kept.add(
      WaitingPicture(
        kind: kind,
        part: part,
        key: const Uuid().v4(),
        car: kind.isOfCar ? carMark(joining) : null,
      ),
      picture,
    );
    _failed.remove(kind);
    _tell();
    unawaited(_send());
  }

  /// The answer about the criminal record. It goes out before any picture of it.
  Future<void> answerConsent({required bool isGiven}) async {
    kept.consent = (isGiven: isGiven, key: const Uuid().v4());
    if (!isGiven) {
      await kept.drop([
        for (final one in kept.waiting)
          if (one.kind == PaperKind.criminalRecord) one,
      ]);
    }
    await kept.keep();
    _tell();
    unawaited(_send());
  }

  void sendAgain() {
    _failed.clear();
    _tell();
    unawaited(_send());
  }

  bool _isSending = false;

  /// While the car is being changed, no paper goes out: it could be one of the old car.
  bool _isHeld = false;
  Completer<void>? _stands;

  Future<void> _send() async {
    if (_isSending || _isHeld || _isOver) return;
    _isSending = true;
    final stands = _stands = Completer<void>();
    var goesOn = true;
    while (goesOn && !_isOver && !_isHeld) {
      goesOn = await (kept.consent == null ? _sendPicture() : _sendConsent());
      _tell();
    }
    _isSending = false;
    stands.complete();
  }

  Future<bool> _sendConsent() async {
    final consent = kept.consent!;
    final answer = await _change(() => api.consent(isGiven: consent.isGiven, key: consent.key));
    if (_isOver) return false;
    switch (answer) {
      case Got(:final value):
        // Whoever changed their mind meanwhile is asked nothing twice: the newer answer goes next.
        if (kept.consent?.key == consent.key) kept.consent = null;
        await _take(value);
        await kept.keep();
        return true;
      case final Failed<Joining> failed when _isPassing(failed):
        _tryLater(failed, PaperKind.criminalRecord);
        return false;
      case Failed():
        kept.consent = null;
        await kept.drop([
          for (final one in kept.waiting)
            if (one.kind == PaperKind.criminalRecord) one,
        ]);
        await kept.keep();
        unawaited(_look());
        return false;
    }
  }

  Future<bool> _sendPicture() async {
    if (joining == null) return false;
    final picture = kept.waiting.where((one) => !_failed.contains(one.kind)).firstOrNull;
    if (picture == null) return false;
    final bytes = await kept.open(picture);
    if (_isOver) return false;
    if (bytes == null) {
      await kept.drop([picture]);
      return true;
    }
    // Taken again while its file was read.
    if (!kept.waiting.contains(picture)) return true;
    final answer = await _change(() => api.photograph(picture.kind, picture.part, bytes, key: picture.key));
    if (_isOver) return false;
    switch (answer) {
      case Got(:final value):
        await kept.drop([picture]);
        await _take(value);
        return true;
      case final Failed<Joining> failed when _isPassing(failed):
        _tryLater(failed, picture.kind);
        // Another paper may get through where this one did not, but not without a network.
        return !isOffline;
      case Refused(:final problem) when problem.code == 'signed_out':
        return false;
      case Refused(:final problem):
        await kept.drop([picture]);
        final isUnreadable = problem.code.startsWith('picture_') || problem.code == 'validation_failed';
        if (isUnreadable) refused = picture.kind;
        unawaited(_look());
        return true;
      case Failed():
        return false;
    }
  }

  static bool _isPassing(Failed<Object?> failed) =>
      isPassing(failed) || failed is Refused && const {408, 429}.contains(failed.problem.status);

  /// Without a network the next look tries it again.
  void _tryLater(Failed<Object?> failed, PaperKind kind) {
    if (isOffline) return;
    _failed.add(kind);
    _nextFailed?.cancel();
    _nextFailed = Timer(_triesFailedEvery, sendAgain);
  }

  // --- what needs an answer at once

  /// Which press waits for its answer.
  String? pressed;

  /// Why the last press did nothing. Gone with the next one.
  Failed<Object?>? failure;

  final _intentions = <String, Intention>{};

  Future<bool> _ask<Value>(
    String what,
    Object? about,
    Future<Answer<Value>> Function(String key) send,
    Future<void> Function(Value value) take,
  ) async {
    if (pressed != null || _isOver) return false;
    pressed = what;
    failure = null;
    hasChanged = false;
    _tell();
    final intention = _intentions.putIfAbsent(what, Intention.new);
    final answer = await _change(() => send(intention.keyFor(jsonEncode(about))));
    pressed = null;
    if (_isOver) return false;
    switch (answer) {
      case Got(:final value):
        intention.end();
        await take(value);
        _tell();
        return true;
      case final Failed<Value> failed:
        if (!_isPassing(failed)) {
          intention.end();
          if (failed case Refused(:final problem)
              when const {'transition_refused', 'application_closed'}.contains(problem.code)) {
            // The page shows how it is now, and says that something happened.
            hasChanged = true;
            unawaited(_look());
            _tell();
            return false;
          }
        }
        failure = failed;
        _tell();
        return false;
    }
  }

  /// Name and car. The papers of another car go, here and there.
  Future<bool> say(JoiningAbout about) async {
    if (pressed != null || _isOver) return false;
    _isHeld = true;
    if (_isSending) {
      // One that is on its way arrives before the change, and the server then erases it with the others. On a slow line
      // that takes a while, and the button shows it.
      pressed = 'say';
      _tell();
      await _stands?.future;
      pressed = null;
    }
    final isSaid = await _ask('say', about.toJson(), (key) => api.say(about, key: key), _take);
    _isHeld = false;
    // Nobody knows which car the server has now.
    if (!isSaid && isOffline) {
      unawaited(_look());
    } else {
      unawaited(_send());
    }
    return isSaid;
  }

  Future<bool> send() => _ask('send', null, (key) => api.send(key: key), _take);
  Future<bool> again() =>
      _ask('again', joining?.sentAt?.toIso8601String(), (key) => api.again(key: key), _take);

  Future<bool> withdraw() async {
    final isGone = await _ask<void>('withdraw', null, (key) => api.withdraw(key: key), (_) async {});
    if (isGone) onOver();
    return isGone;
  }

  void forgetFailure() {
    if (failure == null && !hasChanged) return;
    failure = null;
    hasChanged = false;
    _tell();
  }
}
