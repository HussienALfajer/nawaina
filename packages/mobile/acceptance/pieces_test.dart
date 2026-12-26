// S-007: the page of pieces on a phone of 360 × 640. The web has the same page and the same tests in
// packages/web/acceptance; coaches.json and amounts.json are shared by both.
// The analyzer knows tests only by the folder `test`.
// ignore_for_file: invalid_use_of_visible_for_testing_member, invalid_use_of_protected_member
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nawaina_mobile/src/amount.dart';
import 'package:nawaina_mobile/src/app.dart';
import 'package:nawaina_mobile/src/look_choice.dart';
import 'package:nawaina_mobile/src/seat_look.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../test/pieces/main.dart' show PiecesApp;

// The colours of the approved spec, by hand.
const _yellow = Color(0xFFFFCF19);
const _black = Color(0xFF1A1920);
const _white = Color(0xFFFFFFFF);
const _spec = {
  Brightness.light: (ground: Color(0xFFF2F4F5), ink: _black, bad: Color(0xFFB3261F)),
  Brightness.dark: (ground: Color(0xFF16151B), ink: Color(0xFFF4F4F6), bad: Color(0xFFFF9A93)),
};

/// The states of the spec. The table is a piece of the web only.
const _states = {
  'الزر': ['رئيسي', 'على الأصفر', 'ثانوي', 'خطر', 'اتصال', 'هادئ', 'تحميل', 'قبل الاختيار', 'بلا إنترنت'],
  'زر السحب': ['عادي', 'خطأ', 'بلا إنترنت', 'قبل الاختيار', 'انتظار كابتن'],
  'حقل الكتابة': ['فارغ', 'مكتوب', 'يبحث', 'خطأ', 'بلا إنترنت'],
  'بطاقة الاختيار': ['عادي', 'تحميل', 'خطأ', 'بلا إنترنت', 'فارغ'],
  'سطر القائمة': ['عادي', 'تحميل', 'خطأ', 'بلا إنترنت', 'فارغ'],
  'التنبيه': ['معلومة', 'نجاح', 'تحذير', 'خطأ', 'بلا إنترنت'],
  'الورقة': ['عادي', 'تحميل', 'خطأ', 'بلا إنترنت', 'فارغ'],
  'التذكرة': ['جاهزة', 'بلا إنترنت', 'ملغاة', 'تحميل', 'خطأ', 'فارغ', 'حجز غير مدفوع'],
  'المقعد': [
    'فارغ',
    'اخترته',
    'محجوز لرجل',
    'محجوز لامرأة',
    'محجوز مؤقتًا',
    'لا يُباع هنا',
    'تحميل',
    'سبقك أحد',
    'بلا إنترنت',
  ],
  'البولمان': ['30 مقعدًا', '35 مقعدًا', '45 مقعدًا', 'تحميل', 'سبقك أحد', 'بلا إنترنت', 'فارغ'],
  'شريط التبويب': ['عادي'],
  'النون': ['تحميل', 'على الأصفر', 'انتظار كابتن'],
};

Finder _state(String piece, String name) => find.byKey(ValueKey('$piece/$name'));
Finder _in(Finder state, Finder what) => find.descendant(of: state, matching: what);
List<dynamic> _shared(String name) =>
    jsonDecode(File('acceptance/$name').readAsStringSync()) as List<dynamic>;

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
        final seen = at(Offset(x, y));
        final far = (seen.r - colour.r).abs() + (seen.g - colour.g).abs() + (seen.b - colour.b).abs();
        if (far * 255 < 24) found += 1;
      }
    }
    return found;
  }
}

Future<_Picture> _look(WidgetTester tester) async {
  // ignore: deprecated_member_use
  final view = tester.binding.renderViews.first;
  return (await tester.runAsync(() async {
    final image = await (view.debugLayer! as OffsetLayer).toImage(view.paintBounds);
    final points = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    final picture = _Picture(points!, image.width, image.height);
    image.dispose();
    return picture;
  }))!;
}

