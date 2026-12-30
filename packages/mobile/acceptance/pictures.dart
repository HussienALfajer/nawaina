// What the tests see, for people: `pnpm pictures` runs them with PICTURES, the folder to draw in, and then every
// `picture` leaves the screen there and every `film` its movement, frame beside frame. In any other run nothing is
// drawn and nothing is different.
// ignore_for_file: invalid_use_of_visible_for_testing_member
import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

final _folder = Platform.environment['PICTURES'] ?? '';

/// Whether this run draws.
final bool drawing = _folder.isNotEmpty;

const _font = 'packages/nawaina_mobile/Alexandria';

/// The bars of the phone above and below the app, and its keyboard. The one below is twice as high on a phone with
/// Android's three buttons.
const _bar = 24.0;
final double _below = Platform.environment['PICTURES_BUTTONS'] == null ? _bar : 48;
const _keyboard = 260.0;

/// Points of a picture for each point of the phone.
const _sharp = 2.0;

// --- the phone around the app

double _up = 0;
Duration _before = Duration.zero;
bool _isWatching = false;

TestFlutterView get _view => TestWidgetsFlutterBinding.instance.platformDispatcher.implicitView!;
Size get _phone => _view.physicalSize / _view.devicePixelRatio;

/// From now on the app is drawn as between the bars of a phone, and its keyboard comes with a field that is written
/// in and goes with it. For `setUpAll`.
void showPhone() {
  if (!drawing || _isWatching) return;
  _isWatching = true;
  WidgetsApp.debugAllowBannerOverride = false;
  TestWidgetsFlutterBinding.ensureInitialized().addPersistentFrameCallback(_moveKeyboard);
}

/// The largest text that many phones offer. A page that has a form of its own for larger ones can break its words here,
/// so by night the large text is this one.
const _larger = 1.3;

void _moveKeyboard(Duration now) {
  final past = now - _before;
  _before = now;
  final phone = TestWidgetsFlutterBinding.instance.platformDispatcher;
  if (phone.textScaleFactor > _larger && phone.platformBrightness == Brightness.dark) {
    scheduleMicrotask(() => phone.textScaleFactorTestValue = _larger);
  }
  final keys = TestWidgetsFlutterBinding.instance.testTextInput;
  final goal = keys.isRegistered && keys.isVisible ? _keyboard : 0.0;
  // In 250 ms, as on a phone. A new test begins with a new clock.
  final step = past.isNegative ? _keyboard : _keyboard * past.inMilliseconds / 250;
  final up = goal > _up ? min(goal, _up + step) : max(goal, _up - step);
  // A test that opens its phone gives it another number of points.
  if (up == _up && _view.viewPadding.top == _bar * _view.devicePixelRatio) return;
  _up = up;
  // Between two frames: the app looks where its field went once the next one is laid out.
  scheduleMicrotask(() {
    _bars();
    TestWidgetsFlutterBinding.instance.scheduleFrame();
  });
}

void _bars() {
  final view = _view;
  final ratio = view.devicePixelRatio;
  view
    ..viewPadding = FakeViewPadding(top: _bar * ratio, bottom: _below * ratio)
    ..padding = FakeViewPadding(top: _bar * ratio, bottom: max(0, _below - _up) * ratio)
    ..viewInsets = FakeViewPadding(bottom: _up * ratio);
}

// --- a picture

/// How the phone is set: `day`, `night`, `day-large` or `night-130`.
String _look(WidgetTester tester) {
  final phone = tester.platformDispatcher;
  final light = phone.platformBrightness == Brightness.dark ? 'night' : 'day';
  return switch (phone.textScaleFactor) {
    > 1.5 => '$light-large',
    > 1.1 => '$light-130',
    _ => light,
  };
}

String? _test;
final _states = <({String name, ui.Image image})>[];
final _counted = <String, int>{};

