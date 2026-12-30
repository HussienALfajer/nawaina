import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';
import 'package:uuid/uuid.dart';

import '../../api.dart';
import '../joining/kept_pictures.dart';
import '../joining/paper_now.dart';
import '../joining/papers.dart';
import '../session.dart';
import 'kept_working.dart';

/// A paper that ends: how long it still counts, and where its newer one stands.
class OwnPaperNow {
  const OwnPaperNow(
    this.kind, {
    required this.daysLeft,
    required this.newer,
    this.date,
    this.isWarned = false,
  });
  final PaperKind kind;

  /// Null when none counts.
  final int? daysLeft;
  final DateTime? date;
  final PaperNow newer;

  /// The server says that it ends soon. How soon is a setting there.
  final bool isWarned;

  /// The captain has something to do about it.
  bool get asks => switch (newer.look) {
    PaperLook.failed || PaperLook.sentBack || PaperLook.begun => true,
    PaperLook.missing => isWarned,
    _ => false,
  };

  /// Its notice stands on the page of the work.
  bool get isSaid => isWarned || !newer.isUntouched;
}

/// What a working captain sends to the office. Pictures go out one after the other, by themselves, as soon as there is
/// a network. A car and an appeal need an answer at once.
class Office {
  Office(this._session);

  final CaptainSession _session;
  KeptWorking get kept => _session.kept.working;
  AboutCaptain? get about => _session.kept.about;
  bool get isOffline => _session.isOffline;

  /// After our server failed. The captain can also press.
  static const _triesFailedEvery = Duration(seconds: 60);

  static const _firstWait = Duration(seconds: 2);
  Duration _waits = _firstWait;
  Timer? _nextFailed;
  bool _isOver = false;

  void start() {
    unawaited(kept.tidy());
    unawaited(_send());
  }

  void end() {
    _isOver = true;
    _nextFailed?.cancel();
  }

  void _tell() {
    if (!_isOver) _session.tell();
  }

  // --- the papers

  /// Our server failed at these. They wait for a press, or for the next minute.
  final _failed = <(PaperKind, bool)>{};

  /// A picture that our server could not open. It is gone from the phone, and has to be taken again.
  PaperKind? refused;

  static const _order = [
    PaperKind.drivingLicence,
    PaperKind.insurance,
    PaperKind.identityCard,
    PaperKind.transportPermit,
  ];

  /// Those that end, as the page lists them.
  List<OwnPaperNow> get papers => [for (final kind in _order) ?_own(kind)];

  /// Null for a paper that never ends, and for one that nobody has.
  OwnPaperNow? ownPaper(PaperKind kind) => _order.contains(kind) ? _own(kind) : null;

  OwnPaperNow? _own(PaperKind kind) {
    final paper = about?.papers.where((one) => one.kind.toJson() == kind.name).firstOrNull;
    final warning = _session.kept.account.warnings.where((one) => one.kind.toJson() == kind.name).firstOrNull;
    if (paper == null && warning == null) return null;
    // What the phone knows of the papers may be older than the warning, for the moment until it has asked.
    final isOld = paper == null || about!.account < _session.kept.account.number;
    return OwnPaperNow(
      kind,
      daysLeft: warning?.daysLeft ?? paper?.daysLeft,
      date: paper?.date == null ? null : DateTime.parse(paper!.date!),
      isWarned: warning != null,
      newer: _now(
        kind,
        pictures: paper?.pictures ?? 1,
        arrived: paper?.newer?.arrived ?? const [],
        state: isOld ? warning?.newer?.toJson() : paper.newer?.state.toJson(),
        reason: isOld ? warning?.reason : paper.newer?.reason,
      ),
    );
  }

  PaperNow _now(
    PaperKind kind, {
    required int pictures,
    required List<int> arrived,
    required String? state,
    required String? reason,
    bool isOfOtherCar = false,
  }) => PaperNow.of(
    kind,
    pictures: pictures,
    arrived: arrived,
    state: state ?? 'missing',
    reason: reason,
    here: {
      for (final one in kept.waiting)
        if (one.kind == kind && (one.car != null) == isOfOtherCar) one.part,
    },
    hasFailed: _failed.contains((kind, isOfOtherCar)),
    isOffline: isOffline,
    isSent: false,
  );

  /// Null when there is no new one and none is on its way.
  PaperNow? get portrait {
    final sent = about?.portrait;
    final now = _now(
      PaperKind.portrait,
      pictures: 1,
      arrived: sent?.arrived ?? const [],
      state: sent?.state.toJson(),
      reason: sent?.reason,
    );
    return now.look == PaperLook.missing ? null : now;
  }

  PaperNow? newerOf(PaperKind kind) => kind == PaperKind.portrait ? portrait : _own(kind)?.newer;

  // --- another car

