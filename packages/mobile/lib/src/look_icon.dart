import 'package:flutter/widgets.dart';

import 'generated/look.dart';

/// An icon of [LookIcons]. It never stands without its word, so a screen reader leaves it out.
class LookIcon extends StatelessWidget {
  const LookIcon(this.shape, {required this.colour, this.size = LookSize.icon, this.line = 1.5, super.key});

  final LookShape shape;
  final Color colour;
  final double size;

  /// How wide its lines are, on the square of 24.
  final double line;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size.square(size),
    painter: _Drawing(shape, colour, line: line),
  );
}

/// An icon of which one is chosen: its yellow layer rises from below when [isChosen] turns true.
class ChosenIcon extends StatelessWidget {
  const ChosenIcon(
    this.shape, {
    required this.isChosen,
    required this.colours,
    this.size = LookSize.iconInTab,
    super.key,
  });

  final LookShape shape;
  final bool isChosen;
  final LookColours colours;
  final double size;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(end: isChosen ? 1.0 : 0.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.iconFill,
    curve: Curves.ease,
    builder: (context, risen, _) => CustomPaint(
      size: Size.square(size),
      painter: _Drawing(shape, colours.ink, risen: risen, yellow: colours.brand, onYellow: colours.onBrand),
    ),
  );
}

class _Drawing extends CustomPainter {
  _Drawing(this.shape, this.colour, {this.line = 1.5, this.risen = 0, this.yellow, this.onYellow});

  final LookShape shape;
  final Color colour;
  final double line;

  /// How much of the yellow layer is there, from 0 to 1.
  final double risen;
  final Color? yellow;
  final Color? onYellow;

  Paint _lines(Color colour) => Paint()
    ..color = colour
    ..style = PaintingStyle.stroke
    ..strokeWidth = line
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    final area = shape.chosen;
    final hasYellow = area != null && risen > 0 && yellow != null;
    final below = Rect.fromLTRB(0, 24 * (1 - risen), 24, 24);
    if (hasYellow) {
      canvas
        ..save()
        ..clipRect(below)
        ..drawPath(area, Paint()..color = yellow!)
        ..restore();
    }
    if (shape.line case final lines?) canvas.drawPath(lines, _lines(colour));
    if (shape.solid case final solid?) canvas.drawPath(solid, Paint()..color = colour);
    // At night the lines are white, which nobody sees on yellow. There they are black.
    if (hasYellow && shape.line != null) {
      canvas
        ..clipRect(below)
        ..clipPath(area)
        ..drawPath(shape.line!, _lines(onYellow!));
    }
  }

  @override
  bool shouldRepaint(_Drawing old) =>
      old.shape != shape || old.colour != colour || old.risen != risen || old.line != line;
}

/// The noon, which stands for the passenger.
class PassengerMark extends StatelessWidget {
  const PassengerMark({required this.colour, required this.width, super.key});

  final Color colour;
  final double width;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size(width, width * LookNoon.size.height / LookNoon.size.width),
    painter: _Mark(colour),
  );
}

class _Mark extends CustomPainter {
  _Mark(this.colour);

  final Color colour;

  @override
  void paint(Canvas canvas, Size size) => canvas
    ..scale(size.width / LookNoon.size.width)
    ..drawPath(LookNoon.symbol, Paint()..color = colour);

  @override
  bool shouldRepaint(_Mark old) => old.colour != colour;
}

/// A dashed frame inside its box: something that cannot be chosen, or that is not there.
class DashedFrame extends CustomPainter {
  DashedFrame({required this.colour, required this.corners, required this.width});

  final Color colour;
  final BorderRadius corners;
  final double width;

  @override
  void paint(Canvas canvas, Size size) {
    final frame = Path()..addRRect(corners.toRRect(Offset.zero & size).deflate(width / 2));
    final paint = Paint()
      ..color = colour
      ..style = PaintingStyle.stroke
      ..strokeWidth = width;
    for (final part in frame.computeMetrics()) {
      for (var at = 0.0; at < part.length; at += 4 * width) {
        canvas.drawPath(part.extractPath(at, at + 2.5 * width), paint);
      }
    }
  }

  @override
  bool shouldRepaint(DashedFrame old) => old.colour != colour;
}
