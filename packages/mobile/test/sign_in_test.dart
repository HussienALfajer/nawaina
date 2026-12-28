// What people do while they sign in that no acceptance test of S-009 names: going back, pasting,
// a line that drops while the code is checked, a keyboard that adds invisible signs.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/src/api.dart';
import 'package:nawaina_mobile/src/app.dart';
import 'package:shared_preferences/shared_preferences.dart';

http.Response _json(int status, Object body) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);
http.Response _refusal(int status, String code) => _json(status, {
  'type': 'about:blank',
  'title': code,
  'status': status,
  'code': code,
  'requestId': '01981111-2222-7333-8444-555555555555',
});
final _sent = _json(201, {'number': '+963944000123', 'expiresAt': '2026-12-26T12:05:00.000Z'});
final _newPerson = _json(201, {'token': 'a-token-for-the-form', 'person': null});
final _entered = _json(201, {
  'token': 'a-token-of-a-session',
  'person': {'firstName': 'خالد', 'lastName': 'الحسن', 'number': '+963944000123'},
});

const _notReachable = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';

String _plain(String text) => text.replaceAll(RegExp('[\u2066-\u2069]'), '').replaceAll('\n', ' ');
Finder _shows(String text) =>
    find.byWidgetPredicate((widget) => widget is RichText && _plain(widget.text.toPlainText()) == text);

Future<void> _wait(WidgetTester tester, int milliseconds) async {
  for (var passed = 0; passed < milliseconds; passed += 20) {
    await tester.pump(const Duration(milliseconds: 20));
  }
}

Future<void> _press(WidgetTester tester, Finder what) async {
  await tester.ensureVisible(what);
  await tester.pump();
  await tester.tap(what);
  await _wait(tester, 700);
}

Future<void> _code(WidgetTester tester, String code) async {
  for (final digit in code.split('')) {
    await tester.ensureVisible(find.byKey(ValueKey('key-$digit')));
    await tester.tap(find.byKey(ValueKey('key-$digit')));
    await tester.pump(const Duration(milliseconds: 20));
  }
  await _wait(tester, 1500);
}