/// The state on the screen as `<look>-<number>-<name>.png`. What lies further down follows as `…-below-<n>.png`.
Future<void> picture(WidgetTester tester, String name) async {
  if (!drawing) return;
  final look = _look(tester);
  if (_test != tester.testDescription) {
    _test = tester.testDescription;
    addTearDown(() => _sheet(tester, look));
  }
  final number = '${_counted.update(look, (one) => one + 1, ifAbsent: () => 1)}'.padLeft(2, '0');
  final (size, ratio) = (tester.view.physicalSize, tester.view.devicePixelRatio);
  // The drawings of the cars are read as sharp as the phone is.
  tester.view
    ..devicePixelRatio = ratio * _sharp
    ..physicalSize = size * _sharp;
  _bars();
  await _read(tester);
  final file = '$look-$number-$name';
  final part = _longest(tester);
  final left = part?.pixels;
  if (part != null) await _asFound(tester, part);
  _states.add((name: name, image: await _save(tester, file)));
  if (part != null) {
    final (before, height) = (part.pixels, part.viewportDimension);
    var below = 0;
    // A page of more than five screens is seen in its first five.
    for (
      var at = before + height * .85;
      below < 4 && at < part.maxScrollExtent + height * .85;
      at += height * .85
    ) {
      final to = min(at, part.maxScrollExtent);
      if (to - part.pixels < 8) break;
      part.jumpTo(to);
      await _read(tester);
      below += 1;
      _states.add((name: '$name ↓$below', image: await _save(tester, '$file-below-$below')));
    }
    part.jumpTo(left!);
  }
  tester.view
    ..devicePixelRatio = ratio
    ..physicalSize = size;
  _bars();
  await tester.pump();
}

/// A test brings what it presses or reads into sight, and leaves the page there. A person finds it at its top, and with
/// the keyboard open where the app moves it, so that the field is seen.
Future<void> _asFound(WidgetTester tester, ScrollPosition part) async {
  part.jumpTo(part.minScrollExtent);
  await tester.pump();
  if (_up == 0) return;
  for (final field in tester.stateList<EditableTextState>(find.byType(EditableText)).toList()) {
    if (!field.widget.focusNode.hasFocus) continue;
    final place = field.renderEditable.getLocalRectForCaret(field.textEditingValue.selection.extent);
    field.renderEditable.showOnScreen(rect: field.widget.scrollPadding.inflateRect(place));
    await tester.pump();
  }
}

/// What a finger would move: the largest part that scrolls up and down.
ScrollPosition? _longest(WidgetTester tester) {
  ScrollPosition? longest;
  var largest = 0.0;
  for (final element in find.byType(Scrollable).hitTestable().evaluate()) {
    final part = (element as StatefulElement).state as ScrollableState;
    if (part.position.axis != Axis.vertical || part.position.maxScrollExtent < 8) continue;
    final size = element.size!;
    if (size.width * size.height <= largest) continue;
    largest = size.width * size.height;
    longest = part.position;
  }
  return longest;
}

/// The photos and drawings are read, which takes the time of the computer and none of the test's.
Future<void> _read(WidgetTester tester) async {
  for (var i = 0; i < 60; i++) {
    await tester.pump();
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 10)));
    if (i >= 1 && imageCache.pendingImageCount == 0) break;
  }
  await tester.pump();
}

/// With the shadows, which a test draws as black edges.
Future<T> _shaded<T>(WidgetTester tester, Future<T> Function() draw) async {
  void paintAgain(RenderObject each) {
    each.markNeedsPaint();
    each.visitChildren(paintAgain);
  }

  final view = tester.binding.renderViews.first;
  debugDisableShadows = false;
  paintAgain(view);
  try {
    await tester.pump();
    return await draw();
  } finally {
    debugDisableShadows = true;
    paintAgain(view);
  }
}

/// The app and what the phone draws over it, [scale] of the points of its screen.
Future<ui.Image> _screen(WidgetTester tester, double scale) async {
  final layer = tester.binding.renderViews.first.debugLayer! as OffsetLayer;
  final app = await layer.toImage(Offset.zero & tester.view.physicalSize, pixelRatio: scale);
  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder)
    ..drawImage(app, Offset.zero, Paint())
    ..scale(scale * tester.view.devicePixelRatio);
  _drawPhone(canvas, _phone);
  final image = await recorder.endRecording().toImage(app.width, app.height);
  app.dispose();
  return image;
}

