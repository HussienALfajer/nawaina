import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter/foundation.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CallSignal, RideCall;
import 'package:uuid/uuid.dart';

import '../api.dart';
import '../l10n/texts_ar.dart';
import '../person_api.dart';
import '../writing/ride_talk.dart' show ChatOfRide;
import 'call_phone.dart';
import 'real_phone.dart';

/// What stands on the page of a call. Without one there is no page.
enum CallStage {
  /// This phone calls, and nobody has answered yet.
  calling,

  /// The other one calls.
  coming,
  talking,

  /// They talked, and it is over. The page says so for a moment and leaves by itself.
  over,
  noAnswer,
  notReached,

  /// The network did not come back.
  cut;

  bool get isFailed => this == noAnswer || this == notReached || this == cut;
}

/// Why a press on `callThem` or `takeCall` connects nobody. Each has a sheet that says what to do.
enum CallHindrance { toTeam, offline, microphone }

/// The ride as it is written down on the phone: a password of the relay and the addresses in the set-up belong to the
/// moment, and whoever opens the app later asks the server anew.
Map<String, dynamic> withoutCall(Map<String, dynamic> ride) => {...ride, 'call': null};

/// Whoever holds this phone, a customer or a captain: what the page of a call needs to know of them.
abstract interface class WhoCalls implements Listenable {
  CallKeeper get calls;
  bool get isCustomer;
  bool get isOffline;

  /// The number of the team, for an ordinary call.
  String? get teamPhone;

  /// By the clock of the server.
  DateTime get now;
}

/// The one call that this ride may have at a time. It follows what the server says of it with every state of the ride,
/// holds the line over which the voices go, and goes on when the pages rest.
///
/// Whatever happens, no call stays open by mistake: one that this phone has ended is ended at the server too, however
/// long the network is away, and one that runs without a line here is ended at once.
class CallKeeper implements CallListener {
  CallKeeper(
    this._api, {
    required this.isCustomer,
    required this.onChanged,
    required this._heard,
    required this._isOffline,
    required this._isTold,
    required this._now,
    required this._ask,
  });

  final PersonApi _api;
  final bool isCustomer;
  final void Function() onChanged;
  final Answer<T> Function<T>(Answer<T> answer) _heard;
  final bool Function() _isOffline;

  /// Whether the server tells every change by itself at the moment.
  final bool Function() _isTold;
  final DateTime Function() _now;

  /// Asks how the ride stands, and with it the call.
  final Future<void> Function() _ask;

  late final CallPhone _phone = callPhone ?? RealPhone.shared;
  static final _texts = TextsAr();

  static const _again = Duration(seconds: 1);
  static const _tellsAgain = Duration(seconds: 3);

  /// So long the page says that a call is over.
  static const _reads = Duration(seconds: 2);

  /// The voice mostly comes with the answer. Only where it takes longer the page says that it is on its way.
  static const _soon = Duration(milliseconds: 1200);

  /// So long a press on `callThem` tries. After that the phone has no internet, whatever it shows.
  static const _tries = Duration(seconds: 10);

  /// The server ends the ringing. Where it is not heard, the phone does it a little later.
  static const _grace = Duration(seconds: 3);

  bool _isEnded = false;
  String? _rideId;
  String? _chatId;
  bool _canCall = false;
  String? _from;

  /// The other one.
  String name = '';

  /// The running call or the last one, as the server says it.
  RideCall? _call;

  /// Those that this phone has done with, also while the server does not know it yet.
  final _over = <String>{};

  CallStage? stage;
  CallSound sound = CallSound.connecting;
  CallWay way = CallWay.ear;
  bool isMuted = false;

  /// `takeCall` was pressed, and the phone asks for the microphone.
  bool isAnswering = false;

  /// This phone calls, talks or rings.
  bool get isOn => stage == CallStage.calling || stage == CallStage.coming || stage == CallStage.talking;

  /// The other phone says that it rings there.
  bool get ringsThere => stage == CallStage.calling && _call?.rangAt != null;

  /// They can talk, and nothing is heard yet.
  bool get waitsForVoice => stage == CallStage.talking && sound == CallSound.connecting && _isLate;

  /// How long they talked in the call that is just over, and whether an ordinary one ended it.
  Duration? lasted;
  bool wasOrdinaryCall = false;

  /// Since when they talk, by the clock of the server. Null until the server has heard of the answer.
  DateTime? get talksSince => stage == CallStage.talking ? _call?.answeredAt : null;

