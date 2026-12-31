// S-025: a call inside the app, as the small Nawainas of these tests answer it, and an invented phone that rings and
// holds the line. The real server is in apps/server/acceptance/calls, the real line in the Notes of the slice.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/nawaina_mobile.dart';

import 'captain_world.dart' as captain show open;
import 'captain_world.dart' show CaptainApp, market;
import 'customer_world.dart';
import 'writing_world.dart';

/// Reaches nobody, like that of the police.
const teamPhone = '+963000000113';

class InventedLine implements CallLine {
  InventedLine(this.setUp, this.listener);
  final CallSetUp setUp;
  final CallListener listener;
  final heard = <String>[];
  bool speaks = false;
  bool isMuted = false;
  late bool isLoud = setUp.isLoud;
  bool isRingingBack = false;
  bool isClosed = false;

  @override
  void hear(int round, String kind, String text) => heard.add('$round $kind $text');
  @override
  void speak() => speaks = true;
  @override
  void mute({required bool isMuted}) => this.isMuted = isMuted;
  @override
  void setLoud({required bool isLoud}) => this.isLoud = isLoud;
  @override
  void ringBack({required bool isRinging}) => isRingingBack = isRinging;
  @override
  void close() => isClosed = true;
}

class InventedPhone implements CallPhone {
  /// What the person answers when the phone asks for the microphone.
  bool allows = true;
  int asked = 0;
  int settings = 0;

  /// The words with which it rings.
  String? ringing;
  final lines = <InventedLine>[];
  InventedLine get line => lines.last;

  @override
  Future<bool> askForMicrophone() async {
    asked += 1;
    return allows;
  }

  @override
  Future<void> openSettings() async => settings += 1;
  @override
  void ring({required String title, required String text}) => ringing = '$title\n$text';
  @override
  void stopRinging() => ringing = null;
  @override
  CallLine open(CallSetUp setUp, CallListener listener) {
    lines.add(InventedLine(setUp, listener));
    return lines.last;
  }
}

/// An app that is opened from now on finds this phone.
InventedPhone inventedPhone() {
  final phone = InventedPhone();
  callPhone = phone;
  addTearDown(() => callPhone = null);
  return phone;
}

mixin Calls on Writes {
  bool _canCall = true;
  bool get canCall => _canCall;

  /// Switched off or on in the panel. The ride of now says it at once.
  set canCall(bool isOn) {
    _canCall = isOn;
    _tell();
  }

  /// As this phone sees it.
  Json? call;
  int _calls = 0;
  int _said = 0;

  /// What this phone did to a call, one after the other: «rings», «answer», «end lost».
  final callSteps = <String>[];

  /// What this phone said to the other one.
  final toOther = <String>[];
  final _done = <String, (int, Object?)>{};

  /// The next one of these steps finds a server without its database.
  final failsOnce = <String>{};

  /// «اتصل» waits here for its answer.
  Completer<void>? holdsCall;

  Json? withCall(Json? ride) => ride == null
      ? null
      : {
          ...ride,
          'canCall': canCall && ((ride['chat'] as Json?)?['isOpen'] == true),
          'call': ride['chat'] == null ? null : call,
        };

  String at(Duration later) => moment.add(later).toUtc().toIso8601String();
  void _tell() {
    shownRide = shownRide;
    told();
  }

  Json _new({required bool isMine}) => {
    ...{'id': id(9500 + ++_calls), 'isMine': isMine, 'startedAt': at(Duration.zero)},
    ...{'rangAt': null, 'answeredAt': null, 'endedAt': null, 'how': null},
    ...{'ringsUntil': at(const Duration(seconds: 45)), 'reconnectSeconds': 20},
    'relay': {
      'urls': ['turn:relay.example:3478?transport=udp', 'turn:relay.example:3478?transport=tcp'],
      ...{'username': '1:a', 'password': 'invented'},
    },
    'signals': <Json>[],
  };

  void _change(Json what) {
    call = {...call!, ...what};
    _tell();
  }

  /// The other one on the ride presses «اتصل».
  void isCalled() {
    call = _new(isMine: false);
    _tell();
  }

  void otherRings() => _change({'rangAt': at(Duration.zero)});
  void otherAnswers() =>
      _change({'rangAt': call!['rangAt'] ?? at(Duration.zero), 'answeredAt': at(Duration.zero)});
  void ends(String how) => _change({
    ...{'endedAt': at(Duration.zero), 'how': how},
    ...{'relay': null, 'signals': <Json>[]},
  });
  void otherSays(String kind, String text, {int round = 1}) => _change({
    'signals': [
      ...call!['signals'] as List,
      {'number': ++_said, 'round': round, 'kind': kind, 'text': text},
    ],
  });

  static final _path = RegExp(r'/calls(/|$)');
  http.Client wrap(http.Client inside) => MockClient.streaming((request, body) async {
    final bytes = await body.toBytes();
    if (!_path.hasMatch(request.url.path)) {
      final again =
          http.AbortableRequest(
              request.method,
              request.url,
              abortTrigger: request is http.Abortable ? request.abortTrigger : null,
            )
            ..headers.addAll(request.headers)
            ..bodyBytes = bytes;
      return inside.send(again);
    }
    if (isCut) throw const SocketException('cut');
    final key = request.headers.entries
        .firstWhere((header) => header.key.toLowerCase() == 'idempotency-key')
        .value;
    final said = bytes.isEmpty ? <String, dynamic>{} : jsonDecode(utf8.decode(bytes)) as Json;
    if (request.url.pathSegments.last == 'calls') await holdsCall?.future;
    if (failsOnce.remove(request.url.pathSegments.last)) {
      final answer = Writes.json(503, {
        ...{'type': 'about:blank', 'title': 'no', 'status': 503, 'requestId': requestId},
        'code': 'database_unavailable',
      });
      return http.StreamedResponse(Stream.value(answer.bodyBytes), answer.statusCode);
    }
    final (status, shown) = _done[key] ?? _of(request.url.pathSegments.last, said);
    if (status < 300) _done[key] = (status, shown);
    if (losesAnswer == Writes.nameOf(request)) {
      losesAnswer = null;
      throw const SocketException('the answer is lost');
    }
    final answer = Writes.json(status, shown);
    return http.StreamedResponse(Stream.value(answer.bodyBytes), answer.statusCode);
  });

  (int, Object?) _of(String what, Json said) {
    Json refusal(int status, String code) => {
      ...{'type': 'about:blank', 'title': 'no', 'status': status, 'requestId': requestId, 'code': code},
    };
    final isOn = call != null && call!['endedAt'] == null;
    if (what == 'calls') {
      if (refuses['POST rides/ID/calls'] case (final status, final more)?) {
        return (status, {...refusal(status, ''), ...more});
      }
      if (!canCall) return (409, refusal(409, 'calls_closed'));
      if (isOn) return (409, refusal(409, 'call_running'));
      call = _new(isMine: true);
      _tell();
      return (201, call);
    }
    if (what == 'signals') {
      if (!isOn) return (409, refusal(409, 'transition_refused'));
      toOther.add('${said['round']} ${said['kind']} ${said['text']}');
      return (204, null);
    }
    callSteps.add([what, ?said['how']].join(' '));
    if (what == 'end' || what == 'refuse') {
      if (isOn) {
        final isAnswered = call!['answeredAt'] != null;
        ends(what == 'refuse' ? 'refused' : (isAnswered ? said['how'] as String : 'withdrawn'));
      }
      return (204, null);
    }
    if (!isOn) return (409, refusal(409, 'transition_refused'));
    _change({
      'rangAt': call!['rangAt'] ?? at(Duration.zero),
      if (what == 'answer') 'answeredAt': at(Duration.zero),
    });
    return what == 'answer' ? (200, call) : (204, null);
  }
}

