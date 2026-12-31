import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';

import 'call_phone.dart';
import 'line_health.dart';
import 'microphone.dart';

/// The phone in the hand of the person. What Android and iOS do themselves is in `packages/mobile/android` and `ios`.
class RealPhone implements CallPhone {
  RealPhone._() {
    _channel.setMethodCallHandler((call) async {
      final line = _line;
      if (line == null) return;
      switch (call.method) {
        case 'way':
          line._listener.onWay(switch (call.arguments) {
            'loudspeaker' => CallWay.loudspeaker,
            'headset' => CallWay.headset,
            _ => CallWay.ear,
          });
        case 'ordinaryCall':
          line._listener.onOrdinaryCall();
      }
    });
  }
  static final shared = RealPhone._();
  static const _channel = MethodChannel('nawaina/calls');
  _RealLine? _line;

  static Future<T?> _do<T>(String what, [Map<String, Object?>? how]) async {
    try {
      return await _channel.invokeMethod<T>(what, how);
    } on MissingPluginException {
      // A computer (`pnpm window`): it has neither an ear nor the question.
      return null;
    } on PlatformException catch (error) {
      debugPrint('The phone did not do «$what»: ${error.code}');
      return null;
    }
  }

  @override
  Future<bool> askForMicrophone() async => await _do<bool>('askForMicrophone') ?? true;

  @override
  Future<void> openSettings() => _do('openSettings');

  @override
  void ring({required String title, required String text}) =>
      unawaited(_do<void>('ring', {'title': title, 'text': text}));

  @override
  void stopRinging() => unawaited(_do<void>('stopRinging'));

  @override
  CallLine open(CallSetUp setUp, CallListener listener) {
    _line?.close();
    return _line = _RealLine(setUp, listener);
  }
}

/// The line of one call. Both phones reach only the relay, so neither learns where the other one is (AC-2). It connects
/// while it still rings, and the first word after the answer is heard.
class _RealLine implements CallLine {
  _RealLine(this._setUp, this._listener) {
    if (_setUp.isCaller) _begin();
    _then(_mayConnect);
    _then(_connect);
    _beat = Timer.periodic(const Duration(seconds: 1), (_) => _onBeat());
  }

  final CallSetUp _setUp;
  final CallListener _listener;
  late final Timer _beat;

  /// A way that does not connect in this time is given up for the other one.
  static const _patience = 4;

  RTCPeerConnection? _peer;
  RTCRtpSender? _sender;
  MediaStream? _voice;
  bool _isClosed = false;
  bool _hasBegun = false;
  bool _isMuted = false;
  bool _speaks = false;
  final _spokenOrOver = Completer<void>();

  /// The voice of this phone goes over the line.
  bool _isHeard = false;

  /// Each start of the connection has a number. The caller counts.
  int _round = 0;
  int _describedRound = 0;
  final _ways = <int, List<String>>{};

  /// TCP goes through networks that let nothing else pass, and is late on weak ones: only where the first way fails.
  bool _overTcp = false;
  bool _hasWorked = false;
  int _inVain = 0;
  bool _hasRelay = false;
  bool _isConnected = false;

  /// Seconds since this round began.
  int _waited = 0;
  final _health = LineHealth();

  /// One step after the other: a description that is still being read must not meet the next one.
  Future<void> _steps = Future.value();
  void _then(Future<void> Function() step) {
    _steps = _steps.then((_) async {
      if (_isClosed) return;
      try {
        await step();
      } on Object catch (error) {
        // Never the whole error: a description of the line may stand in it. The beat tries again.
        debugPrint('A step of the call failed: ${error.runtimeType}');
      }
    });
  }

  void _begin() {
    if (_hasBegun) return;
    _hasBegun = true;
    unawaited(
      RealPhone._do<void>('begin', {'title': _setUp.title, 'text': _setUp.text, 'isLoud': _setUp.isLoud}),
    );
  }

  static bool _isTcp(String url) => url.contains('transport=tcp');

  Map<String, dynamic> get _settings => {
    'iceServers': [
      {
        'urls': [
          for (final url in _setUp.urls)
            if (_isTcp(url) == _overTcp) url,
        ],
        'username': _setUp.username,
        'credential': _setUp.password,
      },
    ],
    'iceTransportPolicy': 'relay',
    'bundlePolicy': 'max-bundle',
    'rtcpMuxPolicy': 'require',
    'sdpSemantics': 'unified-plan',
    // The relay is reached before the other phone has said a word.
    'iceCandidatePoolSize': 1,
    // From Wi-Fi to the mobile network and back.
    'continualGatheringPolicy': 'gather_continually',
    // What a standstill holds back is given up quickly, and never grows into seconds.
    'audioJitterBufferMaxPackets': 10,
    'audioJitterBufferFastAccelerate': true,
  };

