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

void main() {
  setUpAll(showPhone);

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
