// S-009: what the two apps show and send while somebody signs in, by day and by night. What needs a
// real phone and a real server is in sign_in.dart beside this file.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/src/app.dart';
import 'package:nawaina_mobile/src/customer/map_scene.dart' show mapEngine;
import 'package:shared_preferences/shared_preferences.dart';

import 'pictures.dart';

const _requestId = '01981111-2222-7333-8444-555555555555';
const _notReachable = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';
const _khaled = {'firstName': 'خالد', 'lastName': 'الحسن', 'number': '+963944000123'};

http.Response _json(int status, Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);
http.Response _problem(int status, String code, [Map<String, Object> more = const {}]) => _json(status, {
  'type': 'about:blank',
  'title': code,
  'status': status,
  'code': code,
  'requestId': _requestId,
  ...more,
});

final _sent = _json(201, {'number': '+963944000123', 'expiresAt': '2026-12-26T12:05:00.000Z'});
final _newPerson = _json(201, {'token': 'a-token-for-the-form', 'person': null});
final _entered = _json(201, {'token': 'a-token-of-a-session', 'person': _khaled});

typedef _Answer = FutureOr<http.Response> Function();

/// What the app sent, and what it is answered. Each address has its answers in turn.
class _Server {
  _Server(this.answers);
  final Map<String, List<_Answer>> answers;
  final requests = <http.Request>[];

  late final client = MockClient((request) async {
    final what = '${request.method} ${request.url.path.replaceFirst('/v1/', '')}';
    requests.add(request);
    final next = answers[what];
    if (next == null || next.isEmpty) throw SocketException('no answer to $what');
    return next.removeAt(0)();
  });

  List<http.Request> to(String path) => [
    for (final request in requests)
      if (request.url.path == '/v1/$path') request,
  ];
  Map<String, dynamic> bodyOf(http.Request request) => jsonDecode(request.body) as Map<String, dynamic>;
}

String _plain(String text) => text.replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '');
String _screen(WidgetTester tester) => tester
    .renderObjectList<RenderParagraph>(find.byType(RichText))
    .map((paragraph) => _plain(paragraph.text.toPlainText()).replaceAll('\n', ' '))
    .join('\n');
Finder _shows(String text) => find.byWidgetPredicate(
  (widget) => widget is RichText && _plain(widget.text.toPlainText()).replaceAll('\n', ' ') == text,
);

/// Time passes in small steps, as on a phone.
Future<void> _wait(WidgetTester tester, int milliseconds) async {
  for (var passed = 0; passed < milliseconds; passed += 20) {
    await tester.pump(const Duration(milliseconds: 20));
  }
}

Future<void> _press(WidgetTester tester, String button) async {
  expect(_shows(button), findsOneWidget, reason: _screen(tester));
  await tester.ensureVisible(_shows(button));
  await tester.pump();
  await tester.tap(_shows(button));
  await tester.pump();
}

Future<void> _type(WidgetTester tester, String text, {int field = 0}) async {
  final place = find.byType(EditableText).at(field);
  await tester.ensureVisible(place);
  await tester.enterText(place, text);
  await _wait(tester, 600);
}

/// Who is in stands on the page of the account, behind a tab (S-013, S-014). A captain prepares the phone first.
Future<void> _account(WidgetTester tester, [MobileApp app = MobileApp.customer]) async {
  if (app == MobileApp.captain) {
    await _press(tester, 'هاتفي جاهز');
    await _wait(tester, 1000);
  }
  await _press(tester, 'حسابي');
  await _wait(tester, 700);
}

/// On the keys of the app itself.
Future<void> _code(WidgetTester tester, String code) async {
  for (final digit in code.split('')) {
    await tester.ensureVisible(find.byKey(ValueKey('key-$digit')));
    await tester.tap(find.byKey(ValueKey('key-$digit')));
    await tester.pump(const Duration(milliseconds: 20));
  }
  await tester.pump();
}