  /// The one that is being prepared, looked at or was not accepted.
  AboutCaptainChange? get change => about?.change;
  String? get changeState => change?.state.toJson();

  String? get _mark => switch (changeState) {
    'draft' ||
    'sent' => carMark(type: change!.car.type.toJson(), isOwn: change!.car.isOwn, plate: change!.car.plate),
    _ => null,
  };

  List<PaperNow> get carPapers => [
    for (final paper in change?.papers ?? const <CarChangePaper>[])
      if (PaperKind.values.asNameMap()[paper.kind.toJson()] case final kind?)
        _now(
          kind,
          pictures: paper.pictures,
          arrived: paper.arrived,
          state: paper.state.toJson(),
          reason: paper.reason,
          isOfOtherCar: true,
        ),
  ];

  /// First what did not arrive, then what nobody has photographed.
  PaperNow? get nextOfCar {
    final all = carPapers;
    return all.where((one) => one.look == PaperLook.failed).firstOrNull ??
        all.where((one) => !one.isReady).firstOrNull;
  }

  /// Every picture of the other car has arrived.
  bool get isCarThere => kept.waiting.every((one) => one.car == null);

  /// Somebody in the office has to look at something.
  bool get isUnderReview =>
      changeState == 'sent' ||
      changeState == 'accepted' ||
      about?.portrait?.state.toJson() == 'sent' ||
      (about?.papers ?? const <OwnPaper>[]).any((one) => one.newer?.state.toJson() == 'sent');

  // --- the pictures on their way

  /// Keeps one side and sends it as soon as it can. Throws where the phone has no room.
  Future<void> keepPicture(PaperKind kind, int part, Uint8List picture, {required bool isOfOtherCar}) async {
    refused = null;
    await kept.add(
      WaitingPicture(kind: kind, part: part, key: const Uuid().v4(), car: isOfOtherCar ? _mark : null),
      picture,
    );
    _failed.remove((kind, isOfOtherCar));
    _tell();
    unawaited(_send());
  }

  void sendAgain() {
    if (_isOver) return;
    _failed.clear();
    unawaited(_send());
    unawaited(_sayShown());
  }

  bool _isSending = false;

  /// While the other car is being named, none of its papers goes out: it could be one of the car before.
  bool _isHeld = false;

  /// Until the paper of the other car that is on its way has its answer.
  Completer<void>? _stands;

  Future<void> _send() async {
    if (_isSending || _isOver) return;
    _isSending = true;
    var goesOn = true;
    while (goesOn && !_isOver) {
      goesOn = await _sendPicture();
      _tell();
    }
    _isSending = false;
  }

  Future<bool> _sendPicture() async {
    final picture = kept.waiting
        .where((one) => !_failed.contains((one.kind, one.car != null)) && !(_isHeld && one.car != null))
        .firstOrNull;
    // Without knowing the other car nobody can say whether it is still the same one.
    if (picture == null || about == null) return false;
    final bytes = await kept.open(picture);
    if (_isOver) return false;
    if (bytes == null) {
      await kept.drop([picture]);
      return true;
    }
    // Taken again while its file was read.
    if (!kept.waiting.contains(picture)) return true;
    final isOfOtherCar = picture.car != null;
    // The other car began to get its name while the file was read.
    if (isOfOtherCar && _isHeld) return true;
    final stands = isOfOtherCar ? _stands = Completer<void>() : null;
    final send = isOfOtherCar ? _session.api.sendCarPaper : _session.api.sendNewer;
    final answer = await _session.settled(await send(picture.kind, picture.part, bytes, key: picture.key));
    stands?.complete();
    _stands = null;
    if (_isOver) return false;
    switch (answer) {
      case Got(:final value):
        _waits = _firstWait;
        await kept.drop([picture]);
        _session.takeAbout(value);
        return true;
      case final Failed<AboutCaptain> failed when _isPassing(failed):
        // Without a network it goes again when somebody answers.
        if (isOffline) return false;
        // The line is bad or the answer was lost: the same picture again, and later each time.
        if (failed is NotReachable) {
          _nextFailed?.cancel();
          _nextFailed = Timer(_waits, () => unawaited(_send()));
          _waits = _waits * 2 < _triesFailedEvery ? _waits * 2 : _triesFailedEvery;
          return false;
        }
        _failed.add((picture.kind, picture.car != null));
        _nextFailed?.cancel();
        _nextFailed = Timer(_triesFailedEvery, sendAgain);
        return true;
      case Refused(:final problem) when problem.code == 'signed_out':
        return false;
      case Refused(:final problem):
        await kept.drop([picture]);
        if (problem.code.startsWith('picture_') || problem.code == 'validation_failed') {
          refused = picture.kind;
        }
        unawaited(_session.askAbout());
        return true;
      case Failed():
        return false;
    }
  }

  static bool _isPassing(Failed<Object?> failed) =>
      isPassing(failed) || failed is Refused && const {408, 429}.contains(failed.problem.status);

