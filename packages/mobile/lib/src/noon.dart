import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'theme.dart';

/// Loading (D-023): the noon fills with yellow up to the head and empties again. For a dark circle.
class FillingNoon extends StatefulWidget {
  const FillingNoon({super.key});

  @override
  State<FillingNoon> createState() => _FillingNoonState();
}

class _FillingNoonState extends State<FillingNoon> with TickerProviderStateMixin {
  late final _fill = AnimationController(vsync: this, duration: LookMotion.noonFill);
  late final _wave = AnimationController(vsync: this, duration: LookMotion.noonWave);
  late final _level = TweenSequence([
    TweenSequenceItem(
      tween: Tween(begin: LookNoon.empty, end: LookNoon.full).chain(CurveTween(curve: LookNoon.curve)),
      weight: LookNoon.arrives,
    ),
    TweenSequenceItem(tween: ConstantTween(LookNoon.full), weight: LookNoon.leaves - LookNoon.arrives),
    TweenSequenceItem(
      tween: Tween(begin: LookNoon.full, end: LookNoon.empty).chain(CurveTween(curve: LookNoon.curve)),
      weight: 1 - LookNoon.leaves,
    ),
  ]).animate(_fill);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final still = MediaQuery.disableAnimationsOf(context);
    for (final motion in [_fill, _wave]) {
      if (still) {
        motion.stop();
      } else if (!motion.isAnimating) {
        motion.repeat();
      }
    }
  }

  @override
  void dispose() {
    _fill.dispose();
    _wave.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return CustomPaint(
      size: Size(
        LookSize.noonInCircle,
        LookSize.noonInCircle * LookNoon.size.height / LookNoon.size.width,
      ),
      painter: _Filled(
        level: still ? const AlwaysStoppedAnimation(LookNoon.half) : _level,
        wave: still ? const AlwaysStoppedAnimation(0) : _wave,
        colours: coloursOf(context),
      ),
    );
  }
}

class _Filled extends CustomPainter {
  _Filled({required this.level, required this.wave, required this.colours})
    : super(repaint: Listenable.merge([level, wave]));

  final Animation<double> level;
  final Animation<double> wave;
  final LookColours colours;

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..scale(size.width / LookNoon.size.width)
      ..clipPath(LookNoon.symbol)
      ..drawRect(Offset.zero & LookNoon.size, Paint()..color = colours.noonRest)
      ..translate(wave.value * LookNoon.waveLength, level.value)
      ..drawPath(LookNoon.wave, Paint()..color = colours.brand);
  }

  @override
  bool shouldRepaint(_Filled old) => old.level != level || old.wave != wave || old.colours != colours;
}
