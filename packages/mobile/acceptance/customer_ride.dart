// S-013 on a phone: a customer orders a car from the real server, on the real map, reads the code out to an
// invented captain and gets the receipt, with a line that breaks on the way. `pnpm check:phone` starts it.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:maplibre_gl/maplibre_gl.dart' show CameraMoveReason, MapLibreMap;

const _control = String.fromEnvironment('CONTROL_URL');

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

String _plain(String text) =>
    text.replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '').replaceAll('\u00a0', ' ');
String _screen(WidgetTester tester) => tester
    .renderObjectList<RenderParagraph>(find.byType(RichText))
    .map((paragraph) => _plain(paragraph.text.toPlainText()).replaceAll('\n', ' '))
    .join('\n');
Finder _text(String text) => find.byWidgetPredicate(
  (widget) => widget is RichText && _plain(widget.text.toPlainText()).replaceAll('\n', ' ') == text,
);

Future<void> _until(WidgetTester tester, String what, bool Function() holds, {int seconds = 20}) async {
  final clock = Stopwatch()..start();
  while (!holds()) {
    if (clock.elapsed > Duration(seconds: seconds)) {
      await _ask('screenshot', {'name': 'customer-ride-failed'});
      fail('$what did not come within $seconds s. On the screen:\n${_screen(tester)}');
    }
    await tester.pump(const Duration(milliseconds: 50));
  }
}

Future<void> _shows(WidgetTester tester, String text, {int seconds = 20}) =>
    _until(tester, '«$text»', () => _screen(tester).contains(text), seconds: seconds);

Future<void> _press(WidgetTester tester, String button) async {
  final clock = Stopwatch()..start();
  Offset? before;
  while (true) {
    await _until(tester, '«$button»', () => _text(button).evaluate().isNotEmpty);
    await tester.ensureVisible(_text(button).last);
    await tester.pump(const Duration(milliseconds: 120));
    final place = _text(button).hitTestable();
    final here = place.evaluate().isEmpty ? null : tester.getCenter(place.last);
    if (here != null && here == before) break;
    before = here;
    if (clock.elapsed > const Duration(seconds: 20)) {
      fail('«$button» could not be pressed. On the screen:\n${_screen(tester)}');
    }
  }
  await tester.tapAt(before!);
  await tester.pump(const Duration(milliseconds: 700));
}

/// Writes into the field of the page that a press has just opened. On a slow phone it is not there at once.
Future<void> _write(WidgetTester tester, String text) async {
  await _until(tester, 'a field to write in', () => find.byType(EditableText).evaluate().isNotEmpty);
  await tester.enterText(find.byType(EditableText).last, text);
}

Future<void> _pull(WidgetTester tester) async {
  await _shows(tester, 'اسحب لتطلب');
  await tester.pump(const Duration(milliseconds: 800));
  final width = tester.view.physicalSize.width / tester.view.devicePixelRatio;
  final height = tester.getCenter(_text('اسحب لتطلب')).dy;
  await tester.timedDragFrom(
    Offset(width - 50, height),
    Offset(-(width - 70), 0),
    const Duration(milliseconds: 500),
  );
}

