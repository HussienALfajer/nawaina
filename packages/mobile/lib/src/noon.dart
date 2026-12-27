import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'look_icon.dart';
import 'theme.dart';
import 'while_seen.dart';

/// Loading (D-023): the noon fills with yellow up to the head and empties again. Small it stands in a
/// dark circle, large it has an outline.
class FillingNoon extends StatelessWidget {
  const FillingNoon({super.key}) : isLarge = false, isOnBrand = false;
  const FillingNoon.large({this.isOnBrand = false, super.key}) : isLarge = true;

  final bool isLarge;

  /// On yellow it is black, because nobody would see yellow there.
  final bool isOnBrand;

  @override
  Widget build(BuildContext context) => WhileSeen(
    child: _Noon(isLarge: isLarge, isOnBrand: isOnBrand),
  );
}

class _Noon extends StatefulWidget {
  const _Noon({required this.isLarge, required this.isOnBrand});

  final bool isLarge;
  final bool isOnBrand;

  @override
  State<_Noon> createState() => _NoonState();
}

class _NoonState extends State<_Noon> with TickerProviderStateMixin {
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
    final colours = coloursOf(context);
    final width = widget.isLarge ? LookSize.noonLarge : LookSize.noonInCircle;
    return CustomPaint(
      size: Size(width, width * LookNoon.size.height / LookNoon.size.width),
      painter: _Filled(
        level: still ? const AlwaysStoppedAnimation(LookNoon.half) : _level,
        wave: still ? const AlwaysStoppedAnimation(0) : _wave,
        rest: widget.isLarge ? null : colours.noonRest,
        fill: widget.isOnBrand ? colours.onBrand : colours.brand,
        outline: !widget.isLarge ? null : (widget.isOnBrand ? colours.onBrand : colours.ink),
      ),
    );
  }
}

class _Filled extends CustomPainter {
  _Filled({
    required this.level,
    required this.wave,
    required this.rest,
    required this.fill,
    required this.outline,
  }) : super(repaint: Listenable.merge([level, wave]));

  final Animation<double> level;
  final Animation<double> wave;

  /// Its colour before it fills.
  final Color? rest;
  final Color fill;
  final Color? outline;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / LookNoon.size.width;
    canvas
      ..scale(scale)
      ..clipPath(LookNoon.symbol);
    if (rest case final colour?) canvas.drawRect(Offset.zero & LookNoon.size, Paint()..color = colour);
    canvas
      ..save()
      ..translate(wave.value * LookNoon.waveLength, level.value)
      ..drawPath(LookNoon.wave, Paint()..color = fill)
      ..restore();
    // Cut to the shape, so that the outline does not make it larger.
    if (outline case final colour?) {
      canvas.drawPath(
        LookNoon.symbol,
        Paint()
          ..color = colour
          ..style = PaintingStyle.stroke
          ..strokeWidth = LookSize.noonOutline / scale,
      );
    }
  }

  @override
  bool shouldRepaint(_Filled old) =>
      old.level != level ||
      old.wave != wave ||
      old.rest != rest ||
      old.fill != fill ||
      old.outline != outline;
}

/// The small noon that fills, in its dark circle: in a button, a field, or the pull.
class NoonInCircle extends StatelessWidget {
  const NoonInCircle({this.size = LookSize.circle, super.key});

  final double size;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: colours.disc,
        border: Border.all(color: colours.discEdge, width: 1.5, strokeAlign: BorderSide.strokeAlignOutside),
      ),
      child: const FillingNoon(),
    );
  }
}

/// The noon stands still and the road passes under it: a person has to act, not the app.
class OnTheRoad extends StatelessWidget {
  const OnTheRoad({super.key}) : _isLarge = false;
  const OnTheRoad.large({super.key}) : _isLarge = true;

  final bool _isLarge;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      PassengerMark(
        colour: coloursOf(context).ink,
        width: _isLarge ? LookSize.noonWaiting : LookSize.noonInCircle,
      ),
      SizedBox(height: _isLarge ? LookSpace.close : LookSpace.hair),
      WhileSeen(
        child: _Road(size: _isLarge ? const Size(3 * LookSize.circle, 5) : const Size(LookSize.circle, 3)),
      ),
    ],
  );
}

class _Road extends StatefulWidget {
  const _Road({required this.size});

  final Size size;

  @override
  State<_Road> createState() => _RoadState();
}

class _RoadState extends State<_Road> with SingleTickerProviderStateMixin {
  late final _passed = AnimationController(vsync: this, duration: LookMotion.road);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _passed.stop();
    } else if (!_passed.isAnimating) {
      _passed.repeat();
    }
  }

  @override
  void dispose() {
    _passed.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(
    key: const ValueKey('road'),
    size: widget.size,
    painter: _Dashes(_passed, coloursOf(context).ink),
  );
}

class _Dashes extends CustomPainter {
  _Dashes(this.passed, this.colour) : super(repaint: passed);

  final Animation<double> passed;
  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.clipRect(Offset.zero & size);
    // One dash more on the left, so that the road never ends while it moves to the right.
    for (var x = (passed.value - 1) * lookRoadStep; x < size.width; x += lookRoadStep) {
      canvas.drawRect(Rect.fromLTWH(x, 0, 0.6 * lookRoadStep, size.height), Paint()..color = colour);
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.colour != colour;
}

/// The app is working. The sentence says on what.
class Loading extends StatelessWidget {
  const Loading(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => _WithSentence(picture: const FillingNoon.large(), text: text);
}

/// A captain is looked for or is on the way.
class Waiting extends StatelessWidget {
  const Waiting(this.text, {this.more, super.key});

  final String text;

  /// How long it takes.
  final String? more;

  @override
  Widget build(BuildContext context) =>
      _WithSentence(picture: const OnTheRoad.large(), text: text, more: more);
}

class _WithSentence extends StatelessWidget {
  const _WithSentence({required this.picture, required this.text, this.more});

  final Widget picture;
  final String text;
  final String? more;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(
      // A short phone needs the room for what follows.
      vertical: MediaQuery.sizeOf(context).height <= 700 ? 0 : LookSpace.edge,
      horizontal: LookSpace.near,
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        picture,
        const SizedBox(height: LookSpace.near),
        Semantics(
          liveRegion: true,
          child: Text(
            text,
            textAlign: TextAlign.center,
            style: LookType.text.copyWith(color: coloursOf(context).ink),
          ),
        ),
        if (more case final more?)
          Text(
            more,
            textAlign: TextAlign.center,
            style: LookType.small.copyWith(color: coloursOf(context).soft),
          ),
      ],
    ),
  );
}
