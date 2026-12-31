import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/calls/call_phone.dart';
import 'package:nawaina_mobile/src/calls/real_phone.dart';

/// The library opens the microphone by itself for every line that may send, as soon as the phones are connected. That
/// happens while it still rings, so the line itself has to be closed until somebody answers (S-025).
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  const library = MethodChannel('FlutterWebRTC.Method');
  const phone = MethodChannel('nawaina/calls');
  late List<String> did;
  late bool stands;
  late bool mayHear;

  Map<String, Object?> parameters({bool? isActive}) => {
    'transactionId': '1',
    'rtcp': {'cname': '', 'reducedSize': false},
    'headerExtensions': <Object?>[],
    'encodings': [
      if (isActive != null) {'active': isActive, 'scaleResolutionDownBy': 1.0},
    ],
    'codecs': <Object?>[],
  };
  Map<String, Object?> transceiver({bool? isActive}) => {
    'transceiverId': 't',
    'direction': 'sendrecv',
    'mid': '0',
    'sender': {
      'senderId': 's',
      'track': <Object?, Object?>{},
      'rtpParameters': parameters(isActive: isActive),
      'ownsTrack': true,
    },
    'receiver': {
      'receiverId': 'r',
      'track': <Object?, Object?>{},
      'rtpParameters': parameters(isActive: true),
    },
  };
  bool isOpen(Object? encodings) => ((encodings! as List).single as Map)['active'] as bool;

  setUp(() {
    did = [];
    stands = false;
    mayHear = true;
    messenger.setMockMethodCallHandler(phone, (call) async => call.method == 'mayHear' ? mayHear : null);
    messenger.setMockMethodCallHandler(library, (call) async {
      final how = call.arguments is Map ? call.arguments as Map : const {};
      switch (call.method) {
        case 'createPeerConnection':
          messenger.setMockMethodCallHandler(
            const MethodChannel('FlutterWebRTC/peerConnectionEventp'),
            (_) async => null,
          );
          return {'peerConnectionId': 'p'};
        case 'addTransceiver':
          final open = isOpen((how['transceiverInit'] as Map)['sendEncodings']);
          stands = true;
          did.add(open ? 'open' : 'closed');
          return transceiver(isActive: open);
        case 'getTransceivers':
          // What the offer of the other phone makes is open, and has nothing to close before it stands.
          return {
            'transceivers': [transceiver()],
          };
        case 'setLocalDescription':
          stands = true;
          return null;
        case 'rtpSenderSetParameters':
          // The library says yes to what it could not do.
          if (stands) did.add(isOpen((how['parameters'] as Map)['encodings']) ? 'open' : 'closed');
          return {'result': true};
        case 'createOffer' || 'createAnswer':
          did.add(call.method);
          return {'sdp': 'words', 'type': call.method == 'createOffer' ? 'offer' : 'answer'};
        case 'getUserMedia':
          did.add('microphone');
          return {
            'streamId': 'v',
            'audioTracks': [
              {'id': 'a', 'label': 'a', 'kind': 'audio', 'enabled': true},
            ],
            'videoTracks': <Object?>[],
          };
        case 'rtpSenderReplaceTrack':
          did.add('voice');
          return null;
        case 'mediaStreamTrackSetEnable':
          // What a computer does instead of muting the microphone.
          if (how['enabled'] == false) did.add('muted');
          return null;
        case 'getStats':
          return {'stats': <Object?>[]};
        default:
          return null;
      }
    });
  });

  CallLine open({required bool isCaller}) => RealPhone.shared.open(
    CallSetUp(
      id: '1',
      urls: const ['turn:relay.test:3478'],
      username: 'u',
      password: 'p',
      isCaller: isCaller,
      isLoud: false,
      title: 't',
      text: 't',
    ),
    _Listener(did),
  );

  testWidgets('the phone that calls sends nothing until it is answered', (tester) async {
    final line = open(isCaller: true);
    await tester.pump();
    expect(did, ['closed', 'createOffer', 'says offer']);
    line.speak();
    await tester.pump();
    expect(did, ['closed', 'createOffer', 'says offer', 'microphone', 'voice', 'open']);
    line.close();
    await tester.pump();
  });

  testWidgets('the phone that rings sends nothing until «رد»', (tester) async {
    final line = open(isCaller: false)..hear(1, 'offer', 'words');
    await tester.pump();
    expect(did, ['createAnswer', 'closed', 'says answer']);
    line.speak();
    await tester.pump();
    expect(did, ['createAnswer', 'closed', 'says answer', 'microphone', 'voice', 'open']);
    line.close();
    await tester.pump();
  });

  testWidgets('an answer that is faster than the line leaves it open', (tester) async {
    final line = open(isCaller: false)..speak();
    await tester.pump();
    line.hear(1, 'offer', 'words');
    await tester.pump();
    expect(did, ['microphone', 'voice', 'createAnswer', 'says answer']);
    line.close();
    await tester.pump();
  });
  testWidgets('who has not allowed the microphone yet connects with «رد», and then to the last offer', (
    tester,
  ) async {
    mayHear = false;
    final line = open(isCaller: false)
      ..hear(1, 'offer', 'words')
      ..hear(2, 'offer', 'words');
    await tester.pump();
    expect(did, isEmpty);
    line.speak();
    await tester.pump();
    expect(did, [
      for (var round = 1; round <= 2; round += 1) ...['createAnswer', 'closed', 'says answer'],
      'microphone',
      'voice',
      'open',
    ]);
    line.close();
    await tester.pump();
  });

  testWidgets('a call that nobody answers ends also where the microphone is not allowed', (tester) async {
    mayHear = false;
    final line = open(isCaller: false)..hear(1, 'offer', 'words');
    await tester.pump();
    line.close();
    await tester.pump();
    expect(did, isEmpty);
  });

  testWidgets('who mutes while it rings is muted when it is answered', (tester) async {
    final line = open(isCaller: true)..mute(isMuted: true);
    await tester.pump();
    did.clear();
    line.speak();
    await tester.pump();
    expect(did, ['microphone', 'voice', 'muted', 'open', 'muted']);
    line.close();
    await tester.pump();
  });
}

class _Listener implements CallListener {
  _Listener(this.did);
  final List<String> did;
  @override
  void onOrdinaryCall() {}
  @override
  void onSay(int round, String kind, String text) => did.add('says $kind');
  @override
  void onSound(CallSound sound) {}
  @override
  void onWay(CallWay way) {}
}