  /// The library gets the microphone ready when the line connects. Where that is refused it stays silent for good, also
  /// after the person allowed it. So who has not allowed it yet connects with the answer, and what the other phone says
  /// waits in the steps until then.
  Future<void> _mayConnect() async {
    if (await RealPhone._do<bool>('mayHear') ?? true) return;
    await _spokenOrOver.future;
  }

  Future<void> _connect() async {
    final peer = await createPeerConnection(_settings);
    if (_isClosed) return peer.dispose();
    _peer = peer;
    peer.onIceCandidate = (candidate) {
      final way = candidate.candidate ?? '';
      if (_isClosed || !way.contains(' typ relay')) return;
      _hasRelay = true;
      _listener.onSay(_round, 'candidate', way);
    };
    peer.onConnectionState = (state) {
      if (_isClosed) return;
      final isConnected = state == RTCPeerConnectionState.RTCPeerConnectionStateConnected;
      if (isConnected == _isConnected) return;
      _isConnected = isConnected;
      if (isConnected) {
        _hasWorked = true;
        _inVain = 0;
      } else {
        // With the next beat: this line was good, and only a new round finds the way again.
        _waited = 2 * _patience - 1;
      }
    };
    if (_setUp.isCaller) {
      final sound = await peer.addTransceiver(
        kind: RTCRtpMediaType.RTCRtpMediaTypeAudio,
        init: RTCRtpTransceiverInit(
          direction: TransceiverDirection.SendRecv,
          sendEncodings: [RTCRtpEncoding(active: false)],
        ),
      );
      _sender = sound.sender;
      await _offer();
    }
  }

  Future<void> _offer() async {
    final peer = _peer!;
    _nextRound(_round + 1);
    final offer = await peer.createOffer(_round == 1 ? const {} : const {'iceRestart': true});
    await peer.setLocalDescription(offer);
    _listener.onSay(_round, 'offer', offer.sdp!);
  }

  void _nextRound(int round) {
    _round = round;
    _waited = 0;
    _hasRelay = false;
    _ways.removeWhere((old, _) => old < round);
  }

  @override
  void hear(int round, String kind, String text) => _then(() async {
    switch (kind) {
      case 'offer' when !_setUp.isCaller && round > _round:
        await _answer(round, text);
      case 'answer' when _setUp.isCaller && round == _round && _describedRound < round:
        await _peer!.setRemoteDescription(RTCSessionDescription(text, 'answer'));
        await _isDescribed(round);
      case 'candidate' when round == _round && _describedRound == round:
        await _addWay(text);
      case 'candidate' when round >= _round:
        _ways.putIfAbsent(round, () => []).add(text);
      case 'again' when _setUp.isCaller && round == _round:
        await _offer();
    }
  });

  Future<void> _answer(int round, String text) async {
    final peer = _peer!;
    _nextRound(round);
    await peer.setRemoteDescription(RTCSessionDescription(text, 'offer'));
    if (_sender == null) {
      final sound = (await peer.getTransceivers()).first;
      await sound.setDirection(TransceiverDirection.SendRecv);
      _sender = sound.sender;
      if (_voice != null) {
        await _sender!.replaceTrack(_voice!.getAudioTracks().first);
        await _quieten();
      }
    }
    final answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    // Not earlier: before this the library says yes and does nothing. Not later: the answer makes the phones connect.
    if (!_isHeard) await _send(isOpen: false);
    _listener.onSay(round, 'answer', answer.sdp!);
    await _isDescribed(round);
  }

  Future<void> _isDescribed(int round) async {
    _describedRound = round;
    for (final way in _ways.remove(round) ?? const <String>[]) {
      await _addWay(way);
    }
  }

  Future<void> _addWay(String way) => _peer!.addCandidate(RTCIceCandidate(way, '0', 0));

  @override
  void speak() {
    if (_speaks || _isClosed) return;
    _speaks = true;
    _spokenOrOver.complete();
    _health.begin();
    _begin();
    _then(_openMicrophone);
  }

  /// Another app may still hold it for a moment. The beat asks again until it is open, or the call would be silent.
  Future<void> _openMicrophone() async {
    if (_isHeard) return;
    if (defaultTargetPlatform == TargetPlatform.android) await RealPhone._do<void>('hush');
    final voice = _voice ??= await navigator.mediaDevices.getUserMedia({
      'audio': microphoneSettings(),
      'video': false,
    });
    // Without one the answer to the offer puts it there.
    await _sender?.replaceTrack(voice.getAudioTracks().first);
    // On the iPhone a new voice on the line, and its first sound, can take away what was muted while it rang.
    await _quieten();
    await _send(isOpen: true);
    if (_isMuted) await _quieten();
    _isHeard = true;
  }

