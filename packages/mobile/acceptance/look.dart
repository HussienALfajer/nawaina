// S-006 on a phone, for both apps: the setting of the phone decides about light and dark, and the
// licences are inside the app. `pnpm check:phone` starts it, as it starts connection_check.dart.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const _control = String.fromEnvironment('CONTROL_URL');

const _try = 'جرّب الاتصال';
const _nothingYet = 'لم تجرّب الاتصال بعد.';
const _waiting = 'جارٍ الاتصال…';
const _slow = 'الاتصال بطيء، ما زلنا نحاول…';
const _saved = 'وصل طلبك وحُفظ برقم';
const _notReachable = 'تعذّر الوصول إلى نوينا.';

Future<void> _ask(String what, [Map<String, Object> how = const {}]) async {
  final client = HttpClient();
  try {
    final request = await client.postUrl(Uri.parse('$_control/$what'));
    request.write(jsonEncode(how));
    final response = await request.close();
    final answer = await response.transform(utf8.decoder).join();
    if (response.statusCode != 200) fail('$what: $answer');
  } finally {
    client.close();
  }
}

String _screen(WidgetTester tester) => tester
    .renderObjectList<RenderParagraph>(find.byType(RichText))
    .map((paragraph) => paragraph.text.toPlainText())
    .join('\n');

Future<void> _until(WidgetTester tester, String what, bool Function() holds, {int seconds = 10}) async {
  final clock = Stopwatch()..start();
  while (!holds()) {
    if (clock.elapsed > Duration(seconds: seconds)) fail('$what did not come:\n${_screen(tester)}');
    await tester.pump(const Duration(milliseconds: 50));
  }
}

/// The colour behind everything, the button and the title, from what is drawn.
Set<Color> _colours(WidgetTester tester) => {
  for (final paragraph in tester.renderObjectList<RenderParagraph>(find.byType(RichText)))
    if (paragraph.text.style?.color case final colour?) colour,
};

void lookIn(void Function() main, {required String app}) {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;

  Future<void> asAtFirst() async {
    await _ask('reset');
    await _ask('own-screen');
  }

  setUp(asAtFirst);
  tearDownAll(asAtFirst);

  testWidgets('AC-1 AC-8 the app follows the phone, and by night on a small phone every state is complete', (
    tester,
  ) async {
    await _ask('small-phone');
    await _ask('night', {'on': false});
    main();
    await _until(tester, 'the first screen', () => _screen(tester).contains(_nothingYet), seconds: 15);
    await _until(tester, 'black text by day', () => _colours(tester).contains(const Color(0xFF1A1920)));
    expect(_colours(tester), isNot(contains(const Color(0xFFF4F4F6))));

    await _ask('night', {'on': true});
    await _until(tester, 'white text by night', () => _colours(tester).contains(const Color(0xFFF4F4F6)));
    await _until(tester, 'a small phone with large text', () {
      final media = MediaQuery.of(tester.element(find.byType(RichText).first));
      return (media.size.width - 360).abs() < 1 && media.textScaler.scale(10) > 19;
    });

    Future<void> complete(String state) async {
      await tester.pump(const Duration(milliseconds: 300));
      final width = tester.view.physicalSize.width / tester.view.devicePixelRatio;
      for (final element in find.byType(RichText).evaluate()) {
        final paragraph = element.renderObject! as RenderParagraph;
        final text = paragraph.text.toPlainText();
        expect(paragraph.textDirection, TextDirection.rtl, reason: '$state: «$text»');
        expect(paragraph.didExceedMaxLines, isFalse, reason: '$state: «$text»');
        final wanted = paragraph.getMaxIntrinsicHeight(paragraph.size.width);
        expect(paragraph.size.height, greaterThanOrEqualTo(wanted - 0.5), reason: '$state: «$text»');
        final box = paragraph.localToGlobal(Offset.zero) & paragraph.size;
        expect(box.left, greaterThanOrEqualTo(0), reason: '$state: «$text»');
        expect(box.right, lessThanOrEqualTo(width), reason: '$state: «$text»');
      }
      await _ask('screenshot', {'name': '$app-night-$state'});
    }

    Future<void> press() async {
      await tester.ensureVisible(find.text(_try));
      await tester.pump();
      await tester.tap(find.text(_try));
      await tester.pump();
    }

    await complete('nothing-yet');
    await _ask('delay', {'milliseconds': 6000});
    await press();
    await _until(tester, _waiting, () => _screen(tester).contains(_waiting));
    await complete('waiting');
    await _until(tester, _slow, () => _screen(tester).contains(_slow));
    await complete('slow');
    await _until(tester, _saved, () => _screen(tester).contains(_saved));
    await complete('saved');
    await _ask('cut');
    await press();
    await _until(tester, _notReachable, () => _screen(tester).contains(_notReachable), seconds: 17);
    await complete('not-reachable');
  });

  testWidgets('AC-11 the licence of the font and the credit of the icons are inside the app', (tester) async {
    main();
    await tester.pump();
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
  });
}
