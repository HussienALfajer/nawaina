// S-017 on a phone: somebody without an account becomes an applicant on the real server and photographs papers with
// the camera of the phone. The line is cut in the middle, the app is opened again, and the rest arrives by itself.
// `pnpm check:phone` starts it. The virtual iPhone has no camera: there the app says so, and an invented picture
// comes from «من صوري». Every page and every answer is in joining_test.dart.
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:nawaina_mobile/src/captain/joining/paper_phone.dart';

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
      await _ask('screenshot', {'name': 'captain-joining-failed'});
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

Future<void> _type(WidgetTester tester, String digits) async {
  for (final digit in digits.split('')) {
    final key = find.byKey(ValueKey('key-$digit')).last;
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pump(const Duration(milliseconds: 60));
  }
}

/// A virtual iPhone: it has no camera, and nobody who could choose in the album of the phone.
class _Album implements PaperPhone {
  _Album(this._real);
  final PaperPhone _real;

  @override
  Future<PaperCamera> open({required bool isFront}) => _real.open(isFront: isFront);

  /// As large as from a phone: 3000 × 4000 points, with nothing of a person in it.
  @override
  Future<Uint8List?> choose() async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..drawColor(const Color(0xFF5B6B7A), BlendMode.src);
    for (var line = 0; line < 20; line += 1) {
      canvas.drawRect(
        Rect.fromLTWH(400, 400 + line * 160, 2200, 60),
        Paint()..color = const Color(0xFFFFFFFF),
      );
    }
    final image = await recorder.endRecording().toImage(3000, 4000);
    return (await image.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
  }

  @override
  Future<void> openSettings() => _real.openSettings();
  @override
  Future<void> forgetOriginals() => _real.forgetOriginals();
}

void joiningOn(void Function() main) {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;
  if (Platform.isIOS) paperPhone = _Album(paperPhone);

  Future<void> asAtFirst() async {
    await _ask('reset');
    await _ask('own-screen');
    await _ask('allow-everything');
  }

  setUp(asAtFirst);
  tearDownAll(asAtFirst);

  /// Opens the app as after a restart.
  Future<void> open(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    main();
    await tester.pump(const Duration(milliseconds: 500));
  }

  bool has(String text) => _text(text).evaluate().isNotEmpty;

  Future<void> write(WidgetTester tester, int field, String words) async {
    await tester.enterText(find.byType(EditableText).at(field), words);
    await tester.pump(const Duration(milliseconds: 400));
  }

  /// One side. [button] is what stands under it: another side follows, or none.
  Future<void> photograph(WidgetTester tester, String button) async {
    await _until(tester, 'the camera', () => ['صوّر', 'لم تفتح الكاميرا'].any(has), seconds: 30);
    if (Platform.isIOS) {
      await _press(tester, 'من صوري');
    } else {
      expect(has('صوّر'), isTrue, reason: 'The camera of the emulator did not open.');
      // It shows its first picture a moment after it has opened.
      await tester.pump(const Duration(seconds: 2));
      await _press(tester, 'صوّر');
    }
    await _until(tester, '«$button»', () => has(button), seconds: 30);
    await _press(tester, button);
  }

  Future<List<Object?>> arrived(String number) async =>
      (await _ask('papers-of', {'number': number}))['sides'] as List<Object?>;

  testWidgets(
    'AC-1 AC-4 INV-11 papers photographed with and without a line arrive once, also after a restart',
    (tester) async {
      await open(tester);
      await _until(
        tester,
        'the first page',
        () => ['اكتب رقمك أولًا', 'هاتفي جاهز', 'حسابي'].any(has),
        seconds: 30,
      );
      // Another flow of this app may have left somebody signed in.
      if (!has('اكتب رقمك أولًا')) {
        if (has('هاتفي جاهز')) await _press(tester, 'هاتفي جاهز');
        if (has('أوقف العمل')) await _press(tester, 'أوقف العمل');
        await _press(tester, 'حسابي');
        await _press(tester, 'تسجيل الخروج');
        await _until(tester, 'the question', () => _text('تسجيل الخروج').evaluate().length == 2);
        await _press(tester, 'تسجيل الخروج');
        await _until(tester, 'the number', () => has('اكتب رقمك أولًا'));
      }
      final number = (await _ask('new-applicant'))['number'] as String;
      await write(tester, 0, number.replaceFirst('+963', '0'));
      await _press(tester, 'أرسل الرمز');
      await _shows(tester, 'اكتب الرمز');
      await tester.pump(const Duration(milliseconds: 800));
      await _type(tester, (await _ask('code', {'number': number}))['code'] as String);
      await _press(tester, 'ابدأ الطلب');
      await _shows(tester, 'ما اسمك؟');
      await tester.pump(const Duration(seconds: 1));
      await write(tester, 0, 'فادي');
      await write(tester, 1, 'سلوم');
      await _press(tester, 'التالي');
      await _shows(tester, 'بأي سيارة تعمل؟');
      await tester.pump(const Duration(seconds: 1));
      await _press(tester, 'تكسي أصفر');
      await write(tester, 0, 'كيا ريو 2012');
      await write(tester, 1, 'حلب 156640');
      await _press(tester, 'نعم، باسمي');
      await _press(tester, 'التالي');
      await _press(tester, 'ابدأ: صورتك الشخصية');
      await tester.pump(const Duration(seconds: 2));
      await _ask('screenshot', {'name': 'captain-camera'});
      await photograph(tester, 'واضحة، أرسلها');
      await _shows(tester, 'صوّرت 1 من 7', seconds: 30);
      await _shows(tester, 'وصلت', seconds: 30);
      expect(await arrived(number), ['portrait-1']);
      await _ask('screenshot', {'name': 'captain-papers'});

      await _ask('cut');
      await _press(tester, 'التالية: الهوية');
      await photograph(tester, 'واضحة، التالية');
      await photograph(tester, 'واضحة، أرسلها');
      await _shows(tester, 'بلا إنترنت', seconds: 30);
      await _shows(tester, 'صوّرت 2 من 7');
      await _ask('screenshot', {'name': 'captain-papers-wait'});
      // The app was closed in between.
      await open(tester);
      await _shows(tester, 'صوّرت 2 من 7', seconds: 30);
      expect(await arrived(number), ['portrait-1']);
      await _ask('reset');
      final clock = Stopwatch()..start();
      while ((await arrived(number)).length < 3 && clock.elapsed < const Duration(seconds: 60)) {
        await tester.pump(const Duration(seconds: 1));
      }
      expect(await arrived(number), ['identityCard-1', 'identityCard-2', 'portrait-1']);
      // What the camera wrote for itself is gone too.
      expect(await originals(), isEmpty);

      await _press(tester, 'احذف الطلب');
      await _shows(tester, 'تحذف الطلب؟');
      await _press(tester, 'احذف الطلب وأوراقه');
      await _until(tester, 'the number', () => has('اكتب رقمك أولًا'), seconds: 30);
      expect(await arrived(number), isEmpty);
    },
  );
}