void main() {
  setUpAll(() async {
    final font = File('fonts/Alexandria.ttf').readAsBytes().then(ByteData.sublistView);
    await (FontLoader('packages/nawaina_mobile/Alexandria')..addFont(font)).load();
  });
  setUp(() => SharedPreferences.setMockInitialValues({}));

  /// Opens the page. It is taken away again at the end, because the noon never stops by itself.
  Future<void> open(
    WidgetTester tester, {
    Brightness setting = Brightness.light,
    double textSize = 1,
    String? name,
    bool still = false,
  }) async {
    tester.view
      ..physicalSize = const Size(360, 640)
      ..devicePixelRatio = 1;
    tester.platformDispatcher
      ..platformBrightnessTestValue = setting
      ..textScaleFactorTestValue = textSize;
    if (still) {
      tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
        disableAnimations: true,
      );
    }
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    await tester.pumpWidget(PiecesApp(key: UniqueKey(), choice: await LookChoice.load(), name: name));
    await tester.pump(const Duration(seconds: 1));
  }

  Future<void> show(WidgetTester tester, Finder what) async {
    await Scrollable.ensureVisible(tester.element(what), alignment: 0.5);
    await tester.pump();
  }

  Future<void> press(WidgetTester tester, Finder what) async {
    await show(tester, what);
    await tester.tap(what);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
  }

  SemanticsData spoken(WidgetTester tester, Finder what) => tester.getSemantics(what).getSemanticsData();
  Finder seat(String plan, int number) =>
      _in(_state('البولمان', plan), find.bySemanticsLabel(RegExp('^المقعد $number،')));
  bool enabled(SemanticsData data) => data.flagsCollection.isEnabled == ui.Tristate.isTrue;

  for (final setting in Brightness.values) {
    testWidgets('AC-1 by ${setting.name} the page shows every piece in every state of the spec', (
      tester,
    ) async {
      await open(tester, setting: setting);
      expect((await _look(tester)).at(const Offset(2, 300)), _spec[setting]!.ground);
      for (final MapEntry(key: piece, value: names) in _states.entries) {
        for (final name in names) {
          expect(_state(piece, name), findsOneWidget, reason: '$piece: $name');
        }
      }
    });

    testWidgets('AC-4 by ${setting.name} one choice card is chosen, with a frame and a tick', (tester) async {
      final semantics = tester.ensureSemantics();
      await open(tester, setting: setting);
      final cards = _state('بطاقة الاختيار', 'عادي');
      Finder card(String name) => _in(cards, find.bySemanticsLabel(RegExp('^$name')));
      bool chosen(String name) =>
          spoken(tester, card(name)).flagsCollection.isChecked == ui.CheckedState.isTrue;
      expect([chosen('تكسي أصفر'), chosen('سيارة خاصة')], [true, false]);
      Future<int> inked(String name) async {
        await show(tester, card(name));
        return (await _look(tester)).count(tester.getRect(card(name)), _spec[setting]!.ink);
      }

      final before = await inked('سيارة خاصة');
      await press(tester, card('سيارة خاصة'));
      expect([chosen('تكسي أصفر'), chosen('سيارة خاصة')], [false, true]);
      // A frame of 2.5 around a card of 312 × 80, and the filled circle of the tick.
      expect(await inked('سيارة خاصة'), greaterThan(before + 1000));

      final not = _in(cards, find.bySemanticsLabel(RegExp('لا توجد واحدة قريبة الآن')));
      expect(enabled(spoken(tester, not)), isFalse);
      await press(tester, not);
      expect([chosen('تكسي أصفر'), chosen('سيارة خاصة')], [false, true]);

      // By keyboard.
      Focus.of(tester.element(_in(cards, find.textContaining('تكسي أصفر')))).requestFocus();
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pump();
      expect([chosen('تكسي أصفر'), chosen('سيارة خاصة')], [true, false]);
      semantics.dispose();
    });

    testWidgets('AC-10 by ${setting.name} the large noon has its outline', (tester) async {
      await open(tester, setting: setting, still: true);
      for (final (name, colour) in [('تحميل', _spec[setting]!.ink), ('على الأصفر', _black)]) {
        final noon = _in(_state('النون', name), find.byType(CustomPaint)).first;
        await show(tester, noon);
        final area = tester.getRect(noon);
        expect(area.width, greaterThanOrEqualTo(48));
        expect((await _look(tester)).count(area, colour), greaterThan(200), reason: name);
      }
    });

    testWidgets('AC-22 by ${setting.name} a seat that somebody else took has the red frame and is named', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await open(tester, setting: setting);
      final plan = _state('البولمان', 'سبقك أحد');
      expect(_in(plan, find.textContaining('سبقك أحد إلى المقعد 8.', findRichText: true)), findsOneWidget);
      final lost = seat('سبقك أحد', 8);
      expect(enabled(spoken(tester, lost)), isFalse);
      await show(tester, lost);
      final around = tester.getRect(lost).inflate(6);
      expect((await _look(tester)).count(around, _spec[setting]!.bad), greaterThan(500));
      semantics.dispose();
    });

    testWidgets('AC-25 by ${setting.name} the ticket is white, and an unpaid booking is no ticket', (
      tester,
    ) async {
      await open(tester, setting: setting);
      for (final name in ['جاهزة', 'بلا إنترنت', 'ملغاة', 'حجز غير مدفوع']) {
        final company = _in(_state('التذكرة', name), find.text('رُبى للنقل'));
        await show(tester, company);
        final beside = tester.getTopLeft(company) + const Offset(1, 1);
        expect((await _look(tester)).at(beside), _white, reason: name);
      }
      expect(_in(_state('التذكرة', 'جاهزة'), find.text('14')), findsOneWidget);
      expect(
        _in(_state('التذكرة', 'بلا إنترنت'), find.textContaining('محفوظة على هاتفك', findRichText: true)),
        findsOneWidget,
      );
      final time = tester.widget<Text>(_in(_state('التذكرة', 'ملغاة'), find.text('07:30')));
      expect(time.style?.decoration, TextDecoration.lineThrough);
      final booking = _state('التذكرة', 'حجز غير مدفوع');
      expect(_in(booking, find.text('حجز غير مدفوع')), findsWidgets);
      expect(_in(booking, find.textContaining('تذكرة', findRichText: true)), findsNothing);
      expect(_in(booking, find.textContaining(RegExp(r'900\sل\.س'), findRichText: true)), findsOneWidget);
      expect(_in(booking, find.bySemanticsLabel('رمز التذكرة')), findsNothing);
    });
  }

  testWidgets('AC-2 the choice of light or dark stays after closing, in both apps', (tester) async {
    Future<Color> groundOf(MobileApp app) async {
      SharedPreferences.resetStatic();
      final never = MockClient((_) async => http.Response('', 500));
      await tester.pumpWidget(
        NawainaApp(key: UniqueKey(), app: app, client: never, choice: await LookChoice.load()),
      );
      // The first page has arrived. Above it is the sky of S-009, which is the same by day and night.
      await tester.pump(const Duration(seconds: 3));
      return (await _look(tester)).at(const Offset(2, 630));
    }

    await open(tester);
    await press(tester, find.text('داكن'));
    expect((await _look(tester)).at(const Offset(2, 300)), _spec[Brightness.dark]!.ground);
    for (final app in MobileApp.values) {
      expect(await groundOf(app), _spec[Brightness.dark]!.ground, reason: app.name);
    }
    SharedPreferences.resetStatic();
    await open(tester);
    expect((await _look(tester)).at(const Offset(2, 300)), _spec[Brightness.dark]!.ground);
    await press(tester, find.text('كالجهاز'));
    expect(await groundOf(MobileApp.captain), _spec[Brightness.light]!.ground);
  });

  testWidgets('AC-3 a field says its error with how to repair it, keeps its label, is cleared in place', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await open(tester);
    final wrong = spoken(tester, _in(_state('حقل الكتابة', 'خطأ'), find.byType(EditableText)));
    final said = [wrong.label, wrong.value, wrong.hint].join(' ');
    expect(said, contains('رقم الهاتف'));
    expect(said, contains('الرقم ناقص. اكتب عشرة أرقام تبدأ بـ 09.'));

    final written = _state('حقل الكتابة', 'مكتوب');
    final field = _in(written, find.byType(EditableText));
    await show(tester, field);
    await tester.enterText(field, 'هبة');
    await tester.pump();
    expect(_in(written, find.text('اسم الراكب')), findsOneWidget);
    await press(tester, _in(written, find.bySemanticsLabel('امسح')));
    final text = tester.widget<EditableText>(field);
    expect(text.controller.text, '');
    expect(text.focusNode.hasFocus, isTrue);
    semantics.dispose();
  });

  for (final size in [1.0, 1.15, 1.3, 2.0]) {
    testWidgets('AC-5 nothing below a list or a card moves when its content arrives, text × $size', (
      tester,
    ) async {
      await open(tester, textSize: size);
      for (final (piece, content) in [('سطر القائمة', 'كراج البولمان'), ('بطاقة الاختيار', 'تكسي أصفر')]) {
        final loading = _state(piece, 'تحميل');
        expect(_in(loading, find.text(content)), findsNothing);
        final before = tester.getSize(loading);
        await press(tester, _in(loading, find.text('أظهر المحتوى')));
        expect(_in(loading, find.text(content)), findsOneWidget);
        expect(tester.getSize(loading), before, reason: piece);
      }
    });
  }

  testWidgets('AC-6 each of the 16 place types has its icon in its colour, an unknown one the pin', (
    tester,
  ) async {
    await open(tester);
    const places = {
      'bus_station': Color(0xFF1A63D8),
      'airport': Color(0xFF1A63D8),
      'landmark': Color(0xFF7A55C7),
      'public_office': Color(0xFF7A55C7),
      'university': Color(0xFFD4551F),
      'school': Color(0xFFD4551F),
      'hospital': Color(0xFFC8322B),
      'pharmacy': Color(0xFFC8322B),
      'mosque': Color(0xFF05856A),
      'church': Color(0xFF05856A),
      'park': Color(0xFF05856A),
      'market': Color(0xFFA84A00),
      'restaurant': Color(0xFFA84A00),
      'hotel': Color(0xFFA84A00),
      'street': Color(0xFF5E5E66),
      'unknown': Color(0xFF5E5E66),
    };
    Future<String> drawing(String type, Color colour) async {
      final tile = find.byKey(ValueKey('place/$type'));
      await show(tester, tile);
      final area = tester.getRect(tile);
      final picture = await _look(tester);
      expect(picture.count(area, colour), greaterThan(900), reason: type);
      return [
        for (var y = area.top; y < area.bottom; y += 1)
          for (var x = area.left; x < area.right; x += 1)
            picture.at(Offset(x, y)).computeLuminance() > 0.6 ? '#' : '.',
      ].join();
    }

    final drawings = {for (final MapEntry(:key, :value) in places.entries) key: await drawing(key, value)};
    expect(drawings.values.toSet(), hasLength(16));
    expect(await drawing('from_the_future', places['unknown']!), drawings['unknown']);
  });

  for (final setting in Brightness.values) {
    testWidgets(
      'AC-8 AC-18 by ${setting.name}, with the largest text and a name of 40 letters, nothing is cut',
      (tester) async {
        final name = 'عبدالرحمنمصطفىالحسينيالعبداللهالمحمدالعلي'.substring(0, 40);
        await open(tester, setting: setting, textSize: 2, name: name);
        // A row that is too narrow for its content is an error of Flutter, which ends this test.
        expect(find.textContaining(name, findRichText: true).evaluate().length, greaterThan(5));

        void complete() {
          for (final element in find.byType(RichText).evaluate()) {
            final paragraph = element.renderObject! as RenderParagraph;
            final what = paragraph.text.toPlainText();
            expect(paragraph.didExceedMaxLines, isFalse, reason: what);
            expect(
              paragraph.size.height,
              greaterThanOrEqualTo(paragraph.getMaxIntrinsicHeight(paragraph.size.width) - 0.5),
              reason: what,
            );
            final box = MatrixUtils.transformRect(
              paragraph.getTransformTo(null),
              Offset.zero & paragraph.size,
            );
            expect(box.left, greaterThanOrEqualTo(-0.5), reason: what);
            expect(box.right, lessThanOrEqualTo(360.5), reason: what);
          }
        }

        complete();
        await press(tester, _in(_state('الورقة', 'عادي'), find.text('افتح الورقة')));
        complete();
        final last = find.text('ألغِ الرحلة').last;
        await show(tester, last);
        expect(tester.getRect(last).bottom, lessThanOrEqualTo(640));
        expect(tester.getRect(last).top, greaterThanOrEqualTo(0));
      },
    );
  }

  testWidgets('AC-9 everything that can be pressed is at least 48 by 48, a seat 44', (tester) async {
    final semantics = tester.ensureSemantics();
    await open(tester);
    // As tall as the page, because what the edge of the screen cuts is measured only in part.
    tester.view.physicalSize = const Size(360, 30000);
    await tester.pump();
    await tester.pump();
    final small = <String>[];
    var pressed = 0;
    void visit(SemanticsNode node) {
      final data = node.getSemanticsData();
      final flags = data.flagsCollection;
      if (flags.isButton || flags.isTextField || data.hasAction(SemanticsAction.tap)) {
        pressed += 1;
        final least = data.label.startsWith(RegExp(r'المقعد \d')) ? 44 : 48;
        final Size(:width, :height) = node.rect.size;
        if (width < least - 0.01 || height < least - 0.01) small.add('«${data.label}» $width × $height');
      }
      node.visitChildren((child) {
        visit(child);
        return true;
      });
    }

    visit(
      tester.binding.rootPipelineOwner.semanticsOwner?.rootSemanticsNode ??
          // ignore: deprecated_member_use
          tester.binding.pipelineOwner.semanticsOwner!.rootSemanticsNode!,
    );
    expect(pressed, greaterThan(60));
    expect(small, isEmpty);
    semantics.dispose();
  });

  testWidgets('AC-10 what is scrolled off the screen draws no frames', (tester) async {
    await open(tester);
    await show(tester, _state('النون', 'تحميل'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(SchedulerBinding.instance.transientCallbackCount, greaterThan(0));
    // The colours and places of the page: nothing there moves.
    await show(tester, find.byKey(const ValueKey('place/mosque')));
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(SchedulerBinding.instance.transientCallbackCount, 0);
    await show(tester, _state('النون', 'تحميل'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(SchedulerBinding.instance.transientCallbackCount, greaterThan(0));
  });

  testWidgets('AC-10 AC-15 with "reduce motion" the noon is half full and nothing on the page moves', (
    tester,
  ) async {
    await open(tester, still: true);
    final noon = _in(_state('النون', 'تحميل'), find.byType(CustomPaint)).first;
    await show(tester, noon);
    expect(SchedulerBinding.instance.transientCallbackCount, 0);
    final area = tester.getRect(noon);
    final picture = await _look(tester);
    final share = picture.count(area, _yellow) / (area.width * area.height);
    await tester.pump(const Duration(seconds: 1));
    expect((await _look(tester)).count(area, _yellow), picture.count(area, _yellow));
    // The shape covers 0.43 of its square; half of that, less the outline.
    expect(share, inInclusiveRange(0.1, 0.3));
    await show(tester, _state('زر السحب', 'انتظار كابتن'));
    expect(SchedulerBinding.instance.transientCallbackCount, 0);
  });

  group('the pull', () {
    final pull = _state('زر السحب', 'عادي');
    final track = _in(pull, find.byKey(const ValueKey('pull')));
    int orders(WidgetTester tester) =>
        int.parse(tester.widget<Text>(_in(pull, find.textContaining('الطلبات:'))).data!.split(' ').last);
    Future<void> drag(WidgetTester tester, double share) async {
      await show(tester, track);
      final box = tester.getRect(track);
      final finger = await tester.startGesture(Offset(box.right - 34, box.center.dy));
      // The first 20 only tell a pull from a press.
      await finger.moveBy(const Offset(-20, 0));
      await finger.moveBy(Offset(-(box.width - 68) * share / 2, 0));
      await tester.pump();
      await finger.moveBy(Offset(-(box.width - 68) * share / 2, 0));
      await finger.up();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pump(const Duration(milliseconds: 400));
    }

    Future<bool> atRest(WidgetTester tester) async {
      final box = tester.getRect(track);
      return (await _look(tester)).at(Offset(box.right - 12, box.center.dy)) == _black;
    }

    testWidgets('AC-12 before 72% it returns, at 72% it orders once however often it is pulled', (
      tester,
    ) async {
      await open(tester);
      await drag(tester, 0.62);
      expect(await atRest(tester), isTrue);
      expect(orders(tester), 0);
      await drag(tester, 0.76);
      expect(orders(tester), 1);
      await drag(tester, 1);
      await drag(tester, 1);
      expect(orders(tester), 1);
      await press(tester, _in(pull, find.text('أجب')));
      expect(await atRest(tester), isTrue);
      await drag(tester, 1);
      expect(orders(tester), 2);
    });

    testWidgets('AC-13 a press shows the movement; a screen reader, Enter and Space order', (tester) async {
      final semantics = tester.ensureSemantics();
      await open(tester);
      await show(tester, track);
      await tester.tap(track);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 140));
      expect(await atRest(tester), isFalse, reason: 'the movement is shown');
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      expect(await atRest(tester), isTrue);
      expect(orders(tester), 0);

      final button = _in(pull, find.bySemanticsLabel('اسحب لتطلب الآن'));
      tester.semantics.tap(find.semantics.byLabel('اسحب لتطلب الآن').first);
      await tester.pump(const Duration(milliseconds: 500));
      expect(orders(tester), 1);
      for (final (key, count) in [(LogicalKeyboardKey.enter, 2), (LogicalKeyboardKey.space, 3)]) {
        await press(tester, _in(pull, find.text('أجب')));
        Focus.of(tester.element(_in(track, find.byType(Text)).first)).requestFocus();
        await tester.pump();
        await tester.sendKeyEvent(key);
        await tester.pump(const Duration(milliseconds: 500));
        expect(orders(tester), count);
      }
      expect(button, findsWidgets);
      semantics.dispose();
    });

    testWidgets('AC-14 a finger that starts on it and moves up scrolls the page', (tester) async {
      await open(tester);
      await show(tester, track);
      final before = tester.getTopLeft(track).dy;
      final box = tester.getRect(track);
      await tester.dragFrom(Offset(box.right - 34, box.center.dy), const Offset(-15, -200));
      await tester.pump();
      expect(tester.getTopLeft(track).dy, lessThan(before - 100));
      expect(orders(tester), 0);
    });

    for (final size in [1.3, 2.0]) {
      testWidgets('AC-15 with text × $size waiting is still as high as the pull', (tester) async {
        await open(tester, textSize: size);
        final waiting = _in(_state('زر السحب', 'انتظار كابتن'), find.byKey(const ValueKey('waiting')));
        expect(tester.getSize(waiting).height, tester.getSize(track).height);
      });
    }

    testWidgets('AC-15 waiting is as high as the pull, the noon stands and the road passes to the right', (
      tester,
    ) async {
      await open(tester);
      final waiting = _state('زر السحب', 'انتظار كابتن');
      final height = tester.getSize(track).height;
      expect(tester.getSize(_in(waiting, find.byKey(const ValueKey('waiting')))).height, height);
      final road = _in(waiting, find.byKey(const ValueKey('road')));
      await show(tester, road);
      // It may have stood still off the screen (AC-10), and starts with this frame.
      await tester.pump();
      final noonAbove = tester.getRect(road).translate(0, -20);
      final row = tester.getRect(road);
      Future<List<bool>> dashes() async {
        final picture = await _look(tester);
        return [for (var x = row.left; x < row.right; x += 1) picture.at(Offset(x, row.center.dy)) == _black];
      }

      final (first, noon) = (await dashes(), (await _look(tester)).count(noonAbove, _black));
      await tester.pump(const Duration(milliseconds: 100));
      final then = await dashes();
      expect((await _look(tester)).count(noonAbove, _black), noon, reason: 'the noon stands still');
      expect(then, isNot(first));
      // The same dashes, a little further to the right.
      int same(int by) => [
        for (var x = 5; x < first.length - 5; x += 1)
          if (then[x] == first[x - by]) 1,
      ].length;
      final right = [for (var by = 1; by <= 4; by += 1) same(by)].reduce((a, b) => a > b ? a : b);
      final left = [for (var by = 1; by <= 4; by += 1) same(-by)].reduce((a, b) => a > b ? a : b);
      expect(right, greaterThan(left));
    });

    testWidgets('AC-16 without internet it says why and does not move, and comes back by itself', (
      tester,
    ) async {
      await open(tester);
      expect(_in(_state('زر السحب', 'قبل الاختيار'), find.text('اختر وجهتك أولًا')), findsOneWidget);
      await press(tester, find.text('اقطع الإنترنت'));
      expect(_in(track, find.text('ينتظر الإنترنت')), findsOneWidget);
      await drag(tester, 1);
      expect(orders(tester), 0);
      await press(tester, find.text('أعد الإنترنت'));
      expect(_in(track, find.text('اسحب لتطلب الآن')), findsOneWidget);
      await drag(tester, 1);
      expect(orders(tester), 1);
    });
  });

  testWidgets('AC-17 the sheet closes four ways and gives the focus back; nothing behind it is read', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await open(tester);
    final opener = _in(_state('الورقة', 'عادي'), find.text('افتح الورقة'));
    // The page also shows this sheet as an example, and the one without internet. Both are always there.
    final always = find.byWidgetPredicate(
      (widget) => {const ValueKey('الورقة/عادي'), const ValueKey('الورقة/بلا إنترنت')}.contains(widget.key),
    );
    final question = find.byElementPredicate((element) {
      final widget = element.widget;
      if (widget is! Text || widget.data != 'هل تلغي الرحلة؟') return false;
      return find
          .ancestor(of: find.byElementPredicate((it) => it == element), matching: always)
          .evaluate()
          .isEmpty;
    });
    final ways = <String, Future<void> Function()>{
      'its button': () => tester.tap(find.bySemanticsLabel('أغلق').last),
      'the backdrop': () => tester.tapAt(const Offset(180, 20)),
      'Escape': () => tester.sendKeyEvent(LogicalKeyboardKey.escape),
      'the back button': () => tester.binding.handlePopRoute(),
      'the choice in it': () => tester.tap(find.text('أبقِ الرحلة').last),
    };
    for (final MapEntry(key: how, value: close) in ways.entries) {
      await show(tester, opener);
      final focus = Focus.of(tester.element(opener))..requestFocus();
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(question, findsOneWidget, reason: how);
      expect(find.semantics.byLabel('افتح الورقة'), findsNothing, reason: how);
      final inside = find.ancestor(of: question, matching: find.byType(FocusScope)).first;
      for (var step = 0; step < 5; step += 1) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pump();
        final at = FocusManager.instance.primaryFocus!.context!;
        expect(
          find.descendant(of: inside, matching: find.byElementPredicate((element) => element == at)),
          findsOneWidget,
          reason: how,
        );
      }
      await close();
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(question, findsNothing, reason: how);
      expect(focus.hasPrimaryFocus, isTrue, reason: how);
    }
    semantics.dispose();
  });

  testWidgets('AC-19 the chosen tab is filled with yellow, bold, and said to be chosen', (tester) async {
    final semantics = tester.ensureSemantics();
    await open(tester);
    final bar = _state('شريط التبويب', 'عادي');
    Finder tab(String word) => _in(bar, find.bySemanticsLabel(word));
    await press(tester, tab('تذاكر'));
    await tester.pump(const Duration(seconds: 1));
    for (final (word, chosen) in [('تذاكر', true), ('الرئيسية', false), ('رسائل', false), ('حسابك', false)]) {
      expect(
        spoken(tester, tab(word)).flagsCollection.isSelected == ui.Tristate.isTrue,
        chosen,
        reason: word,
      );
      final yellow = (await _look(tester)).count(tester.getRect(tab(word)), _yellow);
      expect(yellow, chosen ? greaterThan(100) : 0, reason: word);
      final style = tester.widget<Text>(_in(bar, find.text(word))).style;
      expect(style?.fontWeight, chosen ? FontWeight.w700 : FontWeight.w400, reason: word);
    }
    semantics.dispose();
  });

  for (final coach in _shared('coaches.json').cast<Map<String, dynamic>>()) {
    final seats = coach['seats'] as int;
    testWidgets('AC-20 AC-24 of $seats seats each stands in its place, and none is under 44', (tester) async {
      final semantics = tester.ensureSemantics();
      await open(tester);
      final plan = '$seats مقعدًا';
      expect(
        _in(_state('البولمان', plan), find.bySemanticsLabel(RegExp(r'^المقعد \d+،'))),
        findsNWidgets(seats),
      );
      final (columns, lines) = (<int, double>{}, <int, double>{});
      for (final (row, cells) in (coach['rows'] as List<dynamic>).cast<List<dynamic>>().indexed) {
        for (final (column, number) in cells.indexed) {
          if (number is! int) continue;
          final box = tester.getRect(seat(plan, number));
          expect(box.width, greaterThanOrEqualTo(44), reason: 'seat $number');
          expect(box.height, greaterThanOrEqualTo(44), reason: 'seat $number');
          expect(box.left, greaterThanOrEqualTo(0));
          expect(box.right, lessThanOrEqualTo(360));
          expect(box.center.dx, closeTo(columns[column] ??= box.center.dx, 0.5), reason: 'seat $number');
          expect(box.center.dy, closeTo(lines[row] ??= box.center.dy, 0.5), reason: 'seat $number');
        }
      }
      for (final places in [columns, lines]) {
        final rising = [for (final at in places.keys.toList()..sort()) places[at]!];
        expect(rising, [...rising]..sort());
      }
      expect(columns, hasLength(5));
      semantics.dispose();
    });
  }

  testWidgets('AC-21 every look says number and state, and is explained in words beside the plan', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await open(tester);
    const looks = ['فارغ', 'اخترته', 'محجوز لرجل', 'محجوز لامرأة', 'محجوز مؤقتًا', 'لا يُباع هنا'];
    final drawings = <String>{};
    for (final look in looks) {
      final one = _in(_state('المقعد', look), find.bySemanticsLabel(RegExp('^المقعد \\d+، $look\$')));
      expect(one, findsOneWidget, reason: look);
      expect(_in(_state('البولمان', '45 مقعدًا'), find.text(look)), findsOneWidget);
      await show(tester, one);
      final area = tester.getRect(one);
      final picture = await _look(tester);
      // Light or dark only, so without its colours, and against what the seat itself is painted in.
      final base = picture.at(area.topCenter + const Offset(0, 6)).computeLuminance();
      drawings.add(
        [
          for (var y = area.top; y < area.bottom; y += 2)
            for (var x = area.left; x < area.right; x += 2)
              (picture.at(Offset(x, y)).computeLuminance() - base).abs() > 0.2 ? '#' : '.',
        ].join(),
      );
    }
    expect(drawings, hasLength(looks.length));
    semantics.dispose();
  });

  test('AC-21 each of the seven domain states gets the look of the table', () {
    SeatLook of(SeatState state, {bool mine = false, Passenger passenger = Passenger.woman}) =>
        seatLook(state, mine: mine, passenger: passenger);
    expect(of(SeatState.available), SeatLook.free);
    expect(of(SeatState.held), SeatLook.held);
    expect(of(SeatState.held, mine: true), SeatLook.chosen);
    for (final state in [SeatState.awaitingPayment, SeatState.paymentSubmitted, SeatState.sold]) {
      expect(of(state), SeatLook.woman);
      expect(of(state, passenger: Passenger.man), SeatLook.man);
    }
    expect(of(SeatState.blocked), SeatLook.unsold);
    expect(of(SeatState.allotted), SeatLook.unsold);
    expect(SeatState.values, hasLength(7));
  });

  testWidgets('AC-22 AC-23 only a free or the chosen seat can be pressed, and none without internet', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await open(tester);
    final plan = _state('البولمان', '45 مقعدًا');
    Finder named(String what) => _in(plan, find.bySemanticsLabel(RegExp('، $what\$')));
    expect(named('اخترته'), findsOneWidget);
    final free = tester.getSemantics(named('فارغ').first).label;
    await press(tester, named('فارغ').first);
    expect(tester.getSemantics(named('اخترته')).label, free.replaceAll('فارغ', 'اخترته'));
    await press(tester, named('اخترته'));
    expect(named('اخترته'), findsNothing);
    for (final what in ['محجوز لرجل', 'محجوز لامرأة', 'محجوز مؤقتًا', 'لا يُباع هنا']) {
      expect(enabled(spoken(tester, named(what).first)), isFalse, reason: what);
      await press(tester, named(what).first);
      expect(named('اخترته'), findsNothing, reason: what);
    }

    final offline = _state('البولمان', 'بلا إنترنت');
    expect(_in(offline, find.textContaining('10:42', findRichText: true)), findsOneWidget);
    final seats = _in(offline, find.bySemanticsLabel(RegExp(r'^المقعد \d+،')));
    expect(seats.evaluate().length, greaterThan(9));
    for (var at = 0; at < seats.evaluate().length; at += 1) {
      expect(enabled(spoken(tester, seats.at(at))), isFalse);
    }
    final faded = _in(offline, find.byWidgetPredicate((widget) => widget is Opacity && widget.opacity < 0.8));
    expect(find.descendant(of: faded, matching: seats.first), findsOneWidget);
    semantics.dispose();
  });

  test('AC-26 every amount is written as the shared cases say', () {
    for (final one in _shared('amounts.json').cast<Map<String, dynamic>>()) {
      expect(amount(one['minor'] as int).replaceAll('\u00a0', ' '), one['text']);
    }
  });
}
