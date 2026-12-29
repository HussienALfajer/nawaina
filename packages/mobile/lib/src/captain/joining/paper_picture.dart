import 'package:flutter/widgets.dart';

import '../../generated/look.dart';
import '../../theme.dart';
import 'papers.dart';

/// A small drawing of a paper that was photographed. Never the photograph: what lies on this phone may be seen by
/// whoever looks over a shoulder.
class PaperPicture extends StatelessWidget {
  const PaperPicture(this.shape, {super.key});
  final PaperShape shape;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: 44,
      height: 34,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: LookColours.day.paper,
        border: Border.all(color: coloursOf(context).line),
        borderRadius: const BorderRadius.all(LookCorner.seatBack),
      ),
      child: CustomPaint(size: const Size(36, 22.5), painter: _Drawn(shape)),
    ),
  );
}

class _Drawn extends CustomPainter {
  _Drawn(this.shape);
  final PaperShape shape;

  static final _paths = {for (final shape in PaperShape.values) shape: _path(shape)};

  /// In a box of 160 × 100, as in the drawing.
  static Path _path(PaperShape shape) {
    final path = Path();
    void circle(double x, double y, double radius) =>
        path.addOval(Rect.fromCircle(center: Offset(x, y), radius: radius));
    void line(double x, double y, double long) => path
      ..moveTo(x, y)
      ..relativeLineTo(long, 0);
    void box(double x, double y, double width, double height, double corner) =>
        path.addRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, width, height), Radius.circular(corner)));
    switch (shape) {
      case PaperShape.face:
        circle(80, 42, 19);
        path
          ..moveTo(42, 98)
          ..relativeCubicTo(3, -27, 73, -27, 76, 0);
      case PaperShape.card:
        box(10, 10, 140, 80, 9);
        circle(44, 40, 11);
        path
          ..moveTo(26, 74)
          ..relativeCubicTo(2, -17, 34, -17, 36, 0);
        line(78, 32, 58);
        line(78, 46, 44);
        line(78, 60, 54);
      case PaperShape.paper:
        box(44, 4, 72, 92, 5);
        line(56, 20, 48);
        line(56, 34, 48);
        line(56, 46, 38);
        line(56, 58, 48);
        line(56, 70, 28);
        circle(98, 80, 8);
      case PaperShape.car:
        path.addPolygon(const [
          ...[Offset(30, 78), Offset(130, 78), Offset(130, 52), Offset(117, 46), Offset(109, 24)],
          ...[Offset(51, 24), Offset(43, 46), Offset(30, 52)],
        ], true);
        box(36, 78, 15, 9, 0);
        box(109, 78, 15, 9, 0);
        line(54, 46, 52);
        box(60, 60, 40, 11, 3);
    }
    return path;
  }

  @override
  void paint(Canvas canvas, Size size) => canvas
    ..scale(size.width / 160)
    ..drawPath(
      _paths[shape]!,
      Paint()
        ..color = LookColours.day.onBrandSoft
        ..style = PaintingStyle.stroke
        ..strokeWidth = 5
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );

  @override
  bool shouldRepaint(_Drawn old) => old.shape != shape;
}
