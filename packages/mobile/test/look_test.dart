// What stands on what, as it is drawn: every text and every icon of a screen may use only the pairs
// of packages/brand, because only those are measured. Holds for each piece that a screen shows.
import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/src/app.dart';
import 'package:nawaina_mobile/src/generated/look.dart';
import 'package:nawaina_mobile/src/l10n/texts.dart';
import 'package:nawaina_mobile/src/look_icon.dart';
import 'package:nawaina_mobile/src/noon.dart';
import 'package:nawaina_mobile/src/notice.dart';
import 'package:nawaina_mobile/src/theme.dart';
import 'package:material_ui/material_ui.dart' show MaterialApp, Material;

void main() {
  /// The pairs on the screen that the source does not have.
  Future<List<String>> unlisted(WidgetTester tester, LookColours colours) async {
    // ignore: deprecated_member_use
    final view = tester.binding.renderViews.first;
    final (points, width) = (await tester.runAsync(() async {
      final image = await (view.debugLayer! as OffsetLayer).toImage(view.paintBounds);
      return ((await image.toByteData(format: ui.ImageByteFormat.rawRgba))!, image.width);
    }))!;
    Color behind(Finder finder) {
      final place = tester.getTopLeft(finder);
      final point = points.getUint32((place.dy.floor() * width + place.dx.floor()) * 4);
      return Color((point >> 8) | ((point & 0xFF) << 24));
    }

    final found = <(Color, Color, {bool isText})>{};
    for (final element in find.byType(RichText).evaluate()) {
      final text = element.widget as RichText;
      final on = behind(find.byElementPredicate((other) => other == element));
      text.text.visitChildren((span) {
        found.add((span.style?.color ?? text.text.style!.color!, on, isText: true));
        return true;
      });
    }
    for (final element in find.byType(LookIcon).evaluate()) {
      final on = behind(find.byElementPredicate((other) => other == element));
      found.add(((element.widget as LookIcon).colour, on, isText: false));
    }
    if (find.byType(FillingNoon).evaluate().isNotEmpty) {
      found
        ..add((colours.brand, behind(find.byType(FillingNoon)), isText: false))
        ..add((colours.noonRest, behind(find.byType(FillingNoon)), isText: false));
    }
    expect(found.length, greaterThan(1));
    return [
      for (final pair in found)
        if (!colours.pairs.contains(pair)) '$pair',
    ];
  }

  for (final (setting, colours) in [
    (Brightness.light, LookColours.day),
    (Brightness.dark, LookColours.night),
  ]) {
    testWidgets('by ${setting.name} the pieces use only pairs of the source', (tester) async {
      tester.view
        ..physicalSize = const Size(360, 900)
        ..devicePixelRatio = 1;
      tester.platformDispatcher.platformBrightnessTestValue = setting;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearAllTestValues);
      final answer = Completer<http.Response>();
      await tester.pumpWidget(NawainaApp(app: MobileApp.captain, client: MockClient((_) => answer.future)));
      await tester.pump(const Duration(seconds: 2));
      expect(await unlisted(tester, colours), isEmpty, reason: 'at first');
      await tester.enterText(find.byType(EditableText), '0944000123');
      await tester.pump(const Duration(seconds: 2));
      expect(await unlisted(tester, colours), isEmpty, reason: 'with a number');
      await tester.tap(find.text('أرسل الرمز'));
      await tester.pump(const Duration(seconds: 1));
      expect(await unlisted(tester, colours), isEmpty, reason: 'while waiting');
      answer.complete(http.Response('', 500));
      await tester.pump(const Duration(milliseconds: 10));
      await tester.pump(const Duration(seconds: 1));
      expect(await unlisted(tester, colours), isEmpty, reason: 'after an error');

      final icons = <LookShape>{};
      for (final kind in NoticeKind.values) {
        await tester.pumpWidget(
          MaterialApp(
            theme: themeOf(setting),
            locale: const Locale('ar'),
            localizationsDelegates: Texts.localizationsDelegates,
            supportedLocales: Texts.supportedLocales,
            home: Material(
              child: Notice(kind: kind, text: 'One. Two.'),
            ),
          ),
        );
        expect(await unlisted(tester, colours), isEmpty, reason: kind.name);
        icons.add(tester.widget<LookIcon>(find.byType(LookIcon)).shape);
      }
      expect(icons, hasLength(NoticeKind.values.length), reason: 'told apart without colour');

      // And a pair that nobody measured is found.
      await tester.pumpWidget(
        ColoredBox(
          color: colours.card,
          child: Column(
            children: [
              LookIcon(LookIcons.forward, colour: colours.brand),
              LookIcon(LookIcons.forward, colour: colours.link),
            ],
          ),
        ),
      );
      expect(await unlisted(tester, colours), hasLength(1));
    });
  }

  testWidgets('of two sentences the first is bold, and one alone is not', (tester) async {
    Future<List<String>> bold(String text) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Material(
            child: Notice(kind: NoticeKind.error, text: text),
          ),
        ),
      );
      final found = <String>[];
      tester.widget<RichText>(find.byType(RichText)).text.visitChildren((span) {
        final part = (span as TextSpan).text ?? '';
        if (part.isNotEmpty && span.style?.fontWeight == FontWeight.w700) found.add(part);
        return true;
      });
      return found;
    }

    expect(await bold('One. Two.'), ['One.']);
    expect(await bold('One alone.'), isEmpty);
  });
}
