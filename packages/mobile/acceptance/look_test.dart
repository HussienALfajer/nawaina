// S-006: how the connection check looks in the mobile apps, in every state, by day and by night. What
// only a phone can show (its own setting, the files inside the app) is in look.dart beside this file.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/src/app.dart';

const _try = 'جرّب الاتصال';
const _retry = 'أعد المحاولة';
const _waiting = 'جارٍ الاتصال…';
const _slow = 'الاتصال بطيء، ما زلنا نحاول…';
const _requestId = '01981111-2222-7333-8444-555555555555';

// The colours of the approved spec, by hand.
const _yellow = Color(0xFFFFCF19);
const _black = Color(0xFF1A1920);
const _white = Color(0xFFFFFFFF);
const _rest = Color(0xFF8E8D99);
const _spec = {
  Brightness.light: (
    ground: Color(0xFFF2F4F5),
    bone: Color(0xFFE3E5E9),
    disc: _black,
    information: Color(0xFFE3ECFB),
    success: Color(0xFFDDF3EC),
    error: Color(0xFFFBE4E2),
    informationIcon: Color(0xFF1A63D8),
    successIcon: Color(0xFF046B55),
    errorIcon: Color(0xFFB3261F),
  ),
  Brightness.dark: (
    ground: Color(0xFF16151B),
    bone: Color(0xFF373643),
    disc: Color(0xFF0B0B0F),
    information: Color(0xFF1B2C4A),
    success: Color(0xFF12352C),
    error: Color(0xFF47201E),
    informationIcon: Color(0xFF8DB6FF),
    successIcon: Color(0xFF5FD6B5),
    errorIcon: Color(0xFFFF9A93),
  ),
};

http.Response _json(int status, Map<String, Object> body) => http.Response(jsonEncode(body), status);
final _saved = _json(201, {
  'id': _requestId,
  'number': 12,
  'app': 'customer',
  'receivedAt': '2026-12-24T22:05:00.000Z',
});
http.Response _problem(int status, String code) => _json(status, {
  'type': 'about:blank',
  'title': code,
  'status': status,
  'code': code,
  'requestId': _requestId,
});

/// What is on the screen, point by point.
class _Picture {
  _Picture(this._points, this._width, this._height);
  final ByteData _points;
  final int _width;
  final int _height;

  Color at(Offset place) {
    final (x, y) = (place.dx.floor().clamp(0, _width - 1), place.dy.floor().clamp(0, _height - 1));
    final point = _points.getUint32((y * _width + x) * 4);
    return Color((point >> 8) | ((point & 0xFF) << 24));
  }

  int count(Rect area, Color colour) {
    var found = 0;
    for (var y = area.top; y < area.bottom; y += 1) {
      for (var x = area.left; x < area.right; x += 1) {
        if (_near(at(Offset(x, y)), colour)) found += 1;
      }
    }
    return found;
  }
}

bool _near(Color one, Color other) =>
    ((one.r - other.r).abs() + (one.g - other.g).abs() + (one.b - other.b).abs()) * 255 < 24;

/// Its views are one point for each logical pixel.
Future<_Picture> _look(WidgetTester tester) async {
  // ignore: deprecated_member_use
  final view = tester.binding.renderViews.first;
  final layer = view.debugLayer! as OffsetLayer;
  return (await tester.runAsync(() async {
    final image = await layer.toImage(view.paintBounds);
    final points = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    final picture = _Picture(points!, image.width, image.height);
    image.dispose();
    return picture;
  }))!;
}

String _plain(String text) => text.replaceAll(RegExp('[\u2066-\u2069]'), '');
Finder _shows(String text) => find.byWidgetPredicate(
  (widget) => widget is RichText && _plain(widget.text.toPlainText()).replaceAll('\n', '') == text,
);

/// The part of the screen with this colour around a place.
Rect _area(_Picture picture, Offset from, Color colour) {
  var (left, right, top, bottom) = (from.dx, from.dx, from.dy, from.dy);
  while (left > 0 && _near(picture.at(Offset(left - 1, from.dy)), colour)) {
    left -= 1;
  }
  while (right < 360 && _near(picture.at(Offset(right, from.dy)), colour)) {
    right += 1;
  }
  while (top > 0 && _near(picture.at(Offset(from.dx, top - 1)), colour)) {
    top -= 1;
  }
  while (bottom < 640 && _near(picture.at(Offset(from.dx, bottom)), colour)) {
    bottom += 1;
  }
  return Rect.fromLTRB(left, top, right, bottom);
}