  /// A line that may send opens the microphone by itself as soon as it connects, also without a voice put on it, and
  /// the other phone hears the room while it still rings here. So it is closed until somebody speaks (S-025).
  Future<void> _send({required bool isOpen}) async {
    final sender = _sender;
    if (sender == null) return;
    final how = sender.parameters;
    final voices = how.encodings ??= [];
    if (voices.isEmpty) voices.add(RTCRtpEncoding());
    for (final one in voices) {
      one.active = isOpen;
    }
    if (!await sender.setParameters(how)) throw StateError('The line did not do it.');
  }

  @override
  void mute({required bool isMuted}) {
    _isMuted = isMuted;
    unawaited(_quieten());
  }

  /// The line goes on with silence, and the other phone knows that this one is still there. A track that is switched
  /// off sends nothing at all, which looks over there like a network that is gone.
  Future<void> _quieten() async {
    var isSilence = false;
    try {
      await Helper.setMicrophoneMuteMode(MicrophoneMuteMode.inputMixer);
    } on Object catch (error) {
      // Then it mutes in the way of the phone.
      debugPrint('The way to mute was not set: ${error.runtimeType}');
    }
    try {
      await Helper.setMicrophoneMuted(_isMuted);
      isSilence = await Helper.isMicrophoneMuted();
    } on Object catch (error) {
      debugPrint('The microphone was not muted: ${error.runtimeType}');
    }
    // Where the phone cannot do it, nothing is still better than a voice.
    _voice?.getAudioTracks().first.enabled = !_isMuted || isSilence;
  }

  @override
  void setLoud({required bool isLoud}) => unawaited(RealPhone._do<void>('setLoud', {'isLoud': isLoud}));

  @override
  void ringBack({required bool isRinging}) =>
      unawaited(RealPhone._do<void>('ringBack', {'isRinging': isRinging}));

  // --- every second

  void _onBeat() {
    if (_isClosed || _peer == null) return;
    _waited += 1;
    if (!_isConnected) _tryAgain();
    if (_speaks && !_isHeard) _then(_openMicrophone);
    if (_speaks) _then(_listen);
  }

  /// A round that does not connect is followed by the next. A phone without a way to the relay changes its own. One that
  /// has a way gives the other phone twice the time: that one may have to change its way first.
  void _tryAgain() {
    if (_waited % _patience != 0 || _hasRelay && _waited < 2 * _patience) return;
    final isLost = !_hasRelay;
    _then(() async {
      if (_isConnected) return;
      // One that worked is not at fault when the whole network is away for a moment.
      if (isLost && ++_inVain >= (_hasWorked ? 3 : 1) && _setUp.urls.any((url) => _isTcp(url) != _overTcp)) {
        _inVain = 0;
        _hasWorked = false;
        _overTcp = !_overTcp;
        await _peer!.setConfiguration(_settings);
      }
      if (_setUp.isCaller) {
        await _offer();
      } else if (_round > 0) {
        _waited = 0;
        _listener.onSay(_round, 'again', '');
      }
    });
  }

  Future<void> _listen() async {
    final numbers = <String, num>{};
    for (final report in await _peer!.getStats()) {
      if (report.type != 'inbound-rtp') continue;
      for (final MapEntry(:key, :value) in report.values.entries) {
        if (value is num) numbers[key as String] = value;
      }
    }
    if (_isClosed) return;
    final before = _health.sound;
    final now = _health.after(
      received: numbers['packetsReceived'] ?? 0,
      samples: numbers['totalSamplesReceived'] ?? 0,
      filled: (numbers['concealedSamples'] ?? 0) - (numbers['silentConcealedSamples'] ?? 0),
    );
    if (now != before) _listener.onSound(now);
  }

  @override
  void close() {
    if (_isClosed) return;
    _isClosed = true;
    if (!_spokenOrOver.isCompleted) _spokenOrOver.complete();
    _beat.cancel();
    if (RealPhone.shared._line == this) RealPhone.shared._line = null;
    if (_hasBegun) unawaited(RealPhone._do<void>('end'));
    unawaited(_steps.then((_) => _takeDown()));
  }

  Future<void> _takeDown() async {
    try {
      for (final track in _voice?.getTracks() ?? const <MediaStreamTrack>[]) {
        await track.stop();
      }
      await _voice?.dispose();
      await _peer?.close();
      await _peer?.dispose();
    } on Object catch (error) {
      debugPrint('The line was not taken down: ${error.runtimeType}');
    }
  }
}