  /// Where they meet, for a captain who is called on the way.
  String? get from => _from;

  /// Whether calling leads anywhere at all.
  bool get isPossible => _canCall;

  /// Somebody called, and nobody answered here. Gone with the next call, and once the person has seen it.
  DateTime? get missedAt => switch (_call) {
    RideCall(:final id, isMine: false, endedAt: _?, :final startedAt, :final how)
        when !isOn &&
            id != _seen &&
            const {'no_answer', 'not_reachable', 'withdrawn'}.contains(how?.toJson()) =>
      startedAt,
    _ => null,
  };

  /// The missed call that the person has put away, or answered with a message.
  String? _seen;
  void seeMissed() {
    if (missedAt == null) return;
    _seen = _call!.id;
    onChanged();
  }

  CallLine? _line;
  String? _lineOf;
  bool _isLate = false;
  bool _isSpeaking = false;
  bool _isRingingBack = false;
  int _heardTo = 0;

  /// The press on `callThem` that has no answer yet.
  Object? _start;

  Timer? _ringEnds;
  Timer? _goneEnds;
  Timer? _late;
  Timer? _pageEnds;
  Timer? _asking;
  bool _isAsking = false;

  // --- what the server says

  /// Told with every state of the ride.
  void follow({
    required String? rideId,
    required ChatOfRide? chat,
    required bool isOn,
    required bool canCall,
    required Object? call,
    String? name,
    String? from,
  }) {
    if (_isEnded) return;
    final isOpen = isOn && rideId != null && (chat?.isOpen ?? false);
    if (!isOpen || chat!.id != _chatId) {
      if (_chatId != null) _leave(call);
      if (!isOpen) return;
      _chatId = chat!.id;
    }
    _rideId = rideId;
    _canCall = canCall;
    _from = from;
    this.name = name ?? this.name;
    if (_read(call) case final news?) _take(news);
    _keepAsking();
  }

  static RideCall? _read(Object? call) {
    if (call is! Map<String, dynamic>) return null;
    try {
      return RideCall.fromJson(call);
    } on Object catch (error) {
      debugPrint('This call is not understood: ${error.runtimeType}');
      return null;
    }
  }

  /// The ride is over, or another captain drives it. Their call goes with the conversation.
  void _leave(Object? call) {
    final on = _call;
    final isEnded = switch (_read(call)) {
      final news? => news.id == on?.id && news.endedAt != null,
      null => false,
    };
    if (on != null && on.endedAt == null && !isEnded && _over.add(on.id)) _tellEnd(on.id, 'done');
    _start = null;
    _hangUp();
    stage = null;
    _call = null;
    _chatId = _rideId = _from = null;
    _canCall = false;
    _over.clear();
  }

  /// States come over two ways, and an older one never takes anything back.
  void _take(RideCall news) {
    final old = _call;
    if (old != null && old.id != news.id && news.startedAt.isBefore(old.startedAt)) return;
    if (old?.id != news.id) {
      if (_lineOf != null) _hangUp();
      _heardTo = 0;
    }
    final now = _call = old == null || old.id != news.id
        ? news
        : RideCall.fromJson({
            ...news.toJson(),
            'rangAt': (news.rangAt ?? old.rangAt)?.toIso8601String(),
            'answeredAt': (news.answeredAt ?? old.answeredAt)?.toIso8601String(),
            'endedAt': (news.endedAt ?? old.endedAt)?.toIso8601String(),
            'how': (news.how ?? old.how)?.toJson(),
          });
    if (now.endedAt != null) {
      _wasEnded(now);
    } else if (_over.contains(now.id)) {
      return;
    } else if (_lineOf == now.id) {
      _goOn(now);
    } else if (now.isMine && _start != null) {
      _start = null;
      _open(now);
      _goOn(now);
    } else if (now.isMine || now.answeredAt != null) {
      // The app was closed in the middle of it, or the press was taken back before it had arrived.
      _over.add(now.id);
      _tellEnd(now.id, now.answeredAt == null ? 'done' : 'lost');
    } else {
      _comes(now);
    }
  }

  void _comes(RideCall now) {
    stage = CallStage.coming;
    isAnswering = false;
    _open(now);
    _phone.ring(title: _title, text: name);
    unawaited(_sayItRings(now.id));
    _goOn(now);
  }

  String get _title => isCustomer ? _texts.captainCalls : _texts.customerCalls;