void main() {
  setUpAll(() async {
    final file = File('fonts/Alexandria.ttf');
    // Without it every test below fails and says what is missing on the screen.
    if (!file.existsSync()) return;
    final font = file.readAsBytes().then(ByteData.sublistView);
    await (FontLoader('packages/nawaina_mobile/Alexandria')..addFont(font)).load();
  });

  /// Opens an app on a phone of 360 × 640.
  Future<List<String>> open(
    WidgetTester tester,
    Brightness setting, {
    MobileApp app = MobileApp.customer,
    List<FutureOr<http.Response> Function()> answers = const [],
    double textSize = 1,
  }) async {
    tester.view
      ..physicalSize = const Size(360, 640)
      ..devicePixelRatio = 1;
    tester.platformDispatcher
      ..platformBrightnessTestValue = setting
      ..textScaleFactorTestValue = textSize;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    final requests = <String>[];
    final server = MockClient((request) async {
      requests.add(request.url.path);
      return answers[requests.length - 1]();
    });
    await tester.pumpWidget(NawainaApp(app: app, client: server));
    await tester.pump(const Duration(seconds: 1));
    return requests;
  }

  Future<void> press(WidgetTester tester, String button) async {
    await tester.ensureVisible(find.text(button));
    await tester.tap(find.text(button));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));
  }

  /// Where the circle of the button is: at its end, which in Arabic is on the left.
  Rect circle(WidgetTester tester, String button, _Picture picture, Color colour) {
    final text = tester.getRect(find.text(button));
    // 9 from the edge of the button, which is 24 from the edge of the screen.
    return _area(picture, Offset(24 + 9 + 4, text.center.dy), colour);
  }

  for (final setting in Brightness.values) {
    final spec = _spec[setting]!;

    for (final app in MobileApp.values) {
      testWidgets('AC-1 the ${app.name} app on a phone set to ${setting.name} has the colours of the spec', (
        tester,
      ) async {
        await open(tester, setting, app: app);
        final picture = await _look(tester);
        expect(picture.at(const Offset(2, 2)), spec.ground);
        expect(picture.at(const Offset(358, 638)), spec.ground);

        final text = tester.getRect(find.text(_try));
        final button = _area(picture, Offset(180, text.top - 6), _yellow);
        expect(button.height, greaterThanOrEqualTo(60));
        expect(picture.count(Rect.fromLTRB(24, button.top, 336, button.bottom), _yellow), greaterThan(8000));
        final disc = circle(tester, _try, picture, _black);
        expect(disc.height, closeTo(42, 24));
        final place = Rect.fromLTWH(33, text.center.dy - 21, 42, 42);
        expect(picture.count(place, _white), greaterThan(20), reason: 'the arrow is white');
        expect(picture.count(place, _black), greaterThan(900), reason: 'the circle is black');

        // Alexandria is loaded under this name only, and nothing else is on the screen.
        for (final paragraph in tester.renderObjectList<RenderParagraph>(find.byType(RichText))) {
          paragraph.text.visitChildren((span) {
            final style = (span as TextSpan).style;
            if (style != null) expect(style.fontFamily, 'packages/nawaina_mobile/Alexandria');
            return true;
          });
        }
        final order = tester
            .renderObjectList<RenderParagraph>(find.byType(RichText))
            .map((paragraph) => _plain(paragraph.text.toPlainText()));
        final name = app == MobileApp.customer ? 'نوينا' : 'نوينا كابتن';
        expect(order, [name, 'فحص الاتصال', 'لم تجرّب الاتصال بعد.', _try]);
      });
    }

    testWidgets('AC-2 by ${setting.name} the button is grey while it waits, its noon fills and empties', (
      tester,
    ) async {
      final answer = Completer<http.Response>();
      final requests = await open(tester, setting, answers: [() => answer.future]);
      await press(tester, _try);
      final middle = tester.getCenter(find.text(_try)).dy;
      final place = Rect.fromLTWH(33, middle - 21, 42, 42).deflate(3);
      final levels = <double>[];
      for (var look = 0; look < 14; look += 1) {
        final picture = await _look(tester);
        expect(picture.at(Offset(180, middle - 27)), spec.bone);
        expect(picture.count(place, spec.disc), greaterThan(300), reason: 'the noon is on its circle');
        final (yellow, rest) = (picture.count(place, _yellow), picture.count(place, _rest));
        levels.add(yellow / (yellow + rest));
        await tester.pump(const Duration(milliseconds: 200));
      }
      expect(levels.reduce((a, b) => a > b ? a : b), greaterThan(0.95), reason: '$levels');
      expect(levels.reduce((a, b) => a < b ? a : b), lessThan(0.05), reason: '$levels');

      await press(tester, _try);
      await tester.pump(const Duration(seconds: 1));
      expect(_shows(_slow), findsOneWidget);
      answer.complete(_saved);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 10));
      expect(requests, hasLength(1));
      final after = await _look(tester);
      expect(after.at(Offset(180, middle - 27)), _yellow);
      expect(after.count(place, _white), greaterThan(20), reason: 'the arrow is back');
    });

    testWidgets('AC-3 by ${setting.name} with "reduce motion" the noon stands half full', (tester) async {
      tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
        disableAnimations: true,
      );
      await open(tester, setting, answers: [() => Completer<http.Response>().future]);
      await press(tester, _try);
      expect(_shows(_waiting), findsOneWidget);
      final place = Rect.fromLTWH(33, tester.getCenter(find.text(_try)).dy - 21, 42, 42).deflate(3);
      Future<double> level() async {
        final picture = await _look(tester);
        final (yellow, rest) = (picture.count(place, _yellow), picture.count(place, _rest));
        return yellow / (yellow + rest);
      }

      final first = await level();
      expect(first, inInclusiveRange(0.3, 0.7));
      await tester.pump(const Duration(milliseconds: 700));
      expect(await level(), first);
      await tester.pump(const Duration(seconds: 3));
      expect(_shows(_slow), findsOneWidget);
      expect(await level(), first);
      await tester.pump(const Duration(seconds: 15));
    });

    for (final textSize in [1.0, 2.0]) {
      testWidgets(
        'AC-4 AC-7 AC-8 by ${setting.name}, text × $textSize: every state has its notice, can be read and is complete',
        (tester) async {
          final waiting = Completer<http.Response>();
          await open(
            tester,
            setting,
            textSize: textSize,
            answers: [
              () => waiting.future,
              () => throw const SocketException('cut'),
              () => _problem(503, 'database_unavailable'),
              () => _problem(500, 'internal_error'),
            ],
          );

          Future<void> complete(String sentence, Color ground, Color icon) async {
            expect(_shows(sentence), findsOneWidget);
            await tester.ensureVisible(_shows(sentence));
            await tester.pump();
            final picture = await _look(tester);
            final text = tester.getRect(_shows(sentence));
            // Beside the text, on the side where it begins.
            final beside = Rect.fromLTRB(
              text.right,
              text.top.clamp(0, 600),
              336,
              (text.top + 40).clamp(0, 640),
            );
            expect(picture.count(beside, ground), greaterThan(200), reason: sentence);
            expect(picture.count(beside, icon), greaterThan(20), reason: 'the icon of «$sentence»');

            for (final element in find.byType(RichText).evaluate()) {
              final paragraph = element.renderObject! as RenderParagraph;
              expect(paragraph.textDirection, TextDirection.rtl);
              expect(paragraph.didExceedMaxLines, isFalse);
              final wanted = paragraph.getMaxIntrinsicHeight(paragraph.size.width);
              expect(paragraph.size.height, greaterThanOrEqualTo(wanted - 0.5));
              final box = paragraph.localToGlobal(Offset.zero) & paragraph.size;
              expect(box.left, greaterThanOrEqualTo(0));
              expect(box.right, lessThanOrEqualTo(360));
              await Scrollable.ensureVisible(element);
              await tester.pump();
              final reached = paragraph.localToGlobal(Offset.zero);
              expect(reached.dy, greaterThanOrEqualTo(0));

              // What is written in which colour on which one, as the eye sees it.
              final seen = await _look(tester);
              final on = seen.at(reached + const Offset(1, 1));
              paragraph.text.visitChildren((span) {
                final colour = (span as TextSpan).style?.color ?? paragraph.text.style!.color!;
                final contrast = _contrast(colour, on);
                expect(contrast, greaterThanOrEqualTo(4.5), reason: '«${span.text}»: $colour on $on');
                return true;
              });
            }
          }

          await complete('لم تجرّب الاتصال بعد.', spec.information, spec.informationIcon);
          await press(tester, _try);
          await complete(_waiting, spec.information, spec.informationIcon);
          await tester.pump(const Duration(seconds: 3));
          await complete(_slow, spec.information, spec.informationIcon);
          waiting.complete(_saved);
          await tester.pump(const Duration(milliseconds: 10));
          await tester.pump(const Duration(milliseconds: 10));
          await complete(
            'وصل طلبك وحُفظ برقم 12 عند الساعة 01:05 بتوقيت سوريا.',
            spec.success,
            spec.successIcon,
          );
          await press(tester, _try);
          await complete(
            'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.',
            spec.error,
            spec.errorIcon,
          );
          await press(tester, _retry);
          await complete(
            'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.',
            spec.error,
            spec.errorIcon,
          );
          await press(tester, _retry);
          await complete(
            'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز: $_requestId',
            spec.error,
            spec.errorIcon,
          );
        },
      );
    }
  }
}

double _contrast(Color one, Color other) {
  final (a, b) = (one.computeLuminance(), other.computeLuminance());
  return ((a > b ? a : b) + 0.05) / ((a > b ? b : a) + 0.05);
}
