// S-003, AC-1 to AC-6: the whole flow on a phone, for both apps. `pnpm check:phone` starts it with a
// database and a server of its own. It holds the line between the two, and does here what a person
// with a cable, a slow network or the settings of the phone would do.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const _control = String.fromEnvironment('CONTROL_URL');

const _try = 'جرّب الاتصال';
const _retry = 'أعد المحاولة';
const _nothingYet = 'لم تجرّب الاتصال بعد.';
const _waiting = 'جارٍ الاتصال…';
const _slow = 'الاتصال بطيء، ما زلنا نحاول…';
const _notReachable = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';
const _databaseDown = 'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.';
const _unexpected = 'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز:';
final _success = RegExp(r'وصل طلبك وحُفظ برقم (\d+) عند الساعة (\d\d:\d\d) بتوقيت سوريا\.');

/// Asks `pnpm check:phone` to do something outside the app, over a line that is never cut.
Future<Map<String, dynamic>> _ask(String what, [Map<String, Object> how = const {}]) async {
  final client = HttpClient();
  try {
    final request = await client.postUrl(Uri.parse('$_control/$what'));
    request.write(jsonEncode(how));
    final response = await request.close();
    final answer = await response.transform(utf8.decoder).join();
    if (response.statusCode != 200) fail('$what: $answer');
    return jsonDecode(answer) as Map<String, dynamic>;
  } finally {
    client.close();
  }
}

typedef _Record = ({int number, String app, DateTime receivedAt});

Future<List<_Record>> _records() async => [
  for (final row in (await _ask('records'))['records'] as List)
    (
      number: (row as Map)['number'] as int,
      app: row['app'] as String,
      receivedAt: DateTime.parse(row['receivedAt'] as String),
    ),
];

Future<int> _requests() async => (await _ask('requests'))['requests'] as int;

/// Everything on the screen, without the invisible marks that keep a number in its own order.
String _screen(WidgetTester tester) => tester
    .renderObjectList<RenderParagraph>(find.byType(RichText))
    .map((paragraph) => paragraph.text.toPlainText())
    .join('\n')
    .replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '');

Future<void> _until(WidgetTester tester, String what, bool Function() holds, Duration limit) async {
  final clock = Stopwatch()..start();
  while (!holds()) {
    if (clock.elapsed > limit) fail('$what did not come within $limit. On the screen:\n${_screen(tester)}');
    await tester.pump(const Duration(milliseconds: 50));
  }
}

Future<void> _shows(WidgetTester tester, Pattern text, {int seconds = 10}) =>
    _until(tester, '«$text»', () => _screen(tester).contains(text), Duration(seconds: seconds));

Future<void> _press(WidgetTester tester, String button) async {
  await tester.ensureVisible(find.text(button));
  await tester.pump();
  await tester.tap(find.text(button));
  await tester.pump();
}

/// The number and the time of a success other than [after].
Future<({int number, String time})> _saved(WidgetTester tester, {int? after}) async {
  RegExpMatch? match;
  await _until(tester, 'a success', () {
    match = _success.firstMatch(_screen(tester));
    return match != null && match!.group(1) != '$after';
  }, const Duration(seconds: 15));
  return (number: int.parse(match!.group(1)!), time: match!.group(2)!);
}

/// Syria is three hours ahead of UTC all year. Written without the time zone data that the app uses.
String _inSyria(DateTime moment) =>
    moment.toUtc().add(const Duration(hours: 3)).toIso8601String().substring(11, 16);