class CustomerCalling extends CustomerWriting with Calls {
  CustomerCalling() {
    home = {...home, 'supportPhone': teamPhone};
  }
  @override
  late final MockClient client = wrap(super.client) as MockClient;
  @override
  Json? dressed(Json? ride) => withCall(super.dressed(ride));
}

class CaptainCalling extends CaptainWriting with Calls {
  CaptainCalling() {
    home = {...home, 'supportPhone': teamPhone};
  }
  @override
  late final MockClient client = wrap(super.client) as MockClient;
  @override
  Json? dressed(Json? ride) => withCall(super.dressed(ride));
}

/// Khaled waits for Ahmad, who is on his way.
Future<(CustomerCalling, Customer)> khaledWaits(
  WidgetTester tester, {
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
  void Function(CustomerCalling world)? before,
}) async {
  final world = CustomerCalling();
  world
    ..ride = world.newRide(world.quoteOf(quba, hospital))
    ..accept();
  before?.call(world);
  final app = await open(tester, world: world, setting: setting, textSize: textSize, still: still);
  return (world, app);
}

/// Ahmad drives to Khaled.
Future<(CaptainCalling, CaptainApp)> ahmadComes(
  WidgetTester tester, {
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) async {
  final world = CaptainCalling();
  final app = await captain.open(tester, world: world, setting: setting, textSize: textSize, still: still);
  await press(tester, 'ابدأ العمل');
  await app.phone.standAt(market);
  await wait(tester, 600);
  world.order();
  await wait(tester, 1500);
  await press(tester, 'أقبل الرحلة');
  await wait(tester, 1200);
  return (world, app);
}

/// For the worlds without calls of their own: somebody rings on a ride whose conversation is open.
final Json aChat = {'id': id(9001), 'isOpen': true, 'last': 0, 'unread': 0, 'text': null};
Json comingCall() => {
  ...{
    'id': id(9500),
    'isMine': false,
    'startedAt': '2026-12-31T15:00:00Z',
    'rangAt': null,
    'answeredAt': null,
  },
  ...{'endedAt': null, 'how': null, 'ringsUntil': '2099-12-31T15:00:45Z', 'reconnectSeconds': 20},
  'relay': {
    'urls': ['turn:relay.example:3478?transport=udp', 'turn:relay.example:3478?transport=tcp'],
    ...{'username': '1:a', 'password': 'invented'},
  },
  'signals': <Json>[],
};
