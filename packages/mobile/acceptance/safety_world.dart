// S-023: the emergency and the shared ride, as both small Nawainas of these tests answer them, and what the phone
// itself does then: the dialler, the list of people to share with, and saying where it is behind another app.
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'customer_world.dart' show Json, id, wait;

/// Reaches nobody: no number of Syria begins like that.
const policePhone = '+963000000112';
const sharedUrl = 'https://nawaina.example/r/abcdefghijklmnopqrstuv';

mixin SafetyWorld {
  /// The open alarm of whoever holds this phone, or the one that was closed a moment ago.
  Json? alarm;

  /// Every place of it that arrived, the one of the press first. Null: the phone does not know it.
  final alarmPlaces = <Json?>[];
  final noPlaces = <String?>[];

  /// So many alarms were made. A press that is sent again makes none.
  int alarmsMade = 0;
  final _pressed = <String, Json>{};

  /// The ride can be followed under [sharedUrl].
  bool isShared = false;

  void _place(Json body) {
    alarmPlaces.add(body['place'] as Json?);
    noPlaces.add(body['noPlace'] as String?);
    if (body['place'] != null) alarm!['hasPlace'] = true;
  }

  /// Null when the request is about something else.
  (int, Json?)? ofSafety(String name, http.Request request, {required String now}) {
    final body = request.body.isEmpty ? <String, dynamic>{} : jsonDecode(request.body) as Json;
    switch (name) {
      case 'POST alarms':
        final key = request.headers.entries
            .firstWhere((header) => header.key.toLowerCase() == 'idempotency-key')
            .value;
        if (_pressed.containsKey(key)) return (201, {...alarm!, 'now': now});
        if (alarm == null || alarm!['state'] == 'closed') {
          alarmsMade += 1;
          alarm = {
            ...{'id': id(900 + alarmsMade), 'state': 'ringing', 'isAtEverybody': false, 'follower': null},
            ...{'lostFollower': null, 'pressedAt': body['pressedAt'], 'fineAt': null, 'hasPlace': false},
            ...{'closedAt': null, 'rideId': body['rideId']},
          };
        } else {
          alarm!['fineAt'] = null;
        }
        _pressed[key] = body;
        _place(body);
        return (201, {...alarm!, 'now': now});
      case 'GET alarms/current':
        return (
          200,
          {
            'alarm': alarm == null ? null : {...alarm!, 'now': now},
          },
        );
      case 'POST alarms/ID/places':
        if (alarm!['state'] != 'closed') _place(body);
        return (200, {...alarm!, 'now': now});
      case 'POST alarms/ID/fine':
        alarm!['fineAt'] ??= now;
        return (200, {...alarm!, 'now': now});
      case 'POST rides/ID/share':
        isShared = true;
        return (200, {'url': sharedUrl});
      case 'POST rides/ID/share/stop':
        isShared = false;
        return (204, null);
    }
    return null;
  }

  void follow(String name) =>
      alarm!.addAll({'state': 'followed', 'follower': name, 'lostFollower': null, 'isAtEverybody': false});

  /// The panel of whoever followed it is gone.
  void loseFollower() => alarm!.addAll({
    ...{'state': 'ringing', 'lostFollower': alarm!['follower'], 'follower': null, 'isAtEverybody': true},
  });
  void ringAtEverybody() => alarm!['isAtEverybody'] = true;
  void closeAlarm(String now) => alarm!.addAll({'state': 'closed', 'closedAt': now});
}

/// What the phone does for the app, beside saying where it is.
class SafetyPhone {
  SafetyPhone(this.tester);
  final WidgetTester tester;

  /// The numbers with which the dialler was opened.
  final dialled = <String>[];

  /// The messages that were handed to the list of people.
  final shared = <String>[];

  /// It says where it is, also behind another app, and what stands on it meanwhile.
  bool isFollowed = false;
  String standing = '';

  void listen() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
    const MethodChannel('nawaina/phone'),
    (call) async {
      switch (call.method) {
        case 'dial':
          dialled.add(call.arguments as String);
        case 'share':
          shared.add(call.arguments as String);
        case 'version':
          return '1.0.0';
      }
      return null;
    },
  );

  /// For the channel of the location. Null when the question is another one.
  bool followed(MethodCall call) {
    switch (call.method) {
      case 'follow':
        isFollowed = true;
        standing = (call.arguments as Map).values.join('\n');
        return true;
      case 'unfollow':
        isFollowed = false;
        standing = '';
        return true;
    }
    return false;
  }

  /// The phone found itself, also while another app stands before this one.
  Future<void> moveTo(double longitude, double latitude) async {
    const channel = MethodChannel('nawaina/location');
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      channel.name,
      channel.codec.encodeMethodCall(
        MethodCall('position', {'longitude': longitude, 'latitude': latitude, 'accuracy': 8.0, 'age': 0}),
      ),
      (_) {},
    );
    await wait(tester, 100);
  }
}

/// The dialler, or another app, comes before this one, and goes away again.
Future<void> goBehind(WidgetTester tester) async {
  for (final state in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]) {
    tester.binding.handleAppLifecycleStateChanged(state);
  }
  await wait(tester, 100);
}

Future<void> comeBack(WidgetTester tester) async {
  for (final state in [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
    tester.binding.handleAppLifecycleStateChanged(state);
  }
  await wait(tester, 1200);
}

/// The round button without a word on it.
Future<void> pressHelp(WidgetTester tester) async {
  final button = find.byWidgetPredicate(
    (widget) => widget is Semantics && widget.properties.label == 'طوارئ',
  );
  expect(button, findsWidgets);
  await tester.tap(button.last);
  await wait(tester, 1100);
}

bool hasHelp() => find
    .byWidgetPredicate((widget) => widget is Semantics && widget.properties.label == 'طوارئ')
    .evaluate()
    .isNotEmpty;