  /// The server told how everything stands now. [before]: as it was.
  void took(AboutCaptain? before) {
    final now = about!;
    final own = {for (final paper in now.papers) paper.kind.toJson(), PaperKind.portrait.name};
    final isOtherCar =
        before != null &&
        (before.car.plate != now.car.plate || before.car.vehicleType != now.car.vehicleType);
    unawaited(
      kept.drop([
        for (final one in kept.waiting)
          if (one.car == null
              // A newer paper of the car that was driven until now is worth nothing any more.
              ? !own.contains(one.kind.name) || isOtherCar && one.kind.isOfCar
              : one.car != _mark)
            one,
      ]),
    );
    if (_session.suspension == null) forgetAppeal();
    unawaited(_send());
  }

  // --- that a paper ends

  /// What the captain has seen since the app was opened, and whether the server knows it.
  final _shown = <(PaperKind, int), bool>{};

  void showed(OwnPaperNow paper) {
    final what = (paper.kind, paper.daysLeft!);
    if (_shown.containsKey(what)) return;
    _shown[what] = false;
    unawaited(_sayShown());
  }

  bool _isSaying = false;

  Future<void> _sayShown() async {
    if (_isSaying) return;
    _isSaying = true;
    // Another one may be shown while an answer is awaited.
    while (!_isOver) {
      final what = _shown.keys.where((one) => !_shown[one]!).firstOrNull;
      if (what == null) break;
      final answer = _session.heardBeside(await _session.api.showed(what.$1, key: const Uuid().v4()));
      if (answer case final Failed<void> failed when isPassing(failed)) break;
      _shown[what] = true;
    }
    _isSaying = false;
  }

  // --- what needs an answer at once

  /// Which press waits for its answer.
  String? pressed;

  /// Why the last press did nothing. Gone with the next one.
  Failed<Object?>? failure;

  /// The office was faster than the press.
  bool hasChanged = false;

  final _intentions = <String, Intention>{};

  Future<bool> _ask<Value>(
    String what,
    Object? about,
    Future<Answer<Value>> Function(String key) send,
    void Function(Value value) take,
  ) async {
    if (pressed != null || _isOver) return false;
    pressed = what;
    failure = null;
    hasChanged = false;
    _tell();
    final intention = _intentions.putIfAbsent(what, Intention.new);
    final answer = _session.heard(await send(intention.keyFor(jsonEncode(about))));
    pressed = null;
    if (_isOver) return false;
    switch (answer) {
      case Got(:final value):
        intention.end();
        take(value);
        _tell();
        return true;
      case final Failed<Value> failed:
        if (!_isPassing(failed)) intention.end();
        if (failed case Refused(:final problem) when problem.code == 'transition_refused') {
          hasChanged = true;
          unawaited(_session.askWork());
          unawaited(_session.askAbout());
        } else {
          failure = failed;
        }
        _tell();
        return false;
    }
  }

  /// Another plate, type or owner is another car, and the papers of the one before go, here and there.
  Future<bool> nameCar(ApplicantCar car) async {
    if (pressed != null || _isOver) return false;
    _isHeld = true;
    if (_stands case final stands?) {
      // One that is on its way arrives before the car, and the server then erases it with the others.
      pressed = 'car';
      _tell();
      await stands.future;
      pressed = null;
    }
    final isNamed = await _ask(
      'car',
      car.toJson(),
      (key) => _session.api.nameCar(car, key: key),
      _session.takeAbout,
    );
    _isHeld = false;
    if (isNamed) {
      unawaited(_send());
    } else {
      // Nobody knows which car the server has now.
      unawaited(_session.askAbout());
    }
    return isNamed;
  }

  Future<bool> sendCar() =>
      _ask('sendCar', _mark, (key) => _session.api.sendCar(key: key), _session.takeAbout);

  /// What the captain writes about the suspension. It stays while the app is open, and only here.
  String words = '';
  Uint8List? picture;

  /// What a keyboard or a copied text adds without anybody seeing it. The server takes none of it.
  static final _unseen = RegExp(r'[^\P{Cc}\n]|[\u200e\u200f\u202a-\u202e\u2066-\u2069]', unicode: true);

  /// Other words are another appeal, with a key of their own.
  Future<bool> appeal() {
    final said = words.replaceAll(_unseen, '').trim();
    return _ask(
      'appeal',
      [said, picture?.length, identityHashCode(picture)],
      (key) => _session.api.appeal(said, picture, key: key),
      (work) {
        forgetAppeal();
        _session.takeWork(work);
      },
    );
  }

  void addPicture(Uint8List? picture) {
    this.picture = picture;
    _tell();
  }

  void forgetAppeal() {
    words = '';
    picture = null;
  }

  void forgetFailure() {
    failure = null;
    hasChanged = false;
    refused = null;
  }
}