  void _goOn(RideCall now) {
    final line = _line!;
    for (final CallSignal(:number, :round, :kind, :text) in now.signals) {
      if (number <= _heardTo) continue;
      _heardTo = number;
      line.hear(round, kind.toJson(), text);
    }
    if (now.answeredAt != null) {
      _ringEnds?.cancel();
      if (_isRingingBack) line.ringBack(isRinging: _isRingingBack = false);
      if (stage == CallStage.coming) _phone.stopRinging();
      stage = CallStage.talking;
      _speak();
      _followGone();
    } else if (now.isMine && now.rangAt != null && !_isRingingBack) {
      line.ringBack(isRinging: _isRingingBack = true);
    }
  }

  void _speak() {
    if (_isSpeaking) return;
    _isSpeaking = true;
    _late = Timer(_soon, () {
      _isLate = true;
      onChanged();
    });
    _line?.speak();
  }

  void _wasEnded(RideCall now) {
    final wasHere = _lineOf == now.id || now.isMine && _start != null;
    if (!_over.add(now.id) || !wasHere) return;
    _start = null;
    _hangUp();
    final how = now.how?.toJson();
    stage = switch (how) {
      'no_answer' when now.isMine => CallStage.noAnswer,
      'not_reachable' when now.isMine => CallStage.notReached,
      'lost' => CallStage.cut,
      _ => null,
    };
    if (now.answeredAt != null && stage == null) _sayItIsOver(isOrdinaryCall: how == 'phone_call');
  }

  /// Whoever looks at the page again reads that nothing has failed, and that they pressed nothing by mistake.
  void _sayItIsOver({required bool isOrdinaryCall}) {
    wasOrdinaryCall = isOrdinaryCall;
    final since = _call?.answeredAt;
    lasted = since == null ? null : (_call?.endedAt ?? _now()).difference(since);
    stage = CallStage.over;
    _pageEnds?.cancel();
    _pageEnds = Timer(_reads, closePage);
  }

  // --- the line

  void _open(RideCall now) {
    _hangUp();
    final relay = now.relay;
    sound = CallSound.connecting;
    // Whoever calls sees the buttons from the first moment, and what they pressed since then counts.
    if (!now.isMine) {
      isMuted = false;
      way = _firstWay;
    }
    _lineOf = now.id;
    _line = _phone.open(
      CallSetUp(
        id: now.id,
        urls: relay?.urls ?? const [],
        username: relay?.username ?? '',
        password: relay?.password ?? '',
        isCaller: now.isMine,
        isLoud: way == CallWay.loudspeaker,
        title: _texts.callOverNawaina,
        text: name,
      ),
      _Ear(this, now.id),
    );
    if (isMuted) _line!.mute(isMuted: true);
    final left = now.ringsUntil.difference(_now()) + _grace;
    // A clock that is wrong by more than that would let it ring for ever.
    _ringEnds = Timer(left > const Duration(minutes: 2) ? const Duration(minutes: 2) : left, _ringingIsOver);
  }

  /// The hands of a captain belong to the wheel.
  CallWay get _firstWay => isCustomer ? CallWay.ear : CallWay.loudspeaker;

  void _hangUp() {
    _ringEnds?.cancel();
    _late?.cancel();
    _isLate = false;
    _goneEnds?.cancel();
    _goneEnds = null;
    if (stage == CallStage.coming) _phone.stopRinging();
    _line?.close();
    _line = _lineOf = null;
    _isSpeaking = _isRingingBack = isAnswering = false;
  }

  void _ringingIsOver() {
    final on = _call;
    if (_isEnded || on == null || !isOn || on.answeredAt != null) return;
    // They pressed `takeCall`, and the server never said that it heard of it.
    final hasAnswered = stage == CallStage.talking;
    _over.add(on.id);
    _hangUp();
    if (on.isMine || hasAnswered) _tellEnd(on.id, hasAnswered ? 'lost' : 'done');
    stage = switch (on) {
      _ when hasAnswered => CallStage.cut,
      RideCall(isMine: false) => null,
      RideCall(rangAt: null) => CallStage.cut,
      _ => CallStage.noAnswer,
    };
    onChanged();
  }

  void _followGone() {
    if (stage == CallStage.talking && sound == CallSound.gone && _call?.answeredAt != null) {
      _goneEnds ??= Timer(Duration(seconds: _call!.reconnectSeconds), () => _close('lost', CallStage.cut));
    } else {
      _goneEnds?.cancel();
      _goneEnds = null;
    }
  }