/// What is on the screen, point by point.
Future<Color Function(Offset)> _look(WidgetTester tester) async {
  // ignore: deprecated_member_use
  final view = tester.binding.renderViews.first;
  final layer = view.debugLayer! as OffsetLayer;
  return (await tester.runAsync(() async {
    final image = await layer.toImage(view.paintBounds);
    final points = (await image.toByteData(format: ui.ImageByteFormat.rawRgba))!;
    final (width, height) = (image.width, image.height);
    image.dispose();
    return (Offset place) {
      final (x, y) = (place.dx.floor().clamp(0, width - 1), place.dy.floor().clamp(0, height - 1));
      final point = points.getUint32((y * width + x) * 4);
      return Color((point >> 8) | ((point & 0xFF) << 24));
    };
  }))!;
}

double _contrast(Color one, Color other) {
  final (a, b) = (one.computeLuminance(), other.computeLuminance());
  return ((a > b ? a : b) + 0.05) / ((a > b ? b : a) + 0.05);
}

/// Every text is inside the screen or can be scrolled there, is not cut, and can be read.
Future<void> _complete(WidgetTester tester, String state) async {
  await picture(tester, state);
  for (final element in find.byType(RichText).evaluate().toList()) {
    if (!element.mounted) continue;
    // What is further down counts too. What is behind a sheet or only drawn does not.
    await Scrollable.ensureVisible(element, alignment: 0.5);
    await tester.pump();
    if (!element.mounted) continue;
    if (find.byElementPredicate((one) => one == element).hitTestable().evaluate().isEmpty) continue;
    final paragraph = element.renderObject! as RenderParagraph;
    final text = _plain(paragraph.text.toPlainText());
    if (text.trim().isEmpty) continue;
    final reason = '$state: «$text»';
    if (RegExp('[\u0621-\u064a]').hasMatch(text)) {
      expect(paragraph.textDirection, TextDirection.rtl, reason: reason);
    }
    expect(paragraph.didExceedMaxLines, isFalse, reason: reason);
    final wanted = paragraph.getMaxIntrinsicHeight(paragraph.size.width);
    expect(paragraph.size.height, greaterThanOrEqualTo(wanted - 0.5), reason: reason);
    final box = paragraph.localToGlobal(Offset.zero) & paragraph.size;
    expect(box.left, greaterThanOrEqualTo(0), reason: reason);
    expect(box.right, lessThanOrEqualTo(360), reason: reason);
    expect(box.top, greaterThanOrEqualTo(0), reason: reason);
    expect(box.bottom, lessThanOrEqualTo(640), reason: reason);
    final at = await _look(tester);
    final colour = paragraph.text.style?.color;
    if (colour != null && colour.a == 1) {
      // Beside the text: a corner of its box may lie on a letter, or outside a round button.
      expect(_contrast(colour, at(box.centerRight + const Offset(3, 0))), greaterThan(4.4), reason: reason);
    }
  }
}