void connectionCheckIn(void Function() main, {required String app, required String name}) {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  // As in use: a frame when something changes, not only when the test asks for one.
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;

  Future<void> open(WidgetTester tester) async {
    main();
    await _shows(tester, _nothingYet, seconds: 15);
  }

  Future<void> asAtFirst() async {
    await _ask('reset');
    await _ask('own-screen');
  }

  setUp(asAtFirst);
  tearDownAll(asAtFirst);

  testWidgets('AC-1 a press shows the number and Syrian time of the saved record, a second a greater one', (
    tester,
  ) async {
    await open(tester);
    expect(_screen(tester), contains(name));
    await _press(tester, _try);
    final first = await _saved(tester);
    final record = (await _records()).singleWhere((record) => record.number == first.number);
    expect(record.app, app);
    expect(first.time, _inSyria(record.receivedAt));

    await _press(tester, _try);
    final second = await _saved(tester, after: first.number);
    expect(second.number, greaterThan(first.number));
    expect((await _records()).last.number, second.number);
  });

  testWidgets('AC-2 INV-11 when the first answer is lost, a retry shows the number already saved', (
    tester,
  ) async {
    await open(tester);
    final before = (await _records()).length;
    await _ask('lose-next-answer');
    await _press(tester, _try);
    await _shows(tester, _notReachable, seconds: 16);
    final saved = await _records();
    expect(saved, hasLength(before + 1), reason: 'the request arrived, only the answer was lost');

    await _press(tester, _retry);
    expect((await _saved(tester)).number, saved.last.number);
    expect(await _records(), hasLength(before + 1));
  });

  for (final (how, what) in [('cut', 'is cut'), ('silent', 'swallows everything')]) {
    testWidgets('AC-3 a line that $what is "not reachable" in time, and a retry works once it is back', (
      tester,
    ) async {
      await open(tester);
      await _ask(how);
      final clock = Stopwatch()..start();
      await _press(tester, _try);
      await _shows(tester, _notReachable, seconds: 17);
      expect(clock.elapsed, lessThan(const Duration(seconds: 17)));

      await _ask('reset');
      await _press(tester, _retry);
      expect((await _saved(tester)).number, (await _records()).last.number);
    });
  }

  testWidgets('AC-4 an answer after 5 seconds: first the slow message, and a second press sends nothing', (
    tester,
  ) async {
    await open(tester);
    final (records, requests) = ((await _records()).length, await _requests());
    await _ask('delay', {'milliseconds': 5000});
    await tester.tap(find.text(_try));
    // Before the app had a chance to draw anything.
    await tester.tap(find.text(_try), warnIfMissed: false);
    await _shows(tester, _waiting, seconds: 2);
    await _shows(tester, _slow, seconds: 4);
    expect(_success.hasMatch(_screen(tester)), isFalse);
    await tester.tap(find.text(_try), warnIfMissed: false);
    await _saved(tester);
    expect(await _requests(), requests + 1);
    expect(await _records(), hasLength(records + 1));
  });

  testWidgets('AC-5 on a phone set to another time zone the time is still Syrian', (tester) async {
    // Dart keeps the zone a program started with, so the phone was set before this test began.
    expect(
      DateTime.now().timeZoneOffset,
      isNot(const Duration(hours: 3)),
      reason: 'the phone must not be in the Syrian time zone, or this proves nothing',
    );
    await open(tester);
    await _press(tester, _try);
    final shown = await _saved(tester);
    final record = (await _records()).singleWhere((record) => record.number == shown.number);
    expect(shown.time, _inSyria(record.receivedAt));
  });

  testWidgets('AC-6 on a small phone with the largest text every state is right to left and complete', (
    tester,
  ) async {
    await _ask('small-phone');
    await open(tester);
    await _until(tester, 'a small phone with large text', () {
      final media = MediaQuery.of(tester.element(find.text(_nothingYet)));
      return (media.size.width - 360).abs() < 1 && media.textScaler.scale(10) > 19;
    }, const Duration(seconds: 10));

    Future<void> complete(String state) async {
      await tester.pump(const Duration(milliseconds: 300));
      final width = tester.view.physicalSize.width / tester.view.devicePixelRatio;
      final scaler = MediaQuery.textScalerOf(tester.element(find.byType(RichText).first));
      expect((width - 360).abs() < 1 && scaler.scale(10) > 19, isTrue, reason: '$state: not a small phone');
      final paragraphs = find.byType(RichText);
      for (final element in paragraphs.evaluate()) {
        final paragraph = element.renderObject! as RenderParagraph;
        final text = paragraph.text.toPlainText();
        expect(paragraph.textDirection, TextDirection.rtl, reason: '$state: «$text»');
        expect(paragraph.didExceedMaxLines, isFalse, reason: '$state: «$text» is cut off');
        // Laid out with all the room it wants, it is not taller than what it got.
        final wanted = paragraph.getMaxIntrinsicHeight(paragraph.size.width);
        expect(paragraph.size.height, greaterThanOrEqualTo(wanted - 0.5), reason: '$state: «$text»');
        final box = paragraph.localToGlobal(Offset.zero) & paragraph.size;
        expect(box.left, greaterThanOrEqualTo(0), reason: '$state: «$text»');
        expect(box.right, lessThanOrEqualTo(width), reason: '$state: «$text»');
        // Whatever is below the edge can be scrolled to.
        await Scrollable.ensureVisible(element);
        await tester.pump();
        final reached = paragraph.localToGlobal(Offset.zero);
        expect(reached.dy, greaterThanOrEqualTo(0), reason: '$state: «$text» cannot be reached');
      }
      await _ask('screenshot', {'name': '$app-$state'});
    }

    await complete('nothing-yet');

    await _ask('delay', {'milliseconds': 6000});
    await _press(tester, _try);
    await _shows(tester, _waiting);
    await complete('waiting');
    await _shows(tester, _slow);
    await complete('slow');
    await _saved(tester);
    await complete('saved');

    await _ask('cut');
    await _press(tester, _try);
    await _shows(tester, _notReachable, seconds: 17);
    await complete('not-reachable');

    await _ask('reset');
    await _ask('answer-next', {'status': 503, 'code': 'database_unavailable'});
    await _press(tester, _retry);
    await _shows(tester, _databaseDown);
    await complete('database-down');

    await _ask('answer-next', {'status': 500, 'code': 'internal_error'});
    await _press(tester, _retry);
    await _shows(tester, _unexpected);
    expect(_screen(tester), contains('01981111-2222-7333-8444-555555555555'));
    await complete('unexpected');
  });
}
