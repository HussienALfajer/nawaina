// The tool behind `pnpm pictures`. scripts/mobile-pictures.test.mjs runs these with a folder to draw in, and looks at
// what lies there: a picture, a film, and the name of the movement with a flash.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../acceptance/pictures.dart';

/// Moves from one side to the other, and for one frame it is somewhere else.
class _Box extends StatefulWidget {
  const _Box({required this.flashes});
  final bool flashes;

  @override
  State<_Box> createState() => _BoxState();
}

class _BoxState extends State<_Box> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: const Duration(milliseconds: 400));
  int _frame = 0;

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
    onTap: _time.forward,
    child: ColoredBox(
      color: const Color(0xFFFFFFFF),
      child: AnimatedBuilder(
        animation: _time,
        builder: (context, child) {
          if (_time.isAnimating) _frame += 1;
          final isGone = widget.flashes && _frame == 12;
          return Align(alignment: Alignment(_time.value * 2 - 1, isGone ? 1 : -1), child: child);
        },
        child: const ColoredBox(color: Color(0xFF1A1920), child: SizedBox.square(dimension: 120)),
      ),
    ),
  );
}

/// A page of two screens, with a field at the lower edge of the first and a number that falls back when it is pressed.
class _Page extends StatefulWidget {
  const _Page();

  @override
  State<_Page> createState() => _PageState();
}

class _PageState extends State<_Page> {
  final _words = TextEditingController();
  final _node = FocusNode();
  int _waited = 74;

  @override
  void dispose() {
    _words.dispose();
    _node.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MediaQuery.fromView(
    view: View.of(context),
    child: Builder(
      builder: (context) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: SingleChildScrollView(
          child: Column(
            children: [
              const ColoredBox(color: Color(0xFFFFD21A), child: SizedBox(width: 360, height: 500)),
              EditableText(
                controller: _words,
                focusNode: _node,
                style: const TextStyle(fontSize: 20, color: Color(0xFFFFFFFF)),
                cursorColor: const Color(0xFFFFFFFF),
                backgroundCursorColor: const Color(0xFFFFFFFF),
              ),
              GestureDetector(
                onTap: () => setState(() => _waited = 0),
                child: Text('تنتظره منذ $_waited ثانية', style: const TextStyle(fontSize: 14)),
              ),
              const ColoredBox(color: Color(0xFF1A1920), child: SizedBox(width: 360, height: 700)),
            ],
          ),
        ),
      ),
    ),
  );
}

Future<void> _open(WidgetTester tester) async {
  tester.view
    ..physicalSize = const Size(360, 640)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(const Directionality(textDirection: TextDirection.rtl, child: _Page()));
}

/// Asked for anew each time: a picture gives the page another one.
ScrollPosition _position(WidgetTester tester) =>
    tester.state<ScrollableState>(find.byType(Scrollable).first).position;

void main() {
  setUpAll(showPhone);

  testWidgets('a page that the test scrolled is drawn as somebody finds it', (tester) async {
    await _open(tester);
    await picture(tester, 'found');
    _position(tester).jumpTo(400);
    await tester.pump();
    await picture(tester, 'scrolled');
    expect(_position(tester).pixels, 400, reason: 'the test goes on where it was');
  });

  testWidgets('with the keyboard open only the field is brought into sight', (tester) async {
    await _open(tester);
    await tester.showKeyboard(find.byType(EditableText));
    for (var i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 20));
    }
    await picture(tester, 'typing');
    await Scrollable.ensureVisible(tester.element(find.byType(EditableText)));
    await tester.pump();
    final left = _position(tester).pixels;
    await picture(tester, 'typing-scrolled');
    expect(left, isPositive);
    // The field itself keeps 20 points of room around it when the phone changes.
    expect(_position(tester).pixels, closeTo(left, 20));
  });

  testWidgets('a number that falls back is named', (tester) async {
    await _open(tester);
    await film(tester, 'it falls', (frame) => finger(tester, frame, find.textContaining('تنتظره')));
    expect(find.text('تنتظره منذ 0 ثانية'), findsOneWidget);
  });

  for (final flashes in [false, true]) {
    testWidgets('a movement ${flashes ? 'with' : 'without'} a flash', (tester) async {
      tester.view
        ..physicalSize = const Size(360, 640)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.rtl,
          child: _Box(flashes: flashes),
        ),
      );
      await picture(tester, 'before');
      await film(
        tester,
        flashes ? 'it flashes' : 'it glides',
        (frame) => finger(tester, frame, find.byType(_Box)),
        lasts: const Duration(milliseconds: 600),
        every: 1,
      );
      expect(tester.getTopRight(find.byType(SizedBox).last).dx, 360);
    });
  }
}
