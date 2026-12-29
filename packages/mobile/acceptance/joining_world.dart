// S-017: what the tests of an applicant share: a phone with a camera and a gallery, a folder that is really on this
// computer, and a small Nawaina that takes an application like the real one and whose line can be cut. The real
// server and a real phone are in joining_ride.dart.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:clock/clock.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:image/image.dart' as pictures;
import 'package:nawaina_mobile/nawaina_mobile.dart';
import 'package:nawaina_mobile/src/captain/joining/paper_phone.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'captain_world.dart' show CaptainPhone, CaptainWorld;
import 'customer_world.dart' show Json, press, requestId, screen, shows;

export 'customer_world.dart' show Json, close, loadFont, press, screen, shows, wait;

const joiningConsent = '2026-12-29';

/// What each paper is called, and how many pictures it has, in the order in which the app asks for them.
const papers = {
  'portrait': ('صورتك الشخصية', 1),
  'identityCard': ('الهوية', 2),
  'drivingLicence': ('رخصة القيادة', 2),
  'criminalRecord': ('ورقة «لا حكم عليه»', 1),
  'carPapers': ('أوراق السيارة', 2),
  'insurance': ('تأمين السيارة', 1),
  'carPhotos': ('صور السيارة', 4),
  'transportPermit': ('تصريح النقل بالتطبيق', 1),
  'ownerConsent': ('موافقة صاحب السيارة', 1),
  'ownerIdentityCard': ('هوية صاحب السيارة', 2),
};

/// The camera and the gallery of this phone. Every picture has a colour of its own, by which the tests know it.
class PapersPhone implements PaperPhone {
  /// The person did not let Nawaina use the camera.
  bool isLocked = false;

  /// How often the app asked for the camera.
  int opened = 0;

  /// How often the app led to the settings of the phone.
  int settings = 0;

  /// Which pictures were taken or chosen, one after the other: the number is their colour.
  final taken = <int>[];
  int chosen = 0;

  Uint8List _next() {
    taken.add(taken.length + 1);
    return pictureOf(taken.last);
  }

  /// Red says which picture it is. Portrait, as a phone is held.
  static Uint8List pictureOf(int number) => pictures.encodeJpg(
    pictures.fill(pictures.Image(width: 90, height: 160), color: pictures.ColorRgb8(number * 10, 80, 160)),
    quality: 95,
  );

  /// Which picture this one was before the app made it smaller.
  static int numberOf(String base64Picture) {
    final picture = pictures.decodeJpg(base64Decode(base64Picture))!;
    return (picture.getPixel(picture.width ~/ 2, picture.height ~/ 2).r / 10).round();
  }

  @override
  Future<PaperCamera> open({required bool isFront}) async {
    opened += 1;
    if (isLocked) throw const CameraLocked();
    return _Camera(_next);
  }

  @override
  Future<Uint8List?> choose() async {
    chosen += 1;
    return _next();
  }

  @override
  Future<void> openSettings() async => settings += 1;
  @override
  Future<void> forgetOriginals() async {}
}

class _Camera implements PaperCamera {
  _Camera(this._next);
  final Uint8List Function() _next;

  @override
  double get shape => 9 / 16;
  @override
  Widget view() => const ColoredBox(color: Color(0xFF44505C));
  @override
  Future<Uint8List> take() async => _next();
  @override
  Future<void> close() async {}
}

/// One paper as the server has it.
class Paper {
  String state = 'missing';
  String? reason;
  final parts = <int, int>{};
}

/// A Nawaina in this process, as an applicant sees it. After the activation it is the one of the captains.
class JoiningWorld {
  final captain = CaptainWorld()..me = {'firstName': 'فادي', 'lastName': 'سلوم', 'number': '+963944000123'};

  bool get isCut => captain.isCut;
  void cut() => captain.cut();
  void restore() => captain.restore();

  String? losesAnswerTo;
  final refusals = <String, (int, Json)>{};
  final slow = <String, Duration>{};

  /// Reaches Nawaina only after this long.
  final late = <String, Duration>{};
  final requests = <http.Request>[];

  /// Nobody, a draft, a sent application, a rejected one, or a captain.
  String? state;
  bool isOver = false;
  String? overBecause;
  String? firstName, lastName, reason;
  Json? car;
  Json? interview;
  bool hasConsent = false, isMet = false;
  Map<String, Paper> own = {};
  String? officeAddress = 'أعزاز، شارع مخترع 1';
  String? officeHours = 'من 9:00 إلى 17:00';
  int draftKeptDays = 30;
  int criminalRecordMonths = 3;