Future<ui.Image> _save(WidgetTester tester, String name) => _shaded(
  tester,
  () async => (await tester.runAsync(() async {
    final image = await _screen(tester, 1);
    await _write(name, image);
    return image;
  }))!,
);

Future<void> _write(String name, ui.Image image) async {
  final png = await image.toByteData(format: ui.ImageByteFormat.png);
  final file = name.replaceAll(RegExp(r'[^\w\u0621-\u064a]+'), '-').replaceAll(RegExp(r'-+$'), '');
  File('$_folder/$file.png').writeAsBytesSync(png!.buffer.asUint8List());
}

/// What the phone draws over the app: its marks in the colour that the app asks for, and the place of its keyboard.
void _drawPhone(Canvas canvas, Size phone) {
  final marks = SystemChrome.latestStyle?.statusBarIconBrightness;
  final ink = Paint()..color = Color(marks == Brightness.light ? 0xFFFFFFFF : 0xFF000000);
  _label(canvas, '9:30', const Offset(16, 5), ink.color, 11);
  for (final (i, width) in [12.0, 12.0, 20.0].indexed) {
    final left = phone.width - 76 + i * 18;
    canvas.drawRRect(RRect.fromLTRBR(left, 7, left + width, 17, const Radius.circular(2)), ink);
  }
  if (_up > 0) {
    canvas.drawRect(
      Rect.fromLTRB(0, phone.height - _up, phone.width, phone.height),
      Paint()..color = const Color(0xFF8A8F98),
    );
  }
  // Android itself keeps these apart from what is under them.
  final grey = Paint()..color = const Color(0xFF808080);
  final middle = Offset(phone.width / 2, phone.height - _below / 2);
  if (_below == _bar) {
    final line = Rect.fromCenter(center: middle, width: 108, height: 4);
    canvas.drawRRect(RRect.fromRectAndRadius(line, const Radius.circular(2)), grey);
  } else {
    for (final side in [-1, 0, 1]) {
      canvas.drawCircle(middle + Offset(side * phone.width / 4, 0), 7, grey);
    }
  }
}

void _label(Canvas canvas, String text, Offset at, Color ink, double size, {double widest = 400}) {
  TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(fontFamily: _font, fontWeight: FontWeight.w500, fontSize: size, color: ink),
      ),
      textDirection: TextDirection.ltr,
      maxLines: 1,
      ellipsis: '…',
    )
    ..layout(maxWidth: widest)
    ..paint(canvas, at);
}

/// Pictures beside each other with a line over each, `<name>-<page>.png`.
Future<void> _pages(
  String name,
  String title,
  List<({ui.Image image, String label, bool isLoud})> all, {
  required double width,
  required int perRow,
  required int rows,
}) async {
  final (gap, label, head) = (6.0, 18.0, 22.0);
  final height = width * all.first.image.height / all.first.image.width;
  final onPage = perRow * rows;
  for (var start = 0, page = 1; start < all.length; start += onPage, page++) {
    final shown = min(onPage, all.length - start);
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..drawColor(const Color(0xFF777777), BlendMode.src);
    _label(canvas, title, Offset(gap, 4), const Color(0xFFFFFFFF), 12, widest: 1400);
    for (var i = 0; i < shown; i++) {
      final (:image, label: words, :isLoud) = all[start + i];
      final corner = Offset(
        gap + (i % perRow) * (width + gap),
        head + gap + (i ~/ perRow) * (height + label + gap),
      );
      _label(canvas, words, corner, Color(isLoud ? 0xFFFF2010 : 0xFFFFFFFF), 11, widest: width);
      canvas.drawImageRect(
        image,
        Offset.zero & Size(image.width.toDouble(), image.height.toDouble()),
        (corner + Offset(0, label)) & Size(width, height),
        Paint()..filterQuality = FilterQuality.medium,
      );
    }
    final across = min(perRow, all.length);
    await _write(
      '$name-$page',
      await recorder.endRecording().toImage(
        (gap + across * (width + gap)).round(),
        (head + gap + (shown / perRow).ceil() * (height + label + gap)).round(),
      ),
    );
  }
}

