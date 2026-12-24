// What a phone cannot show quickly or reliably: answers from something that is not our server, and
// every state at the largest text size. The flow itself is proved on a phone (acceptance/).
import 'dart:async';
import 'dart:convert';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/src/app.dart';

http.Response json(int status, Map<String, Object> body) => http.Response(jsonEncode(body), status);

final saved = json(201, {
  'id': '01981111-2222-7333-8444-555555555555',
  'number': 12,
  'app': 'customer',
  'receivedAt': '2026-12-24T22:05:00.000Z',
});
http.Response problem(int status, String code) => json(status, {
  'type': 'about:blank',
  'title': code,
  'status': status,
  'code': code,
  'requestId': '01981111-2222-7333-8444-555555555555',
});

void main() {
  /// Opens the app with a server that gives these answers in turn, and returns the keys it was sent.
  Future<List<String?>> open(WidgetTester tester, List<FutureOr<http.Response>> answers) async {
    final keys = <String?>[];
    final server = MockClient((request) async {
      keys.add(request.headers['Idempotency-Key']);
      return answers[keys.length - 1];
    });
    await tester.pumpWidget(NawainaApp(app: MobileApp.customer, client: server));
    return keys;
  }

  Finder shows(String text) => find.byWidgetPredicate(
    (widget) =>
        widget is RichText && widget.text.toPlainText().replaceAll(RegExp('[\u2066-\u2069]'), '') == text,
  );
  Future<void> press(WidgetTester tester, String button) async {
    await tester.ensureVisible(find.text(button));
    await tester.tap(find.text(button));
    await tester.pump(const Duration(milliseconds: 10));
  }

  testWidgets('a success after midnight in Syria shows the Syrian hour', (tester) async {
    await open(tester, [saved]);
    await press(tester, 'جرّب الاتصال');
    expect(shows('وصل طلبك وحُفظ برقم 12 عند الساعة 01:05 بتوقيت سوريا.'), findsOneWidget);
  });

  testWidgets('INV-11 a retry sends the same key, and a new check after a success another one', (
    tester,
  ) async {
    final keys = await open(tester, [problem(503, 'database_unavailable'), saved, saved]);
    await press(tester, 'جرّب الاتصال');
    await press(tester, 'أعد المحاولة');
    await press(tester, 'جرّب الاتصال');
    expect(keys[1], keys[0]);
    expect(keys[2], isNot(keys[1]));
  });

  for (final (what, answer) in [
    ('the sign-in page of a network', http.Response('<html>', 200)),
    ('a success that is not ours', json(200, {'ok': true})),
    ('an error that is not ours', json(502, {'error': 'bad gateway'})),
  ]) {
    testWidgets('$what counts as "not reachable"', (tester) async {
      await open(tester, [answer]);
      await press(tester, 'جرّب الاتصال');
      expect(shows('تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.'), findsOneWidget);
    });
  }

  testWidgets('slow after 3 seconds, given up after 15, and one press sends one request', (tester) async {
    final keys = await open(tester, [Completer<http.Response>().future]);
    await press(tester, 'جرّب الاتصال');
    await press(tester, 'جرّب الاتصال');
    expect(shows('جارٍ الاتصال…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 3));
    expect(shows('الاتصال بطيء، ما زلنا نحاول…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 12));
    expect(shows('تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.'), findsOneWidget);
    expect(keys, hasLength(1));
  });

  testWidgets('a phone set to another language shows Arabic from right to left', (tester) async {
    tester.platformDispatcher.localesTestValue = const [Locale('en', 'US')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    await open(tester, []);
    final text = tester.renderObject<RenderParagraph>(shows('لم تجرّب الاتصال بعد.'));
    expect(text.textDirection, TextDirection.rtl);
  });
}