  /// Every picture that did something here: paper, side and which picture it was.
  final arrived = <(String, int, int)>[];
  final _done = <String, http.Response>{};

  /// Fadi with the yellow taxi of somebody else, who needs nine papers.
  void begun({String as = 'draft', String papersAre = 'missing'}) {
    state = as;
    firstName = 'فادي';
    lastName = 'سلوم';
    car = {'type': 'taxi', 'model': 'كيا ريو 2012', 'colour': 'أصفر', 'plate': 'حلب 156640', 'isOwn': false};
    own = {for (final kind in needed) kind: Paper()..state = papersAre};
    if (papersAre != 'missing') {
      for (final MapEntry(key: kind, value: paper) in own.entries) {
        for (var part = 1; part <= papers[kind]!.$2; part += 1) {
          paper.parts[part] = 0;
        }
      }
    }
  }

  List<String> get needed => car == null
      ? const []
      : [
          for (final kind in papers.keys)
            if (!(kind == 'transportPermit' && car!['type'] == 'taxi') &&
                !(kind.startsWith('owner') && car!['isOwn'] == true))
              kind,
        ];

  Json get joining => {
    ...{'state': state, 'firstName': firstName, 'lastName': lastName, 'car': car, 'reason': reason},
    'papers': [
      if (state != 'activated')
        for (final kind in needed)
          {
            ...{'kind': kind, 'state': own[kind]!.state, 'pictures': papers[kind]!.$2},
            ...{'arrived': own[kind]!.parts.keys.toList()..sort(), 'reason': own[kind]!.reason},
          },
    ],
    ...{'hasConsent': hasConsent, 'interview': interview, 'isMet': isMet},
    'sentAt': state == 'draft' ? null : clock.now().toUtc().toIso8601String(),
    ...{'officeAddress': officeAddress, 'officeHours': officeHours, 'draftKeptDays': draftKeptDays},
    ...{'rejectedKeptDays': 30, 'criminalRecordMonths': criminalRecordMonths},
  };

  late final client = MockClient.streaming((request, body) async {
    // Whoever hangs up is heard behind this one too.
    final hangsUp = request is http.Abortable ? request.abortTrigger : null;
    final whole = http.AbortableRequest(request.method, request.url, abortTrigger: hangsUp)
      ..headers.addAll(request.headers)
      ..bodyBytes = await body.toBytes();
    final path = request.url.path.replaceFirst('/v1/', '');
    if (!path.startsWith('joining') &&
        !path.startsWith('sign-in') &&
        (state == 'activated' || path == 'home')) {
      return captain.client.send(whole);
    }
    if (isCut) throw const SocketException('cut');
    requests.add(whole);
    final name = '${request.method} $path';
    if (late[name] case final long?) await Future<void>.delayed(long);
    final answer = request.method == 'GET'
        ? _of(name, whole)
        : _done[_keyOf(whole)] ?? (_done[_keyOf(whole)] = _of(name, whole));
    if (answer.statusCode >= 400) _done.remove(_keyOf(whole));
    if (slow[name] case final long?) await Future<void>.delayed(long);
    if (losesAnswerTo != null && name.startsWith(losesAnswerTo!)) {
      losesAnswerTo = null;
      throw const SocketException('the answer is lost');
    }
    return http.StreamedResponse(Stream.value(answer.bodyBytes), answer.statusCode, headers: answer.headers);
  });

  static String _keyOf(http.Request request) => request.headers.entries
      .firstWhere((one) => one.key.toLowerCase() == 'idempotency-key', orElse: () => const MapEntry('', ''))
      .value;

  Iterable<http.Request> to(String name) =>
      requests.where((request) => '${request.method} ${request.url.path.replaceFirst('/v1/', '')}' == name);
  Json bodyOf(http.Request request) => jsonDecode(request.body) as Json;

  http.Response _json(int status, Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);
  http.Response _problem(int status, String code, [Json more = const {}]) => _json(status, {
    ...{'type': 'about:blank', 'title': code, 'status': status, 'code': code, 'requestId': requestId},
    ...more,
  });
  late final _notHere = _problem(409, 'transition_refused');

