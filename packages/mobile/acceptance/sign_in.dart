// S-009 on a phone, for both apps: the whole way in, against a real server and a real database.
// `pnpm check:phone` starts it on an emulator and on a virtual iPhone. It holds the line between the
// two, and does here what a person with a second phone or a cut line would do.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'iphone_messages.dart';

const _control = String.fromEnvironment('CONTROL_URL');
const _notReachable = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';
const _signOut = 'تسجيل الخروج';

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

String _plain(String text) => text.replaceAll(RegExp('[\u200e\u200f\u2066-\u2069]'), '');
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
      fail('$what did not come within $seconds s. On the screen:\n${_screen(tester)}');
    }
    await tester.pump(const Duration(milliseconds: 50));
  }
}

Future<void> _shows(WidgetTester tester, String text, {int seconds = 20}) =>
    _until(tester, '«$text»', () => _screen(tester).contains(text), seconds: seconds);

Future<void> _press(WidgetTester tester, String button) async {
  await _until(tester, '«$button»', () => _text(button).evaluate().isNotEmpty);
  // The keyboard may still be sliding and move the page. A person presses what stands still and is not covered.
  final clock = Stopwatch()..start();
  Offset? before;
  while (true) {
    await tester.ensureVisible(_text(button));
    await tester.pump(const Duration(milliseconds: 100));
    final here = _text(button).hitTestable().evaluate().isEmpty ? null : tester.getCenter(_text(button));
    if (here != null && here == before) break;
    before = here;
    if (clock.elapsed > const Duration(seconds: 20)) {
      fail('«$button» could not be pressed within 20 s. On the screen:\n${_screen(tester)}');
    }
  }
  await tester.tap(_text(button));
  await tester.pump();
}