var _sheets = 0;

/// All states of one test, in their order.
Future<void> _sheet(WidgetTester tester, String look) async {
  _sheets += 1;
  final title = look.endsWith('-130')
      ? tester.testDescription.replaceFirst(RegExp(r'× 2(\.0)?'), '× $_larger')
      : tester.testDescription;
  await tester.runAsync(
    () => _pages(
      'sheet-$look-$_sheets',
      title,
      [for (final (:name, :image) in _states) (image: image, label: name, isLoud: false)],
      width: 250,
      perRow: 6,
      rows: 3,
    ),
  );
  for (final (name: _, :image) in _states) {
    image.dispose();
  }
  _states.clear();
}

// --- a film

/// A movement, one frame of 60 a second after the other: [does] starts it and may ask for frames of its own, like a
/// finger that moves. Then it goes on for [lasts], and until the app rests, for about a second more at most: a
/// waiting mark never does, and at the end of a spring something can jump to its place. Every run looks at each frame
/// for an exception. One that draws leaves the frames beside each other, `film-<name>-<page>.png`, or one in [every]
/// of a long movement. A movement that the server begins comes at a moment of its own: the film waits until it
/// [begins], six seconds at most, and keeps only what was seen just before.
Future<void> film(
  WidgetTester tester,
  String name,
  Future<void> Function(Future<void> Function() frame) does, {
  Duration lasts = const Duration(milliseconds: 700),
  int every = 1,
  bool Function()? begins,
}) async {
  final frames = <_Frame>[];
  final numbers = <String, List<String>>{};
  var count = 0;
  Future<void> frame() async {
    await tester.pump(const Duration(milliseconds: 16));
    expect(tester.takeException(), isNull, reason: '«$name», frame $count');
    if (drawing) _readNumbers(tester, numbers);
    if (++count % every == 0 && drawing) frames.add(await _Frame.of(tester));
  }

  Future<void> run() async {
    await does(frame);
    if (begins != null) {
      for (var i = 0; !begins(); i++) {
        expect(i, lessThan(375), reason: '«$name» does not begin');
        await frame();
        while (frames.length > 3) {
          frames.removeAt(0).image.dispose();
        }
      }
    }
    for (var i = 0; i < lasts.inMilliseconds ~/ 16; i++) {
      await frame();
    }
    final kept = frames.length;
    for (var i = 0; i < 60 && tester.binding.hasScheduledFrame; i++) {
      await frame();
    }
    // What never rests says nothing more in its last second.
    while (tester.binding.hasScheduledFrame && frames.length > kept) {
      frames.removeLast().image.dispose();
    }
    // The last frame is kept, whichever [every] it falls on.
    while (count % every != 0) {
      await frame();
    }
  }

  if (!drawing) return run();
  await _read(tester);
  await _shaded(tester, () async {
    _readNumbers(tester, numbers);
    frames.add(await _Frame.of(tester));
    await run();
  });
  final changed = numbers.values.where((each) => each.length > 1).map((each) => each.join(' → '));
  if (changed.isNotEmpty) {
    File('$_folder/numbers.txt').writeAsStringSync('«$name»: ${changed.join('; ')}\n', mode: FileMode.append);
  }
  await tester.runAsync(() => _strip(name, frames, every * 16));
  for (final each in frames) {
    each.image.dispose();
  }
}

final _digits = RegExp('[\\d.,:]*\\d');

/// The numbers on the screen by the words around them, each with what it was before. A number that falls and comes back
/// is hard to see among small frames.
void _readNumbers(WidgetTester tester, Map<String, List<String>> before) {
  final now = <String, Set<String>>{};
  for (final each in tester.widgetList<RichText>(find.byType(RichText))) {
    final text = each.text.toPlainText().replaceAll(RegExp('[\u2066-\u2069\u200e\u200f\ufffc]'), '').trim();
    final words = text.replaceAll(_digits, '#');
    if (!words.contains('#') || !RegExp('[\u0621-\u064a]').hasMatch(words)) continue;
    (now[words] ??= {}).add(text);
  }
  for (final MapEntry(key: words, value: texts) in now.entries) {
    // Several at once are a list, or the old and the new one passing each other.
    if (texts.length > 1) continue;
    final all = before[words] ??= [];
    if (all.lastOrNull != texts.single) all.add(texts.single);
  }
}