  @override
  void onSound(CallSound sound) {
    this.sound = sound;
    _followGone();
    onChanged();
  }

  @override
  void onWay(CallWay way) {
    this.way = way;
    onChanged();
  }

  @override
  void onOrdinaryCall() {
    // While it rings the person chooses which of the two to take.
    if (stage == CallStage.coming) return;
    _close('phone_call', null);
    _sayItIsOver(isOrdinaryCall: true);
    onChanged();
  }

  @override
  void onSay(int round, String kind, String text) => unawaited(_say(_lineOf!, round, kind, text));

  /// Without an answer, or with one that only says that our server cannot at the moment, the same is asked again.
  static bool _isPassing(Answer<Object?> answer) => answer is Failed<Object?> && isPassing(answer);

  /// Until it has arrived, or the call is over. Several leave at once: each second counts, and the server puts them in
  /// their order.
  Future<void> _say(String id, int round, String kind, String text) async {
    final key = const Uuid().v4();
    while (!_isEnded && _lineOf == id) {
      final answer = _heard(await _api.signalInCall(id, round, kind, text, key: key));
      if (!_isPassing(answer)) return;
      await Future<void>.delayed(_again);
    }
  }

  Future<void> _sayItRings(String id) async {
    final key = const Uuid().v4();
    while (!_isEnded && _lineOf == id && stage == CallStage.coming) {
      if (!_isPassing(_heard(await _api.callRings(id, key: key)))) return;
      await Future<void>.delayed(_again);
    }
  }

  // --- what the person does

  /// Calls the other one, or says what stands in the way.
  Future<CallHindrance?> begin() async {
    if (_start != null || isOn) return null;
    final (rideId, chatId) = (_rideId, _chatId);
    if (!_canCall || rideId == null || chatId == null) return CallHindrance.toTeam;
    if (_isOffline()) return CallHindrance.offline;
    final start = _start = Object();
    final may = await _phone.askForMicrophone();
    // Meanwhile the other one called, or the ride ended.
    if (_start != start || isOn) {
      if (_start == start) _start = null;
      return null;
    }
    if (!may) {
      _start = null;
      return CallHindrance.microphone;
    }
    sound = CallSound.connecting;
    way = _firstWay;
    isMuted = false;
    _pageEnds?.cancel();
    stage = CallStage.calling;
    onChanged();
    // The last call has to be over there too, or this one is refused.
    await _deliver();
    final key = const Uuid().v4();
    final since = clock.now();
    while (_start == start) {
      final answer = _heard(await _api.call(rideId, chatId, key: key));
      if (_isEnded) return null;
      switch (answer) {
        case Got(:final value) when _start == start || _call?.id == value.id:
          _take(value);
          _keepAsking();
          onChanged();
          return null;
        case Got(:final value):
          // The person hung up before it had begun.
          _over.add(value.id);
          _tellEnd(value.id, 'done');
          return null;
        case final Failed<RideCall> failed when isPassing(failed):
          if (_start != start) return null;
          if (clock.now().difference(since) >= _tries) {
            _start = null;
            stage = null;
            onChanged();
            // The internet is there when our server says itself that it cannot.
            return failed is NotReachable ? CallHindrance.offline : CallHindrance.toTeam;
          }
          await Future<void>.delayed(_again);
        case final Failed<RideCall> failed:
          if (_start != start) return null;
          _start = null;
          if (stage == CallStage.calling) stage = null;
          onChanged();
          // The other one was faster, or the ride ended: the next state shows it.
          if (failed case Refused(:final problem)
              when const {'call_running', 'chat_closed', 'not_found'}.contains(problem.code)) {
            await _ask();
            return null;
          }
          return CallHindrance.toTeam;
      }
    }
    return null;
  }

  Future<CallHindrance?> answer() async {
    final on = _call;
    if (stage != CallStage.coming || on == null || isAnswering) return null;
    isAnswering = true;
    onChanged();
    final may = await _phone.askForMicrophone();
    if (_isEnded || _lineOf != on.id || stage != CallStage.coming) return null;
    isAnswering = false;
    if (!may) {
      onChanged();
      return CallHindrance.microphone;
    }
    _phone.stopRinging();
    stage = CallStage.talking;
    // The other one hears the first word also when the server hears of the answer a second later.
    _speak();
    onChanged();
    final key = const Uuid().v4();
    while (!_isEnded && _lineOf == on.id) {
      switch (_heard(await _api.answerCall(on.id, key: key))) {
        case Got(:final value):
          if (_lineOf == on.id) _take(value);
          onChanged();
          return null;
        case final Failed<RideCall> failed when isPassing(failed):
          await Future<void>.delayed(_again);
        case Failed():
          // Too late: the other one has given up.
          if (_lineOf != on.id) return null;
          _over.add(on.id);
          _hangUp();
          stage = null;
          onChanged();
          await _ask();
          return null;
      }
    }
    return null;
  }