void signInOn(void Function() main, {required String app}) {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  // As in use: a frame when something changes, not only when the test asks for one.
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;
  final captain = app == 'captain';
  if (captain && Platform.isIOS) allowMessages(binding.defaultBinaryMessenger);

  Future<void> asAtFirst() async {
    await _ask('reset');
    await _ask('own-screen');
    // What the page about the phone asks a captain for (S-014).
    if (captain) await _ask('allow-everything');
  }

  setUp(asAtFirst);
  tearDownAll(asAtFirst);

  /// Nobody else has it. The number of a captain is known to Nawaina.
  Future<String> somebody() async => (await _ask(captain ? 'new-captain' : 'new-number'))['number'] as String;

  bool isIn() => ['حسابي', if (captain) 'هاتفي جاهز'].any((text) => _text(text).evaluate().isNotEmpty);

  /// A captain prepares the phone once, and then has the tabs (S-014).
  const prepared = 'هاتفي جاهز';

  /// The page with the name of whoever is in and the way out, behind a tab (S-013).
  Future<void> account(WidgetTester tester) async {
    await _until(tester, 'the pages of the app', isIn);
    if (_text(prepared).evaluate().isNotEmpty) await _press(tester, prepared);
    await _press(tester, 'حسابي');
    await _until(tester, 'the account', () => _text(_signOut).evaluate().isNotEmpty);
  }

  /// Opens the app as after a restart, with whatever it kept.
  Future<void> open(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    main();
    await _until(
      tester,
      'the first page',
      () => _text('اكتب رقمك أولًا').evaluate().isNotEmpty || isIn(),
      seconds: 30,
    );
  }

  /// Every test begins with nobody signed in.
  Future<void> openSignedOut(WidgetTester tester) async {
    await open(tester);
    if (!isIn()) return;
    await account(tester);
    await _press(tester, _signOut);
    await _until(tester, 'the question', () => _text(_signOut).evaluate().length == 2);
    await tester.pump(const Duration(milliseconds: 600));
    await tester.tap(_text(_signOut).last);
    await _until(tester, 'the number', () => _text('اكتب رقمك أولًا').evaluate().isNotEmpty);
  }

  Future<void> askForCode(WidgetTester tester, String number) async {
    await tester.enterText(find.byType(EditableText).first, number.replaceFirst('+963', '0'));
    await tester.pump(const Duration(milliseconds: 500));
    await _press(tester, 'أرسل الرمز');
    await _shows(tester, 'اكتب الرمز');
    await tester.pump(const Duration(milliseconds: 800));
  }

  Future<void> writeCode(WidgetTester tester, String code) async {
    for (final digit in code.split('')) {
      final key = find.byKey(ValueKey('key-$digit'));
      await tester.ensureVisible(key);
      await tester.tap(key);
      await tester.pump(const Duration(milliseconds: 60));
    }
  }

  Future<String> codeFor(String number) async => (await _ask('code', {'number': number}))['code'] as String;

  /// All the way in. A customer is new and says who they are.
  Future<String> enter(WidgetTester tester) async {
    final number = await somebody();
    await askForCode(tester, number);
    await writeCode(tester, await codeFor(number));
    if (!captain) {
      await _shows(tester, 'عرّفنا بنفسك');
      await tester.pump(const Duration(seconds: 1));
      await tester.enterText(find.byType(EditableText).first, 'خالد');
      await tester.enterText(find.byType(EditableText).at(1), 'الحسن');
      await tester.pump(const Duration(milliseconds: 300));
      await _press(tester, 'رجل');
      await _press(tester, 'أوافق أن تحفظ نوينا بياناتي ورحلاتي لتقديم الخدمة.');
      await tester.pump(const Duration(milliseconds: 500));
      await _press(tester, 'ابدأ');
    }
    await _until(tester, 'the home page', isIn);
    await account(tester);
    await _shows(tester, 'خالد الحسن');
    return number;
  }

  testWidgets('AC-3 AC-6 AC-8 somebody comes in, and is still in after a restart without internet', (
    tester,
  ) async {
    await openSignedOut(tester);
    final number = await enter(tester);
    expect((await _ask('person', {'number': number, 'app': app}))['sessions'], 1);

    await _ask('cut');
    await open(tester);
    await account(tester);
    expect(_text(_signOut), findsOneWidget);
    expect(_screen(tester), contains('خالد الحسن'));
  });

  testWidgets('AC-4 AC-12 a wrong code and a cut line are explained, and then it works', (tester) async {
    await openSignedOut(tester);
    final number = await somebody();
    await askForCode(tester, number);
    final code = await codeFor(number);
    await writeCode(tester, '${(int.parse(code[0]) + 1) % 10}${code.substring(1)}');
    await _shows(tester, 'الرمز غير صحيح. بقيت لك 4 محاولات.');
    await tester.pump(const Duration(milliseconds: 800));

    await _ask('cut');
    await writeCode(tester, code);
    await _shows(tester, _notReachable, seconds: 17);
    await _ask('reset');
    await tester.pump(const Duration(milliseconds: 800));
    await writeCode(tester, code);
    await (captain ? _until(tester, 'the home page', isIn) : _shows(tester, 'عرّفنا بنفسك'));
  });

  testWidgets('AC-4 INV-11 the answer to the right code is lost, and the same code still comes in', (
    tester,
  ) async {
    await openSignedOut(tester);
    final number = await somebody();
    await askForCode(tester, number);
    final code = await codeFor(number);
    await _ask('lose-next-answer');
    await writeCode(tester, code);
    await _shows(tester, _notReachable, seconds: 17);
    await tester.pump(const Duration(milliseconds: 800));
    await writeCode(tester, code);
    await (captain ? _until(tester, 'the home page', isIn) : _shows(tester, 'عرّفنا بنفسك'));
  });

  testWidgets('AC-7 after a sign-in on a second phone this one says so and keeps nothing', (tester) async {
    await openSignedOut(tester);
    final number = await enter(tester);
    await _ask('enter-elsewhere', {'number': number, 'app': app});
    await open(tester);
    await _shows(tester, 'دخلت من هاتف آخر، فخرجنا من هنا.');
    expect(_text('اكتب رقمك أولًا'), findsOneWidget);
    // Their page falls away first, for about half a second, and then nothing of it is left.
    await _until(tester, 'a screen without the name', () => !_screen(tester).contains('خالد'), seconds: 5);
    // Also after another restart, without a line that could tell it.
    await _ask('cut');
    await open(tester);
    expect(_text('اكتب رقمك أولًا'), findsOneWidget);
    expect(_screen(tester), isNot(contains('خالد')));
  });

  testWidgets('AC-12 the app follows the phone from day to night, small and with large text', (tester) async {
    await _ask('small-phone');
    await _ask('night', {'on': false});
    await openSignedOut(tester);
    Set<Color?> colours() => {
      for (final paragraph in tester.renderObjectList<RenderParagraph>(find.byType(RichText)))
        paragraph.text.style?.color,
    };
    await _until(tester, 'black text by day', () => colours().contains(const Color(0xFF1A1920)));
    await _until(tester, 'large text', () {
      // At the button: the word on the car is part of the drawing and keeps its size.
      return MediaQuery.textScalerOf(tester.element(_text('اكتب رقمك أولًا'))).scale(10) > 19;
    });

    Future<void> complete(String state) async {
      await tester.pump(const Duration(milliseconds: 900));
      final width = tester.view.physicalSize.width / tester.view.devicePixelRatio;
      for (final element in find.byType(RichText).hitTestable().evaluate()) {
        final paragraph = element.renderObject! as RenderParagraph;
        final text = paragraph.text.toPlainText();
        expect(paragraph.didExceedMaxLines, isFalse, reason: '$state: «$text»');
        final box = paragraph.localToGlobal(Offset.zero) & paragraph.size;
        expect(box.left, greaterThanOrEqualTo(0), reason: '$state: «$text»');
        expect(box.right, lessThanOrEqualTo(width), reason: '$state: «$text»');
      }
      await _ask('screenshot', {'name': '$app-$state'});
    }

    await complete('day-number');
    await _ask('night', {'on': true});
    await _until(tester, 'white text by night', () => colours().contains(const Color(0xFFF4F4F6)));
    await complete('night-number');
    await askForCode(tester, await somebody());
    await complete('night-code');
  });

  testWidgets('the licences of the font, the icons and the numbers are inside the app', (tester) async {
    // On a slow phone the app would otherwise come only after the test had ended, and then its city moves on.
    await open(tester);
    final entries = await tester.runAsync(() => LicenseRegistry.licenses.toList()) ?? [];
    String textOf(String package) => entries
        .where((entry) => entry.packages.contains(package))
        .expand((entry) => entry.paragraphs)
        .map((paragraph) => paragraph.text)
        .join('\n');
    expect(textOf('Alexandria'), contains('SIL OPEN FONT LICENSE Version 1.1'));
    expect(textOf('Alexandria'), contains('Copyright 2022 The Alexandria Project Authors'));
    expect(textOf('Solar'), contains('أيقونات Solar من تصميم 480 Design، برخصة CC BY 4.0'));
    expect(textOf('Solar'), contains('creativecommons.org/licenses/by/4.0'));
    expect(textOf('libphonenumber'), contains('Apache License'));
  });
}