void customerRideOn(void Function() main) {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;

  Future<void> asAtFirst() async {
    await _ask('reset');
    await _ask('own-screen');
  }

  setUpAll(() => _ask('open-city'));
  setUp(asAtFirst);
  tearDownAll(asAtFirst);

  /// Opens the app as after a restart.
  Future<void> open(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    main();
    await tester.pump(const Duration(milliseconds: 500));
  }

  /// A new customer on the home page. Whoever was in before is signed out.
  Future<void> enter(WidgetTester tester) async {
    await open(tester);
    await _until(
      tester,
      'the first page',
      () => _text('اكتب رقمك أولًا').evaluate().isNotEmpty || _text('حسابي').evaluate().isNotEmpty,
      seconds: 30,
    );
    if (_text('حسابي').evaluate().isNotEmpty) {
      await _press(tester, 'حسابي');
      await _press(tester, 'تسجيل الخروج');
      await _until(tester, 'the question', () => _text('تسجيل الخروج').evaluate().length == 2);
      await _press(tester, 'تسجيل الخروج');
      await _until(tester, 'the number', () => _text('اكتب رقمك أولًا').evaluate().isNotEmpty);
    }
    final number = (await _ask('new-number'))['number'] as String;
    await tester.enterText(find.byType(EditableText).first, number.replaceFirst('+963', '0'));
    await tester.pump(const Duration(milliseconds: 500));
    await _press(tester, 'أرسل الرمز');
    await _shows(tester, 'اكتب الرمز');
    await tester.pump(const Duration(milliseconds: 800));
    final code = (await _ask('code', {'number': number}))['code'] as String;
    for (final digit in code.split('')) {
      await tester.ensureVisible(find.byKey(ValueKey('key-$digit')));
      await tester.tap(find.byKey(ValueKey('key-$digit')));
      await tester.pump(const Duration(milliseconds: 60));
    }
    await _shows(tester, 'عرّفنا بنفسك');
    await tester.pump(const Duration(seconds: 1));
    await tester.enterText(find.byType(EditableText).first, 'خالد');
    await tester.enterText(find.byType(EditableText).at(1), 'الحسن');
    await tester.pump(const Duration(milliseconds: 300));
    await _press(tester, 'رجل');
    await _press(tester, 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.');
    await _press(tester, 'ابدأ');
    await _shows(tester, 'إلى أين يا خالد؟');
    await tester.pump(const Duration(seconds: 3));
  }

  /// As far as the page of the price. The phone of the tests does not say where it is.
  Future<void> choose(WidgetTester tester) async {
    await _press(tester, 'ابحث عن مكان أو معلم');
    await _write(tester, 'مشفى الحكمه');
    await _shows(tester, 'مستشفى الحكمة التخصصي');
    await _press(tester, 'مستشفى الحكمة التخصصي');
    await _shows(tester, 'أين يلتقيك الكابتن؟');
    // The real map gives way under a finger, and the place under the pin gets its name. The first map of a slow
    // phone is not there at once: whoever sees that nothing moved pulls again.
    final middle = Offset(tester.view.physicalSize.width / tester.view.devicePixelRatio / 2, 220);
    for (var pulls = 0; pulls < 8 && _text('يلتقيني هنا').evaluate().isEmpty; pulls += 1) {
      await tester.pump(const Duration(seconds: 2));
      await tester.timedDragFrom(middle, const Offset(12, 8), const Duration(milliseconds: 400));
      if (Platform.isIOS) {
        // The map of an iPhone takes its touches from iOS alone, where no test can make one. So the map says here
        // what it says after a finger: moved by hand, and at rest again. The place under the pin stays the real one.
        tester.widget<MapLibreMap>(find.byType(MapLibreMap))
          ..onCameraMoveStarted?.call(CameraMoveReason.gesture)
          ..onCameraIdle?.call();
      }
      await tester.pump(const Duration(seconds: 1));
    }
    await _ask('screenshot', {'name': 'customer-meet'});
    await _press(tester, 'يلتقيني هنا');
    await _shows(tester, 'تكسي أصفر');
    await _shows(tester, 'ل.س');
  }

  testWidgets('AC-1 to AC-5 from the search to the receipt, and back to the ride after a restart', (
    tester,
  ) async {
    await enter(tester);
    await _ask('captain-works');
    await choose(tester);
    await _press(tester, 'ملاحظة للكابتن');
    await _write(tester, 'معي أغراض كثيرة');
    await _press(tester, 'تمام');
    await _ask('screenshot', {'name': 'customer-order'});
    await _pull(tester);
    await _shows(tester, 'نسأل أقرب 3 كباتن إليك');
    await _ask('screenshot', {'name': 'customer-searching'});

    await _ask('captain-accepts');
    await _shows(tester, 'رمز البدء', seconds: 3);
    final code = RegExp(r'^\d{4}$', multiLine: true).firstMatch(_screen(tester))?.group(0);
    expect(code, isNotNull, reason: _screen(tester));
    expect((await _ask('ride'))['note'], 'معي أغراض كثيرة');
    await tester.pump(const Duration(seconds: 2));
    await _ask('screenshot', {'name': 'customer-accepted'});

    await open(tester);
    await _shows(tester, code!, seconds: 30);

    await _ask('captain-does', {'what': 'arrive'});
    await _shows(tester, 'وصل الكابتن', seconds: 3);
    await _ask('captain-does', {'what': 'start', 'code': code});
    await _shows(tester, 'غيّر الوجهة', seconds: 3);
    await tester.pump(const Duration(seconds: 2));
    await _ask('screenshot', {'name': 'customer-riding'});
    await _ask('captain-does', {'what': 'finish', 'received': 200_00});
    await _shows(tester, 'استلم الكابتن', seconds: 6);
    await _shows(tester, 'كتب الكابتن مبلغًا مختلفًا عن السعر.');
    await tester.pump(const Duration(seconds: 2));
    await _ask('screenshot', {'name': 'customer-receipt'});
    await _press(tester, 'لاحقًا');

    await _ask('cut');
    await open(tester);
    await _shows(tester, 'رحلاتي', seconds: 30);
    await _press(tester, 'رحلاتي');
    await _shows(tester, 'هذه رحلاتك المحفوظة على هاتفك.');
    expect(_screen(tester), contains('مستشفى الحكمة التخصصي'));
  });

  testWidgets('AC-6 AC-7 the answer to the order is lost and the line breaks, and there is one ride', (
    tester,
  ) async {
    await enter(tester);
    await _ask('captain-works');
    await choose(tester);
    await _ask('lose-next-answer', {'to': 'POST /v1/rides'});
    await _pull(tester);
    await _shows(tester, 'نسأل أقرب 3 كباتن إليك');
    await _ask('captain-accepts');
    await _shows(tester, 'رمز البدء', seconds: 6);
    expect((await _ask('ride'))['count'], 1);

    await _ask('cut');
    await _shows(tester, 'بلا إنترنت', seconds: 40);
    expect(_screen(tester), contains('رمز البدء'));
    await _ask('captain-does', {'what': 'arrive'});
    await _ask('reset');
    await _shows(tester, 'وصل الكابتن', seconds: 20);
    await _until(tester, 'a screen without the notice', () => !_screen(tester).contains('بلا إنترنت'));
  });
}
