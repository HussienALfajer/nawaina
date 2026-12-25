import 'package:flutter/widgets.dart';

import 'generated/look.dart';

/// An icon of [LookIcons]. It never stands without its word, so a screen reader leaves it out.
class LookIcon extends StatelessWidget {
  const LookIcon(this.shape, {required this.colour, super.key});

  final Path shape;
  final Color colour;

  @override
  Widget build(BuildContext context) =>
      CustomPaint(size: const Size.square(LookSize.icon), painter: _Lines(shape, colour));
}

class _Lines extends CustomPainter {
  _Lines(this.shape, this.colour);

  final Path shape;
  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..scale(size.width / 24)
      ..drawPath(
        shape,
        Paint()
          ..color = colour
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      );
  }

  @override
  bool shouldRepaint(_Lines old) => old.shape != shape || old.colour != colour;
}
