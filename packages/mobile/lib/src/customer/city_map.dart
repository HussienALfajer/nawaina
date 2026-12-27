import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import '../l10n/texts.dart';
import '../press_motion.dart';
import '../theme.dart';
import '../while_seen.dart';
import 'map_scene.dart';

/// A map with what stands still on it: the credit, the pin in its middle, the circles of a search.
class CityMap extends StatelessWidget {
  const CityMap(this.scene, {this.hasPin = false, this.hasPulse = false, this.creditAbove = 2, super.key});

  final MapScene scene;

  /// The map moves below it.
  final bool hasPin;

  /// A captain is looked for around the middle.
  final bool hasPulse;

  /// How much of the lower edge the page covers.
  final double creditAbove;

  @override
  Widget build(BuildContext context) => Semantics(
    // What it shows is said beside it. A finger that moves it has no other way, but the search does the same.
    label: hasPin ? Texts.of(context).mapWithPin : Texts.of(context).map,
    container: true,
    child: ExcludeSemantics(
      child: Stack(
        fit: StackFit.expand,
        children: [
          ColoredBox(color: coloursOf(context).mapGround, child: mapEngine(context, scene)),
          if (hasPulse)
            const IgnorePointer(
              child: Center(child: WhileSeen(child: _Pulse())),
            ),
          if (hasPin) const IgnorePointer(child: Center(child: _Pin())),
          Positioned(
            left: 6,
            bottom: creditAbove,
            child: MediaQuery.withNoTextScaling(
              // The name of a place may lie behind it.
              child: ColoredBox(
                color: coloursOf(context).mapGround.withValues(alpha: .8),
                child: Text(
                  '© OpenStreetMap',
                  textDirection: TextDirection.ltr,
                  style: LookType.small.copyWith(fontSize: 11, color: coloursOf(context).ink),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Its point stands on the middle of the map.
class _Pin extends StatelessWidget {
  const _Pin();

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: 0.0, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pops,
    curve: spring,
    builder: (context, up, pin) => Transform.translate(
      offset: Offset(0, -31 - 34 * (1 - up)),
      child: Transform.scale(scale: .2 + .8 * up, child: pin),
    ),
    child: Transform.rotate(
      angle: -0.7853981633974483,
      child: Container(
        width: 44,
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: LookColours.day.brand,
          border: Border.all(color: LookColours.day.onBrand, width: 4),
          borderRadius: const BorderRadius.only(
            topLeft: LookCorner.full,
            topRight: LookCorner.full,
            bottomRight: LookCorner.full,
          ),
        ),
        child: Container(
          width: 14,
          height: 14,
          decoration: BoxDecoration(shape: BoxShape.circle, color: LookColours.day.onBrand),
        ),
      ),
    ),
  );
}

class _Pulse extends StatefulWidget {
  const _Pulse();

  @override
  State<_Pulse> createState() => _PulseState();
}

class _PulseState extends State<_Pulse> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.pulse);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _time
        ..stop()
        ..value = .2;
    } else if (!_time.isAnimating) {
      _time.repeat();
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      CustomPaint(size: const Size.square(216), painter: _Circles(_time, coloursOf(context).brand));
}

class _Circles extends CustomPainter {
  _Circles(this.time, this.colour) : super(repaint: time);
  final Animation<double> time;
  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    for (var index = 0; index < 3; index++) {
      final part = (time.value + index / 3) % 1;
      canvas.drawCircle(
        size.center(Offset.zero),
        size.width / 2 * (.06 + .94 * part),
        Paint()..color = colour.withValues(alpha: .55 * (1 - part)),
      );
    }
  }

  @override
  bool shouldRepaint(_Circles old) => old.colour != colour;
}
