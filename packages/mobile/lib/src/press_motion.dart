import 'package:flutter/widgets.dart';

import 'generated/look.dart';

/// The small spring with which something returns or lands (the `motion` skill).
const spring = Cubic(.2, 1.35, .4, 1);

/// How something comes in, and how it leaves.
const comes = Cubic(.2, .8, .2, 1);
const leaves = Cubic(.55, 0, .35, 1);

/// Whatever is pressed gives way under the finger, and a circle spreads from there.
class PressMotion extends StatefulWidget {
  const PressMotion({
    required this.child,
    required this.colour,
    this.corners = BorderRadius.zero,
    this.isWide = false,
    this.moves = true,
    super.key,
  });

  final Widget child;

  /// Of the circle: the one of the words on it.
  final Color colour;
  final BorderRadius corners;

  /// A row over the whole screen gives way less.
  final bool isWide;

  /// False while it cannot be pressed.
  final bool moves;

  @override
  State<PressMotion> createState() => _PressMotionState();
}

class _PressMotionState extends State<PressMotion> with SingleTickerProviderStateMixin {
  late final _circle = AnimationController(vsync: this, duration: LookMotion.pressSpreads);
  Offset _finger = Offset.zero;
  bool _isDown = false;

  @override
  void dispose() {
    _circle.dispose();
    super.dispose();
  }

  void _press(PointerDownEvent event) {
    if (!widget.moves || MediaQuery.disableAnimationsOf(context)) return;
    _finger = event.localPosition;
    _circle.forward(from: 0);
    setState(() => _isDown = true);
  }

  void _release(PointerEvent _) {
    if (_isDown) setState(() => _isDown = false);
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: _press,
    onPointerUp: _release,
    onPointerCancel: _release,
    child: AnimatedScale(
      scale: _isDown ? (widget.isWide ? .98 : .95) : 1,
      duration: _isDown ? LookMotion.press : LookMotion.pressEnds,
      curve: _isDown ? Curves.easeOut : spring,
      child: CustomPaint(
        foregroundPainter: _Circle(_circle, () => _finger, widget.colour, widget.corners),
        child: widget.child,
      ),
    ),
  );
}

class _Circle extends CustomPainter {
  _Circle(this.passed, this.finger, this.colour, this.corners) : super(repaint: passed);

  final Animation<double> passed;
  final Offset Function() finger;
  final Color colour;
  final BorderRadius corners;

  @override
  void paint(Canvas canvas, Size size) {
    if (!passed.isAnimating) return;
    final grown = comes.transform(passed.value);
    canvas
      ..clipRRect(corners.toRRect(Offset.zero & size))
      ..drawCircle(
        finger(),
        size.longestSide * grown,
        Paint()..color = colour.withValues(alpha: .28 * (1 - grown)),
      );
  }

  @override
  bool shouldRepaint(_Circle old) => old.colour != colour || old.corners != corners;
}