  http.Response _of(String name, http.Request request) {
    final refused = refusals[name];
    if (refused != null) return _problem(refused.$1, refused.$2['code'] as String, refused.$2);
    final body = request.body.isEmpty ? <String, dynamic>{} : bodyOf(request);
    switch (name) {
      case 'POST sign-in/codes':
        return _json(201, {
          'number': body['number'],
          'expiresAt': clock.now().add(const Duration(minutes: 5)).toUtc().toIso8601String(),
        });
      case 'POST sign-in/sessions':
        if (state == 'activated') return _json(201, {'token': 'a-session', 'person': captain.me});
        return _json(201, {
          ...{'token': state == null ? 'a-form' : 'a-session', 'person': null},
          // As the contract says it: absent, and not null, for somebody new.
          if (state != null) 'joining': joining,
        });
      case 'DELETE sign-in/sessions/current':
        return http.Response('', 204);
      case 'POST joining' when state == null:
        state = 'draft';
        isOver = false;
        return _json(201, {'token': 'a-session', 'person': null, 'joining': joining});
    }
    if (isOver || state == null) {
      return _problem(401, 'signed_out', {'reason': ?overBecause});
    }
    if (state == 'activated' && name != 'GET joining') return _problem(409, 'application_closed');
    if (RegExp(r'^PUT joining/documents/(\w+)/pictures/(\d)$').firstMatch(name) case final match?) {
      return _photograph(match[1]!, int.parse(match[2]!), body['picture'] as String);
    }
    switch (name) {
      case 'GET joining':
        break;
      case 'PUT joining':
        if (state != 'draft') return _notHere;
        final before = car;
        firstName = body['firstName'] as String;
        lastName = body['lastName'] as String;
        car = body['car'] as Json?;
        final isSame =
            '${before?['plate']}'.replaceAll(' ', '') == '${car?['plate']}'.replaceAll(' ', '') &&
            before?['type'] == car?['type'] &&
            before?['isOwn'] == car?['isOwn'];
        const mine = {'portrait', 'identityCard', 'drivingLicence', 'criminalRecord'};
        own = {
          for (final kind in needed) kind: (isSame || mine.contains(kind) ? own[kind] : null) ?? Paper(),
        };
      case 'POST joining/consents':
        if (body['isGiven'] as bool) {
          hasConsent = true;
        } else {
          hasConsent = false;
          own['criminalRecord'] = Paper()..state = 'toBring';
        }
      case 'POST joining/send':
        const ready = {'sent', 'accepted', 'toBring'};
        if (!own.values.every((paper) => ready.contains(paper.state))) return _notHere;
        state = 'sent';
      case 'POST joining/again':
        state = 'draft';
        reason = null;
        own = {
          for (final MapEntry(key: kind, value: paper) in own.entries)
            kind: paper.state == 'accepted' && kind != 'carPhotos' && kind != 'criminalRecord'
                ? paper
                : Paper(),
        };
      case 'DELETE joining':
        over();
        return http.Response('', 204);
      default:
        return _problem(404, 'not_found');
    }
    return _json(200, joining);
  }

  http.Response _photograph(String kind, int part, String picture) {
    final paper = own[kind];
    if (paper == null) return _notHere;
    if (kind == 'criminalRecord' && !hasConsent) return _notHere;
    if (state == 'sent' && (paper.state == 'sent' || paper.state == 'accepted')) return _notHere;
    if (paper.state != 'arriving' && !(state == 'draft' && paper.state == 'sent')) paper.parts.clear();
    paper
      ..parts[part] = PapersPhone.numberOf(picture)
      ..reason = null
      ..state = paper.parts.length == papers[kind]!.$2 ? 'sent' : 'arriving';
    arrived.add((kind, part, paper.parts[part]!));
    return _json(200, joining);
  }

  // --- what the office does

  void over([String? because]) {
    isOver = true;
    overBecause = because;
    state = null;
    firstName = lastName = null;
    car = interview = null;
    own = {};
  }

  void sendBack(String kind, String why) => own[kind]!
    ..state = 'sentBack'
    ..reason = why;
  void meet(DateTime at, {String? note}) => interview = {'at': at.toUtc().toIso8601String(), 'note': note};
  void reject(String why) {
    state = 'rejected';
    reason = why;
  }

  void activate() => state = 'activated';
}

class Applicant {
  Applicant(this.tester, this.world, this.phone, this.folder, this.work);
  final WidgetTester tester;
  final JoiningWorld world;
  final PapersPhone phone;
  final Directory folder;
  final CaptainPhone work;