/// Brings [what] to the middle of its page, where a finger would bring it before the film begins.
Future<void> reveal(WidgetTester tester, Finder what) async {
  await Scrollable.ensureVisible(tester.element(what), alignment: .5);
  await tester.pump(const Duration(milliseconds: 100));
}

/// A finger on [what], for as long as one stays: long enough to see how the button answers.
Future<void> finger(WidgetTester tester, Future<void> Function() frame, Finder what) async {
  final touch = await tester.startGesture(tester.getCenter(what));
  for (var i = 0; i < 5; i++) {
    await frame();
  }
  await touch.up();
}

class _Frame {
  _Frame(this.image, this.points);

  static const width = 160.0;

  /// The screen now, small. The time that passes meanwhile is the computer's, not the movement's: a photo is read
  /// in it.
  static Future<_Frame> of(WidgetTester tester) async => (await tester.runAsync(() async {
    await Future<void>.delayed(const Duration(milliseconds: 2));
    final image = await _screen(tester, width / tester.view.physicalSize.width);
    final bytes = await image.toByteData();
    return _Frame(image, bytes!.buffer.asUint8List());
  }))!;

  final ui.Image image;
  final Uint8List points;

  /// The share of the points, one in three, that are not as in [other].
  double differs(_Frame other) {
    var (all, changed) = (0, 0);
    for (var at = 0; at < points.length; at += 12, all++) {
      if (_far(at, other)) changed++;
    }
    return changed / all;
  }

  bool _far(int at, _Frame other) {
    for (var c = 0; c < 3; c++) {
      if ((points[at + c] - other.points[at + c]).abs() > 24) return true;
    }
    return false;
  }

  /// The share of the points that are here for one frame alone: neither as [before] nor as [after], which are the
  /// same.
  double alone(_Frame before, _Frame after) {
    var (all, flashes) = (0, 0);
    for (var at = 0; at < points.length; at += 12, all++) {
      if (_far(at, before) && _far(at, after) && !before._far(at, after)) flashes++;
    }
    return flashes / all;
  }
}

/// The frames from the first change to the one that is as the last. Over each: when, and how much of it changed; in
/// red one that shows something else than the frames around it, which `flashes.txt` names too.
Future<void> _strip(String name, List<_Frame> frames, int apart) async {
  final change = [0.0, for (var i = 1; i < frames.length; i++) frames[i].differs(frames[i - 1])];
  final alone = [
    0.0,
    for (var i = 1; i < frames.length - 1; i++) frames[i].alone(frames[i - 1], frames[i + 1]),
    0.0,
  ];
  // Letters that pass over each other give up to 2.3 times the frames beside them, a part that is gone for one frame
  // 7 times (measured, 2026-12-29).
  bool flashes(int i) => alone[i] > 0 && alone[i] > 4 * max(0.002, max(alone[i - 1], alone[i + 1]));
  final from = max(0, change.indexWhere((share) => share > 0.005) - 1);
  // Against the end and not against the frame before: what comes to rest slowly changes little each time.
  final to = min(frames.length, frames.lastIndexWhere((each) => each.differs(frames.last) > 0.001) + 2);
  if (to <= from + 1) fail('nothing moves in «$name»');
  String when(int i) => '${(i - from) * apart} ms';
  for (var i = from; i < to; i++) {
    if (!flashes(i)) continue;
    File('$_folder/flashes.txt').writeAsStringSync(
      '«$name» at ${when(i)}: ${(alone[i] * 100).toStringAsFixed(1)}% of the screen is like that for one frame '
      'alone\n',
      mode: FileMode.append,
    );
  }
  await _pages(
    'film-$name',
    name,
    [
      for (var i = from; i < to; i++)
        (image: frames[i].image, label: '${when(i)}  ${(change[i] * 100).round()}%', isLoud: flashes(i)),
    ],
    width: _Frame.width,
    perRow: 9,
    rows: 4,
  );
}