void main() {
  setUpAll(() async {
    // The home of a customer shows a map (S-013), and a test has no graphics for a real one.
    mapEngine = (_, _) => const SizedBox.expand();
    final font = File('fonts/Alexandria.ttf').readAsBytes().then(ByteData.sublistView);
    await (FontLoader('packages/nawaina_mobile/Alexandria')..addFont(font)).load();
    showPhone();
  });

  /// Opens an app on a phone of 360 × 640. A person signed in before when [kept] says so.
  Future<_Server> open(
    WidgetTester tester, {
    MobileApp app = MobileApp.customer,
    Map<String, List<_Answer>> answers = const {},
    Map<String, String> kept = const {},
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
    FlutterSecureStorage.setMockInitialValues({...kept});
    SharedPreferences.setMockInitialValues({'installed': true});
    final server = _Server({
      for (final MapEntry(:key, :value) in answers.entries) key: [...value],
    });
    await tester.pumpWidget(await nawaina(app, server.client));
    await _wait(tester, 1000);
    // Whatever still moves ends with the test.
    addTearDown(() => tester.pumpWidget(const SizedBox()));
    return server;
  }

  /// As far as the page for the code.
  Future<void> askForCode(WidgetTester tester, [String typed = '0944000123']) async {
    await _type(tester, typed);
    await _press(tester, 'أرسل الرمز');
    await _wait(tester, 1000);
    expect(_screen(tester), contains('اكتب الرمز'));
  }

  Future<Map<String, String>> kept() => const FlutterSecureStorage().readAll();

  /// What an app keeps after it was entered on this phone, made by the app itself.
  Future<Map<String, String>> entered(WidgetTester tester, MobileApp app) async {
    await open(
      tester,
      app: app,
      still: true,
      answers: {
        'POST sign-in/codes': [() => _sent],
        'POST sign-in/sessions': [() => _entered],
      },
    );
    await askForCode(tester);
    await _code(tester, '123456');
    await _wait(tester, 1500);
    final now = await kept();
    expect(now.values.join(), contains('a-token-of-a-session'));
    await tester.pumpWidget(const SizedBox());
    return now;
  }

  group('the number', () {
    for (final typed in ['0944000123', '٠٩٤٤ ٠٠٠ ١٢٣', '944000123', '00963944000123', '+963 944 000 123']) {
      testWidgets('AC-1 «$typed» is shown complete before it is sent, and sent clean', (tester) async {
        final server = await open(
          tester,
          answers: {
            'POST sign-in/codes': [() => _sent],
          },
        );
        await _type(tester, typed);
        expect(_screen(tester), contains('نرسل رسالة إلى +963 944 000 123'));
        expect(server.requests, isEmpty);
        await _press(tester, 'أرسل الرمز');
        await _wait(tester, 1000);
        expect(server.bodyOf(server.to('sign-in/codes').single), {
          'number': '+963944000123',
          'app': 'customer',
        });
        expect(_screen(tester), contains('+963 944 000 123'));
      });
    }

    testWidgets('AC-1 a missing part is said, and nothing is sent', (tester) async {
      final server = await open(tester);
      expect(_shows('اكتب رقمك أولًا'), findsOneWidget);
      await _type(tester, '0944');
      expect(_screen(tester), contains('بقي 6 أرقام'));
      await _press(tester, 'أكمل رقمك أولًا');
      await _wait(tester, 500);
      expect(server.requests, isEmpty);
    });

    testWidgets('AC-2 a landline is asked about, and sent all the same', (tester) async {
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => _sent],
        },
      );
      await _type(tester, '0212000123');
      expect(_screen(tester), contains('لا نعرف أرقام جوال في سوريا تبدأ بـ 021. راجع أول الرقم.'));
      // AC-1: complete before it is sent.
      expect(_screen(tester), contains('نرسل رسالة إلى +963 21 200 0123'));
      await _press(tester, 'الرقم صحيح، أرسل الرمز');
      await _wait(tester, 1000);
      expect(server.bodyOf(server.to('sign-in/codes').single)['number'], '+963212000123');
    });

    for (final (typed, sentence) in [
      ('09440001234', 'الرقم أطول من أرقام سوريا.'),
      ('0644000123', 'لا نعرف أرقام جوال في سوريا تبدأ بـ 064. راجع أول الرقم.'),
    ]) {
      testWidgets('AC-2 «$typed» is explained and not sent', (tester) async {
        final server = await open(tester);
        await _type(tester, typed);
        expect(_screen(tester), contains(sentence));
        await _press(tester, 'راجع الرقم أولًا');
        await _wait(tester, 500);
        expect(server.requests, isEmpty);
      });
    }

    testWidgets('AC-1 AC-12 another country is found by name and by code', (tester) async {
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => _sent],
        },
      );
      await _press(tester, '+963');
      await _wait(tester, 600);
      expect(_screen(tester), contains('اختر الدولة'));
      await _type(tester, 'لا مكان كهذا', field: 1);
      expect(_screen(tester), contains('لا توجد دولة بهذا الاسم. جرّب الرمز، مثل 963.'));
      await _type(tester, '49', field: 1);
      expect(_shows('ألمانيا'), findsOneWidget);
      // Without the hamza, as people type.
      await _type(tester, 'المانيا', field: 1);
      await _press(tester, 'ألمانيا');
      await _wait(tester, 800);
      await _type(tester, '015112345678');
      expect(_screen(tester), contains('+49 1511 2345678'));
      await _press(tester, 'أرسل الرمز');
      await _wait(tester, 1000);
      expect(server.bodyOf(server.to('sign-in/codes').single)['number'], '+4915112345678');
    });

    for (final (reason, sentence) in [
      ('number', 'أرسلنا اليوم كل الرسائل المسموحة لهذا الرقم. جرّب غدًا.'),
      ('shared', 'لا نستطيع إرسال رمز الآن. جرّب بعد ساعة.'),
    ]) {
      testWidgets('AC-5 too many messages ($reason) is said on the page of the number', (tester) async {
        await open(
          tester,
          answers: {
            'POST sign-in/codes': [
              () => _problem(429, 'too_many_messages', {'reason': reason}),
            ],
          },
        );
        await _type(tester, '0944000123');
        await _press(tester, 'أرسل الرمز');
        await _wait(tester, 800);
        expect(_screen(tester), contains(sentence));
        expect(_screen(tester), isNot(contains('اكتب الرمز')));
      });
    }

    testWidgets('AC-6 a number that is no captain is told so', (tester) async {
      final server = await open(
        tester,
        app: MobileApp.captain,
        answers: {
          'POST sign-in/codes': [() => _problem(403, 'not_a_captain')],
        },
      );
      expect(_screen(tester), contains('أهلًا بك كابتن'));
      await _type(tester, '0944000123');
      await _press(tester, 'أرسل الرمز');
      await _wait(tester, 800);
      expect(server.bodyOf(server.requests.single)['app'], 'captain');
      expect(_screen(tester), contains('هذا الرقم ليس لكابتن في نوينا. تأكد منه، أو اتصل بنا.'));
    });

    testWidgets('AC-12 INV-11 offline is explained, and the retry carries the same key', (tester) async {
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => throw const SocketException('cut'), () => _sent],
        },
      );
      await _type(tester, '0944000123');
      await _press(tester, 'أرسل الرمز');
      await _wait(tester, 500);
      expect(_screen(tester), contains(_notReachable));
      await _press(tester, 'أرسل الرمز');
      await _wait(tester, 1000);
      expect(_screen(tester), contains('اكتب الرمز'));
      final keys = server.requests.map((request) => request.headers['Idempotency-Key']).toSet();
      expect(keys, hasLength(1));
      expect(keys.single, isNotNull);
    });

    testWidgets('AC-12 two presses while the answer is under way send one request', (tester) async {
      final answer = Completer<http.Response>();
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => answer.future],
        },
      );
      await _type(tester, '0944000123');
      await _press(tester, 'أرسل الرمز');
      await _wait(tester, 500);
      await tester.tap(_shows('أرسل الرمز'), warnIfMissed: false);
      await _wait(tester, 500);
      expect(server.requests, hasLength(1));
      answer.complete(_sent);
      await _wait(tester, 1000);
      expect(_screen(tester), contains('اكتب الرمز'));
    });
  });

  group('the code', () {
    testWidgets('AC-4 a wrong code shakes the boxes and says how many tries are left', (tester) async {
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => _sent],
          'POST sign-in/sessions': [
            for (final triesLeft in [4, 2, 1]) () => _problem(401, 'code_wrong', {'triesLeft': triesLeft}),
            () => _problem(401, 'too_many_tries'),
          ],
        },
      );
      await askForCode(tester);
      await _code(tester, '111111');
      final places = <double>{};
      for (var passed = 0; passed < 380; passed += 20) {
        await tester.pump(const Duration(milliseconds: 20));
        places.add(tester.getTopLeft(find.byKey(const ValueKey('code-boxes'))).dx);
      }
      expect(places.length, greaterThan(5), reason: 'the boxes stand still: $places');
      await _wait(tester, 500);
      expect(_screen(tester), contains('الرمز غير صحيح. بقيت لك 4 محاولات.'));
      expect(server.bodyOf(server.to('sign-in/sessions').first), {
        'number': '+963944000123',
        'app': 'customer',
        'code': '111111',
      });
      await _code(tester, '222222');
      await _wait(tester, 900);
      expect(_screen(tester), contains('الرمز غير صحيح. بقيت لك محاولتان.'));
      await _code(tester, '333333');
      await _wait(tester, 900);
      expect(_screen(tester), contains('الرمز غير صحيح. بقيت لك محاولة واحدة.'));
      await _code(tester, '444444');
      await _wait(tester, 900);
      expect(_screen(tester), contains('توقف الرمز بعد 5 محاولات. اطلب رمزًا جديدًا.'));
      expect(_shows('أرسل رمزًا جديدًا'), findsOneWidget);
      // Each code is a new intention.
      final keys = server.to('sign-in/sessions').map((request) => request.headers['Idempotency-Key']);
      expect(keys.toSet(), hasLength(4));
    });

    testWidgets('AC-1 of S-027 the phone says which one it is, and signing in works without it', (
      tester,
    ) async {
      Future<Map<String, dynamic>> sent(String? id) async {
        const channel = MethodChannel('nawaina/phone');
        tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          channel,
          (call) async => call.method == 'id' ? id ?? (throw PlatformException(code: 'none')) : null,
        );
        addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel, null));
        final server = await open(
          tester,
          answers: {
            'POST sign-in/codes': [() => _sent],
            'POST sign-in/sessions': [() => _problem(401, 'code_expired')],
          },
        );
        await askForCode(tester);
        await _code(tester, '111111');
        await _wait(tester, 900);
        final body = server.bodyOf(server.to('sign-in/sessions').single);
        await tester.pumpWidget(const SizedBox());
        return body;
      }

      expect(await sent('9774d56d682e549c'), containsPair('phoneId', '9774d56d682e549c'));
      expect(await sent(null), isNot(contains('phoneId')));
    });

    testWidgets('AC-3 a code that is too old is said, and a new one can be asked for', (tester) async {
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => _sent, () => _sent],
          'POST sign-in/sessions': [() => _problem(401, 'code_expired')],
        },
      );
      await askForCode(tester);
      await _code(tester, '111111');
      await _wait(tester, 900);
      expect(_screen(tester), contains('انتهى وقت الرمز. اطلب رمزًا جديدًا.'));
      await _press(tester, 'أرسل رمزًا جديدًا');
      await _wait(tester, 500);
      expect(server.to('sign-in/codes'), hasLength(2));
    });

    testWidgets('AC-12 a new code can be asked for after 20 seconds, not before', (tester) async {
      await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => _sent, () => _sent],
        },
      );
      await askForCode(tester);
      expect(_shows('أرسل رمزًا جديدًا'), findsNothing);
      expect(_screen(tester), contains('اطلب رمزًا جديدًا بعد'));
      await tester.pump(const Duration(seconds: 20));
      await _wait(tester, 300);
      expect(_shows('أرسل رمزًا جديدًا'), findsOneWidget);
    });
  });

  group('who somebody is', () {
    testWidgets('AC-3 without the consent nothing is sent, with it the version goes along', (tester) async {
      final server = await open(
        tester,
        answers: {
          'POST sign-in/codes': [() => _sent],
          'POST sign-in/sessions': [() => _newPerson],
          'POST me': [() => _entered],
        },
      );
      await askForCode(tester);
      await _code(tester, '123456');
      await _wait(tester, 1500);
      expect(_screen(tester), contains('عرّفنا بنفسك'));
      await _type(tester, 'خالد');
      await _type(tester, 'الحسن', field: 1);
      await _press(tester, 'رجل');
      await _wait(tester, 400);
      await _press(tester, 'وافق أولًا لنكمل');
      await _wait(tester, 500);
      expect(server.to('me'), isEmpty);
      await _press(tester, 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.');
      await _wait(tester, 400);
      await _press(tester, 'ابدأ');
      await _wait(tester, 3000);
      final request = server.to('me').first;
      expect(request.headers['Authorization'], 'Bearer a-token-for-the-form');
      expect(server.bodyOf(request), {
        'firstName': 'خالد',
        'lastName': 'الحسن',
        'gender': 'man',
        'consentVersion': '2026-12-31',
      });
      await _account(tester);
      expect(_screen(tester), contains('خالد الحسن'));
      expect((await kept()).values.join(), contains('a-token-of-a-session'));
    });

    testWidgets('AC-7 the phone that was left says so at its next request and keeps nothing personal', (
      tester,
    ) async {
      final before = await entered(tester, MobileApp.customer);
      await open(
        tester,
        kept: before,
        answers: {
          'GET me': [
            () => _problem(401, 'signed_out', {'reason': 'other_phone'}),
          ],
        },
      );
      await _wait(tester, 1000);
      expect(_screen(tester), contains('دخلت من هاتف آخر، فخرجنا من هنا.'));
      expect(_shows('اكتب رقمك أولًا'), findsOneWidget);
      final left = (await kept()).values.join();
      for (final personal in ['خالد', 'الحسن', '944000123', 'a-token']) {
        expect(left, isNot(contains(personal)));
        expect(_screen(tester), isNot(contains(personal)));
      }
    });

    for (final app in MobileApp.values) {
      testWidgets('AC-8 the ${app.name} app opened again without internet is still signed in', (
        tester,
      ) async {
        final before = await entered(tester, app);
        await open(tester, app: app, kept: before);
        await _account(tester, app);
        expect(_screen(tester), contains('خالد الحسن'));
        expect(_shows('اكتب رقمك أولًا'), findsNothing);
        expect(await kept(), before);
      });
    }

    testWidgets('AC-7 an answer that is not ours does not sign anybody out', (tester) async {
      final before = await entered(tester, MobileApp.customer);
      await open(
        tester,
        kept: before,
        answers: {
          'GET me': [() => http.Response('<html>', 401)],
        },
      );
      await _wait(tester, 500);
      await _account(tester);
      expect(_screen(tester), contains('خالد الحسن'));
      expect(await kept(), before);
    });
  });

  group('the entrance', () {
    final answers = {
      'POST sign-in/codes': [() => _sent],
      'POST sign-in/sessions': [() => _entered],
    };

    for (final (app, greeting) in [
      (MobileApp.customer, 'أهلًا يا خالد'),
      (MobileApp.captain, 'أهلًا كابتن خالد'),
    ]) {
      testWidgets('AC-12 the ${app.name} app greets, and the way in takes 2300 ms', (tester) async {
        await open(tester, app: app, answers: answers);
        await askForCode(tester);
        await _code(tester, '123456');
        // The boxes turn green first.
        var waited = 0;
        while (!_screen(tester).contains(greeting)) {
          await _wait(tester, 20);
          expect(waited += 20, lessThan(2000), reason: _screen(tester));
        }
        await _wait(tester, 2100);
        expect(_screen(tester), contains(greeting));
        await _wait(tester, 400);
        expect(_screen(tester), isNot(contains(greeting)));
        await _account(tester, app);
        expect(_screen(tester), contains('خالد الحسن'));
      });
    }

    testWidgets('AC-12 with "reduce motion" the home page is there at once', (tester) async {
      await open(tester, answers: answers, still: true);
      await askForCode(tester);
      await _code(tester, '123456');
      await _wait(tester, 100);
      expect(_screen(tester), isNot(contains('أهلًا يا خالد')));
      await _account(tester);
      expect(_screen(tester), contains('خالد الحسن'));
    });
  });

  for (final setting in Brightness.values) {
    // The colours of the approved drawing, by hand.
    final paper = setting == Brightness.light ? const Color(0xFFF2F4F5) : const Color(0xFF16151B);
    for (final (app, sky) in [
      (MobileApp.customer, const Color(0xFFFFCF19)),
      (MobileApp.captain, const Color(0xFF1A1920)),
    ]) {
      testWidgets('AC-12 by ${setting.name} the ${app.name} app opens under its sky', (tester) async {
        await open(tester, app: app, setting: setting);
        final at = await _look(tester);
        expect(at(const Offset(180, 4)), sky);
        expect(at(const Offset(180, 632)), paper);
        for (final paragraph in tester.renderObjectList<RenderParagraph>(find.byType(RichText))) {
          final family = paragraph.text.style?.fontFamily;
          expect(family, 'packages/nawaina_mobile/Alexandria', reason: paragraph.text.toPlainText());
        }
      });

      for (final textSize in [1.0, 2.0]) {
        testWidgets('AC-12 by ${setting.name}, text × $textSize: every state of ${app.name} is complete', (
          tester,
        ) async {
          final (code, sheet) = (Completer<http.Response>(), Completer<http.Response>());
          await open(
            tester,
            app: app,
            setting: setting,
            textSize: textSize,
            answers: {
              'POST sign-in/codes': [
                () => throw const SocketException('cut'),
                () => _problem(429, 'too_many_messages', {'reason': 'number'}),
                () => code.future,
              ],
              'POST sign-in/sessions': [
                () => _problem(401, 'code_wrong', {'triesLeft': 4}),
                () => throw const SocketException('cut'),
                () => _newPerson,
              ],
              'POST me': [() => throw const SocketException('cut'), () => sheet.future],
            },
          );
          await _complete(tester, 'empty');
          await _type(tester, '0212000123');
          await _complete(tester, 'unknown range');
          await _type(tester, '0944000123');
          await _complete(tester, 'good');
          await _press(tester, 'أرسل الرمز');
          await _wait(tester, 600);
          expect(_screen(tester), contains(_notReachable));
          await _complete(tester, 'offline');
          await _press(tester, 'أرسل الرمز');
          await _wait(tester, 600);
          await _complete(tester, 'too many messages');
          await _press(tester, 'أرسل الرمز');
          await _wait(tester, 600);
          await _complete(tester, 'sending');
          code.complete(_sent);
          await _wait(tester, 1200);
          await _complete(tester, 'code');
          await _code(tester, '111111');
          await _wait(tester, 1000);
          await _complete(tester, 'wrong code');
          await _code(tester, '222222');
          await _wait(tester, 1000);
          expect(_screen(tester), contains(_notReachable));
          await _complete(tester, 'code, offline');
          if (app == MobileApp.captain) return;
          await _code(tester, '333333');
          await _wait(tester, 1600);
          await _complete(tester, 'about you');
          await _type(tester, 'خالد');
          await _type(tester, 'الحسن', field: 1);
          await _press(tester, 'رجل');
          await _press(tester, 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.');
          await _wait(tester, 600);
          await _press(tester, 'ابدأ');
          await _wait(tester, 600);
          await _complete(tester, 'about you, offline');
          await _press(tester, 'ابدأ');
          await _wait(tester, 600);
          await _complete(tester, 'about you, sending');
          sheet.complete(_entered);
          await _wait(tester, 3000);
          await _complete(tester, 'home');
        });
      }
    }
  }
}