  /// Every file with a picture in it, wherever the app put it.
  Future<int> picturesOnThePhone() async => (await tester.runAsync(() async {
    var count = 0;
    await for (final file in folder.list(recursive: true)) {
      if (file is! File) continue;
      final head = (await file.readAsBytes()).take(3).toList();
      if (head.length == 3 && head[0] == 0xFF && head[1] == 0xD8) count += 1;
    }
    return count;
  }))!;
}

/// Time passes, for the app and for the files and the threads of this computer.
Future<void> settle(WidgetTester tester, int milliseconds) async {
  for (var passed = 0; passed < milliseconds; passed += 20) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 1)));
    await tester.pump(const Duration(milliseconds: 20));
  }
}

/// Until this is so. Says what stood on the screen when it never was.
Future<void> until(WidgetTester tester, String what, bool Function() isSo) async {
  for (var turn = 0; turn < 600; turn += 1) {
    if (isSo()) return;
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 5)));
    await tester.pump(const Duration(milliseconds: 50));
  }
  fail('$what: never.\n${screen(tester)}');
}

/// Opens the captain app on a phone of 360 × 640. With [again] everything that the phone kept is still there. Without
/// [isIn] nobody is signed in.
Future<Applicant> openJoining(
  WidgetTester tester, {
  JoiningWorld? world,
  Applicant? again,
  bool isIn = true,
  Brightness setting = Brightness.light,
  double textSize = 1,
  bool still = false,
}) async {
  tester.view
    ..physicalSize = const Size(360, 640)
    ..devicePixelRatio = 1;
  tester.platformDispatcher
    ..platformBrightnessTestValue = setting
    ..textScaleFactorTestValue = textSize
    ..accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: still);
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  final app =
      again ??
      Applicant(
        tester,
        world ?? JoiningWorld(),
        PapersPhone(),
        Directory.systemTemp.createTempSync('nawaina-papers-'),
        CaptainPhone(tester),
      );
  if (again == null) {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({'installed': true});
    addTearDown(() => app.folder.deleteSync(recursive: true));
  }
  app.work.listen();
  paperPhone = app.phone;
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
    const MethodChannel('plugins.flutter.io/path_provider'),
    (_) async => app.folder.path,
  );
  final whole = await tester.runAsync(() => nawaina(MobileApp.captain, app.world.client));
  await tester.pumpWidget(whole!);
  addTearDown(() => tester.pumpWidget(const SizedBox()));
  await settle(tester, 1200);
  if (again == null && isIn) await comeIn(tester);
  return app;
}

/// Number and code.
Future<void> comeIn(WidgetTester tester) async {
  await tester.enterText(find.byType(EditableText).first, '0944000123');
  await settle(tester, 600);
  await press(tester, 'أرسل الرمز');
  await settle(tester, 1000);
  for (final digit in '123456'.split('')) {
    final key = find.byKey(ValueKey('key-$digit')).last;
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pump(const Duration(milliseconds: 30));
  }
  await settle(tester, 2600);
}

/// Every picture of the paper whose camera is open.
Future<void> takeParts(WidgetTester tester, int parts) async {
  for (var part = 1; part <= parts; part += 1) {
    await press(tester, 'صوّر');
    final button = part < parts ? 'واضحة، التالية' : 'واضحة، أرسلها';
    await until(tester, 'the picture is shown', () => shows(button).evaluate().isNotEmpty);
    await settle(tester, 300);
    await sayClear(tester, button);
  }
}

/// Says that the picture is clear, and waits until the phone has kept it: a busy computer needs longer than any
/// fixed time.
Future<void> sayClear(WidgetTester tester, String button) async {
  await press(tester, button);
  await until(tester, 'the picture is kept', () => shows('أعد التصوير').evaluate().isEmpty);
  await settle(tester, 700);
}

/// Follows the big button through these papers.
Future<void> photograph(WidgetTester tester, List<String> kinds, {bool isFirst = false}) async {
  for (final (index, kind) in kinds.indexed) {
    final (name, parts) = papers[kind]!;
    final button = '${isFirst && index == 0 ? 'ابدأ' : 'التالية'}: $name';
    await until(tester, button, () => shows(button).evaluate().isNotEmpty);
    await settle(tester, 300);
    await press(tester, button);
    await settle(tester, 700);
    if (kind == 'criminalRecord' && shows('صوّر').evaluate().isEmpty) {
      await press(tester, 'أوافق أن تحفظ نوينا صورة هذه الورقة لهذا السبب فقط.');
      await settle(tester, 300);
      await press(tester, 'أوافق وأصوّرها');
      await settle(tester, 1300);
    }
    await takeParts(tester, parts);
  }
}