void main() {
  setUpAll(() async {
    final font = File('fonts/Alexandria.ttf').readAsBytes().then(ByteData.sublistView);
    await (FontLoader('packages/nawaina_mobile/Alexandria')..addFont(font)).load();
  });

  final requests = <http.Request>[];
  List<Map<String, dynamic>> sentTo(String path) => [
    for (final request in requests)
      if (request.method == 'POST' && request.url.path.endsWith(path))
        jsonDecode(request.body) as Map<String, dynamic>,
  ];

  /// Opens an app without movement. Every address has its answers in turn, and then none.
  Future<void> open(
    WidgetTester tester,
    Map<String, List<FutureOr<http.Response> Function()>> answers, {
    MobileApp app = MobileApp.customer,
  }) async {
    requests.clear();
    tester.view
      ..physicalSize = const Size(360, 780)
      ..devicePixelRatio = 1;
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
      disableAnimations: true,
    );
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({'installed': true});
    final client = MockClient((request) async {
      requests.add(request);
      final next = answers[request.url.path.split('/').last];
      if (next == null || next.isEmpty) throw const SocketException('cut');
      return next.removeAt(0)();
    });
    await tester.pumpWidget(await nawaina(app, client));
    await _wait(tester, 600);
    addTearDown(() => tester.pumpWidget(const SizedBox()));
  }

  Future<void> askForCode(WidgetTester tester) async {
    await tester.enterText(find.byType(EditableText), '0944000123');
    await _wait(tester, 300);
    await _press(tester, _shows('أرسل الرمز'));
  }

  void copied(WidgetTester tester, String text) {
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async => switch (call.method) {
        'Clipboard.hasStrings' => {'value': true},
        'Clipboard.getData' => {'text': text},
        _ => null,
      },
    );
    addTearDown(
      () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
  }

  testWidgets('a code that was accepted is over: the same number gets a new message', (tester) async {
    await open(tester, {
      'codes': [() => _sent, () => _sent],
      'sessions': [() => _newPerson],
    });
    await askForCode(tester);
    await _code(tester, '123456');
    expect(_shows('عرّفنا بنفسك'), findsOneWidget);
    await _press(tester, find.bySemanticsLabel('رجوع'));
    await _press(tester, _shows('أرسل الرمز'));
    expect(sentTo('codes'), hasLength(2));
  });

  testWidgets('a code whose answer was lost stays, and is sent again with one press', (tester) async {
    await open(tester, {
      'codes': [() => _sent],
      'sessions': [() => throw const SocketException('cut'), () => _entered],
    });
    await askForCode(tester);
    await _code(tester, '123456');
    for (final digit in '123456'.split('')) {
      expect(
        find.descendant(of: find.byKey(const ValueKey('code-boxes')), matching: _shows(digit)),
        findsOneWidget,
      );
    }
    await _press(tester, _shows('أعد المحاولة'));
    expect([for (final body in sentTo('sessions')) body['code']], ['123456', '123456']);
    final keys = {
      for (final request in requests)
        if (request.url.path.endsWith('sessions')) request.headers['Idempotency-Key'],
    };
    expect(keys, hasLength(1), reason: 'INV-11: a retry carries the same key');
    await _wait(tester, 3000);
    expect(_shows('حسابي'), findsOneWidget);
  });

  testWidgets('typing over a code whose answer was lost begins a new one', (tester) async {
    await open(tester, {
      'codes': [() => _sent],
      'sessions': [() => throw const SocketException('cut'), () => _entered],
    });
    await askForCode(tester);
    await _code(tester, '123456');
    await _code(tester, '654321');
    expect([for (final body in sentTo('sessions')) body['code']], ['123456', '654321']);
    await _wait(tester, 2000);
  });

  testWidgets('a line that says nothing is given up after 15 seconds', (tester) async {
    final never = Completer<http.Response>();
    await open(tester, {
      'codes': [() => never.future, () => _sent],
      'sessions': [() => never.future],
    });
    await askForCode(tester);
    expect(_shows(_notReachable), findsNothing);
    await tester.pump(const Duration(seconds: 15));
    await _wait(tester, 500);
    expect(_shows(_notReachable), findsOneWidget);
    await _press(tester, _shows('أرسل الرمز'));
    await _code(tester, '123456');
    expect(_shows('نتأكد من الرمز…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 15));
    await _wait(tester, 500);
    expect(_shows(_notReachable), findsOneWidget);
  });

  testWidgets('a server without its database is named, and the same request goes again', (tester) async {
    await open(tester, {
      'codes': [() => _refusal(503, 'database_unavailable'), () => _sent],
      'sessions': [() => _refusal(503, 'database_unavailable'), () => _entered],
    });
    const said = 'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.';
    await askForCode(tester);
    expect(_shows(said), findsOneWidget);
    await _press(tester, _shows('أرسل الرمز'));
    await _code(tester, '123456');
    expect(_shows(said), findsOneWidget);
    await _press(tester, _shows('أعد المحاولة'));
    for (final path in ['codes', 'sessions']) {
      final keys = [
        for (final request in requests)
          if (request.url.path.endsWith(path)) request.headers['Idempotency-Key'],
      ];
      expect(keys, hasLength(2));
      expect(keys.toSet(), hasLength(1), reason: 'INV-11');
    }
    await _wait(tester, 2000);
  });

  testWidgets('nothing is pasted while a new code is on its way', (tester) async {
    final second = Completer<http.Response>();
    copied(tester, 'رمزك 123456');
    await open(tester, {
      'codes': [() => _sent, () => second.future],
      'sessions': [() => _refusal(401, 'code_expired')],
    });
    await askForCode(tester);
    await _wait(tester, 21000);
    expect(_shows('الصق الرمز المنسوخ'), findsOneWidget);
    await _press(tester, _shows('أرسل رمزًا جديدًا'));
    if (_shows('الصق الرمز المنسوخ').evaluate().isNotEmpty) {
      await _press(tester, _shows('الصق الرمز المنسوخ'));
    }
    expect(sentTo('sessions'), isEmpty);
    second.complete(_sent);
    await _wait(tester, 500);
  });

  testWidgets('a number is pasted out of a message with pictures and words', (tester) async {
    await open(tester, {
      'codes': [() => _sent],
    });
    await tester.enterText(find.byType(EditableText), '📞 رقمي: 0944 000 123 👍');
    await _wait(tester, 600);
    expect(tester.takeException(), isNull);
    await _press(tester, _shows('أرسل الرمز'));
    expect(sentTo('codes').single['number'], '+963944000123');
  });

  testWidgets('the signs of direction that a keyboard adds to a name are not sent', (tester) async {
    await open(tester, {
      'codes': [() => _sent],
      'sessions': [() => _newPerson],
      'me': [() => _entered],
    });
    await askForCode(tester);
    await _code(tester, '123456');
    await tester.enterText(find.byType(EditableText).first, '\u200fخالد\u200e ');
    await tester.enterText(find.byType(EditableText).last, '\u202bالحسن\u202c');
    await _wait(tester, 300);
    await _press(tester, _shows('رجل'));
    await _press(tester, _shows('أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.'));
    await _press(tester, _shows('ابدأ'));
    expect(sentTo('me').single, containsPair('firstName', 'خالد'));
    expect(sentTo('me').single, containsPair('lastName', 'الحسن'));
    await _wait(tester, 2000);
  });

  testWidgets('a birth date can be taken away again', (tester) async {
    await open(tester, {
      'codes': [() => _sent],
      'sessions': [() => _newPerson],
    });
    await askForCode(tester);
    await _code(tester, '123456');
    await _press(tester, _shows('تاريخ الميلاد'));
    expect(_shows('بلا تاريخ'), findsNothing);
    await _press(tester, _shows('15 آذار 1995'));
    await _press(tester, _shows('15 آذار 1995'));
    await _press(tester, _shows('بلا تاريخ'));
    expect(_shows('تاريخ الميلاد'), findsOneWidget);
  });

  testWidgets('another country takes the refusal of the number before away', (tester) async {
    await open(tester, {
      'codes': [() => _refusal(403, 'not_a_captain')],
    }, app: MobileApp.captain);
    await askForCode(tester);
    final refusal = _shows('هذا الرقم ليس لكابتن في نوينا. تأكد منه، أو اتصل بنا.');
    expect(refusal, findsOneWidget);
    await _press(tester, _shows('+963'));
    await _press(tester, find.byKey(const ValueKey('TR')));
    expect(refusal, findsNothing);
  });

  testWidgets('a plus alone finds every country', (tester) async {
    await open(tester, {});
    await _press(tester, _shows('+963'));
    await tester.enterText(find.byType(EditableText).last, '+');
    await _wait(tester, 300);
    expect(find.byKey(const ValueKey('SY')), findsOneWidget);
  });

  test('INV-11: the key of a message lasts only as long as a retry of it makes sense', () {
    final intention = Intention(lasts: const Duration(milliseconds: 30));
    final first = intention.keyFor('+963944000123');
    expect(intention.keyFor('+963944000123'), first);
    sleep(const Duration(milliseconds: 60));
    expect(intention.keyFor('+963944000123'), isNot(first));
  });
}