  void refuse() {
    final on = _call;
    if (stage != CallStage.coming || on == null) return;
    _over.add(on.id);
    _hangUp();
    stage = null;
    _tell((id: on.id, how: null, key: const Uuid().v4()));
    onChanged();
  }

  void hangUp() => _close('done', null);

  /// The person has read how it ended.
  void closePage() {
    if (stage == null || isOn) return;
    _pageEnds?.cancel();
    stage = null;
    onChanged();
  }

  void mute() {
    isMuted = !isMuted;
    _line?.mute(isMuted: isMuted);
    onChanged();
  }

  void switchLoudspeaker() {
    final isLoud = way != CallWay.loudspeaker;
    way = isLoud ? CallWay.loudspeaker : CallWay.ear;
    // It says itself where the voice came out in the end: at a headset, for example.
    _line?.setLoud(isLoud: isLoud);
    onChanged();
  }

  Future<void> openSettings() => _phone.openSettings();

  void _close(String how, CallStage? next) {
    if (_isEnded || !isOn) return;
    _start = null;
    final id = _lineOf;
    _hangUp();
    stage = next;
    if (id != null && _over.add(id)) _tellEnd(id, how);
    onChanged();
  }

  // --- what the server has to hear, however long it takes

  final _untold = <({String id, String? how, String key})>[];
  Future<void>? _delivering;
  Timer? _delivers;

  void _tellEnd(String id, String how) => _tell((id: id, how: how, key: const Uuid().v4()));
  void _tell(({String id, String? how, String key}) one) {
    _untold.add(one);
    unawaited(_deliver());
  }

  Future<void> _deliver() => _delivering ??= _deliverAll().whenComplete(() => _delivering = null);
  Future<void> _deliverAll() async {
    _delivers?.cancel();
    while (_untold.isNotEmpty && !_isEnded) {
      final (:id, :how, :key) = _untold.first;
      final answer = _heard(
        how == null ? await _api.refuseCall(id, key: key) : await _api.endCall(id, how, key: key),
      );
      if (_isEnded) return;
      if (_isPassing(answer)) {
        _delivers = Timer(_tellsAgain, () => unawaited(_deliver()));
        return;
      }
      _untold.removeAt(0);
    }
  }

  /// Where the open connection is away, an answer must not wait for the usual three seconds.
  void _keepAsking() {
    if (!isOn && _start == null || _isEnded) {
      _asking?.cancel();
      _asking = null;
      return;
    }
    _asking ??= Timer.periodic(_again, (_) async {
      if (!isOn && _start == null) return _keepAsking();
      if (_isTold() || _isAsking) return;
      _isAsking = true;
      await _ask();
      _isAsking = false;
    });
  }

  /// The person signs out, or the app closes.
  void end() {
    if (_isEnded) return;
    _hangUp();
    _isEnded = true;
    _start = null;
    stage = null;
    _asking?.cancel();
    _delivers?.cancel();
    _pageEnds?.cancel();
  }
}

/// What an old line still says is not about the call of now.
class _Ear implements CallListener {
  const _Ear(this._keeper, this._id);
  final CallKeeper _keeper;
  final String _id;
  bool get _isOld => _keeper._lineOf != null && _keeper._lineOf != _id || _keeper._isEnded;

  @override
  void onSay(int round, String kind, String text) {
    if (!_isOld) unawaited(_keeper._say(_id, round, kind, text));
  }

  @override
  void onSound(CallSound sound) {
    if (!_isOld && _keeper._lineOf == _id) _keeper.onSound(sound);
  }

  @override
  void onWay(CallWay way) {
    if (!_isOld && _keeper._lineOf == _id) _keeper.onWay(way);
  }

  @override
  void onOrdinaryCall() {
    if (!_isOld && _keeper._lineOf == _id) _keeper.onOrdinaryCall();
  }
}
