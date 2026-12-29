import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../customer/pieces.dart' show farText, isLowScreen, placeText;
import '../customer/ride.dart' show RideStage;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../press_motion.dart';
import '../while_seen.dart';
import 'leading.dart';
import 'way.dart';
import 'work.dart';

LookShape _signOf(TurnKind kind) => switch (kind) {
  TurnKind.right => LookIcons.turnRight,
  TurnKind.left => LookIcons.turnLeft,
  TurnKind.slightRight => LookIcons.turnSlightRight,
  TurnKind.slightLeft => LookIcons.turnSlightLeft,
  TurnKind.forkRight => LookIcons.forkRight,
  TurnKind.forkLeft => LookIcons.forkLeft,
  TurnKind.uTurn => LookIcons.turnAround,
  TurnKind.roundabout => LookIcons.roundabout,
};

String _wordsOf(Texts texts, WayTurn turn) => switch (turn.kind) {
  TurnKind.right => texts.turnRight,
  TurnKind.left => texts.turnLeft,
  TurnKind.slightRight => texts.turnSlightRight,
  TurnKind.slightLeft => texts.turnSlightLeft,
  TurnKind.forkRight => texts.forkRight,
  TurnKind.forkLeft => texts.forkLeft,
  TurnKind.uTurn => texts.uTurn,
  TurnKind.roundabout => turn.exit == null ? texts.roundabout : texts.roundaboutExit('${turn.exit}'),
};

/// The lines of a sign, on the square of 24.
const _line = 3.25;

/// A place this many metres beside the street is no longer in front of the car.
const _besideFrom = 20.0;

/// The next turn, over the map: its sign, how far it is, what to do, and what follows at once. Everything in it changes
/// at once (AC-6 of S-015): a number that rolls is not read in a glance.
class TurnBar extends StatelessWidget {
  const TurnBar({required this.told, required this.ride, super.key});

  final Told told;
  final CaptainRide ride;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = LookColours.day;
    final isLow = isLowScreen(context);
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    final end = ride.stage == RideStage.accepted
        ? (ride.from.name == null ? ride.name : texts.personAt(ride.name, placeText(texts, ride.from)))
        : placeText(texts, ride.to);
    final told = this.told;
    final (sign, large, small) = switch (told) {
      NewWay(:final isThere) => (
        LookIcons.newWay,
        texts.newWay,
        isThere ? texts.newWayFromHere : texts.newWayLookedFor,
      ),
      WeakPlace() => (LookIcons.straightOn, texts.keepGoing, texts.weakPlace),
      WrongWay() => (LookIcons.turnAround, texts.uTurn, texts.backToSavedWay),
      BackToWay(:final metres) => (LookIcons.straightOn, farText(texts, metres), texts.backToSavedWay),
      NextTurn(:final turn, :final metres, :final landmark) => (
        _signOf(turn.kind),
        metres < nowMetres ? texts.turnNow : farText(texts, metres),
        landmark == null ? _wordsOf(texts, turn) : texts.turnNear(_wordsOf(texts, turn), landmark),
      ),
      ToTheEnd(:final metres, :final beside) => (
        LookIcons.straightOn,
        metres >= nowMetres
            ? farText(texts, metres)
            : beside.abs() < _besideFrom
            ? texts.inFrontOfYou
            : beside > 0
            ? texts.onYourRight
            : texts.onYourLeft,
        end,
      ),
      AlongTheLine(:final metres) => (LookIcons.straightOn, farText(texts, metres), texts.followTheLine),
    };
    final isNow = switch (told) {
      NextTurn(:final metres) || ToTheEnd(:final metres) => metres < nowMetres,
      _ => false,
    };
    final ground = isNow ? colours.brand : colours.onBrand;
    final ink = isNow ? colours.onBrand : colours.onDark;
    final mark = isNow ? colours.onBrand : colours.brand;
    final (below, belowSign) = switch (told) {
      // A turn that follows at once counts for more than where the way comes from.
      NextTurn(:final next?) => (texts.thenTurn(_wordsOf(texts, next)), _signOf(next.kind)),
      NextTurn(isNew: true) => (texts.newWay, LookIcons.newWay),
      _ => (null, null),
    };
    // Which turn it is, and not how far: the sign springs up with a new one only.
    final which = switch (told) {
      NextTurn(:final turn) => 'turn ${turn.at}',
      _ => '${told.runtimeType}',
    };
    final size = isLow ? 46.0 : 62.0;
    Widget signed = told is NextTurn
        ? _TurnSign(told.turn, colour: mark, size: size)
        : LookIcon(sign, colour: mark, size: size, line: _line);
    if (told case BackToWay(:final turned)) {
      signed = Transform.rotate(angle: turned * pi / 180, child: signed);
    }
    if (told case ToTheEnd(:final beside) when isNow && beside.abs() >= _besideFrom) {
      signed = Transform.rotate(angle: beside.sign * pi / 2, child: signed);
    }
    if (told is NewWay) signed = _Spins(child: signed);
    return MediaQuery.withClampedTextScaling(
      // Its letters are as large as they have to be at arm's length. Much larger ones would hide the street.
      maxScaleFactor: 1.35,
      child: Semantics(
        key: const ValueKey('next-turn'),
        container: true,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: const BorderRadius.all(LookCorner.turn),
            // By night the map is as dark as the bar.
            border: isNight ? Border.all(color: LookColours.night.edge) : null,
            boxShadow: [
              BoxShadow(
                color: colours.onBrand.withValues(alpha: .27),
                blurRadius: 18,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: const BorderRadius.all(LookCorner.turn),
            child: ColoredBox(
              color: ground,
              child: MergeSemantics(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ConstrainedBox(
                      constraints: BoxConstraints(minHeight: isLow ? 70 : 88),
                      child: Padding(
                        padding: isLow
                            ? const EdgeInsets.symmetric(vertical: 7, horizontal: LookSpace.close)
                            : const EdgeInsets.symmetric(vertical: 10, horizontal: 14),
                        child: Row(
                          spacing: isLow ? 10 : 14,
                          children: [
                            ExcludeSemantics(
                              child: _Springs(key: ValueKey(which), child: signed),
                            ),
                            Expanded(
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    large,
                                    style: (isLow ? LookType.turnMetresLow : LookType.turnMetres).copyWith(
                                      color: ink,
                                    ),
                                  ),
                                  Text(
                                    small,
                                    style: (isLow ? LookType.turnWordsLow : LookType.turnWords).copyWith(
                                      color: ink,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (below != null)
                      ColoredBox(
                        color: isNow ? colours.onBrand : colours.turnAfter,
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(18, 5, 18, 7),
                          child: Row(
                            spacing: LookSpace.tight,
                            children: [
                              Flexible(
                                child: Text(
                                  below,
                                  style: LookType.turnWordsLow.copyWith(color: colours.onDark),
                                ),
                              ),
                              ExcludeSemantics(
                                child: LookIcon(belowSign!, colour: colours.brand, size: 26, line: _line),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The sign of a turn. At a roundabout the arrow leaves it where the car does: one that always points to the right
/// would send a captain who takes the third exit the wrong way.
class _TurnSign extends StatelessWidget {
  const _TurnSign(this.turn, {required this.colour, required this.size});
  final WayTurn turn;
  final Color colour;
  final double size;

  @override
  Widget build(BuildContext context) => switch (turn.leaves) {
    final leaves? when turn.kind == TurnKind.roundabout => CustomPaint(
      size: Size.square(size),
      painter: _Roundabout(leaves, colour),
    ),
    _ => LookIcon(_signOf(turn.kind), colour: colour, size: size, line: _line),
  };
}

class _Roundabout extends CustomPainter {
  const _Roundabout(this.leaves, this.colour);
  final double leaves;
  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    const middle = Offset(12, 11.5);
    const around = 4.2;
    final ring = Rect.fromCircle(center: middle, radius: around);
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = _line * .85
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    // From below against the hand of a clock, as one drives in Syria, until the exit. Never quite back to the start.
    final turned = ((180 - leaves) % 360).clamp(35.0, 325.0);
    canvas
      ..drawOval(ring, pen..color = colour.withValues(alpha: .35))
      ..drawArc(ring, pi / 2, -turned * pi / 180, false, pen..color = colour)
      ..drawLine(middle + const Offset(0, around), const Offset(12, 22), pen)
      ..translate(middle.dx, middle.dy)
      ..rotate((180 - turned) * pi / 180)
      ..drawPath(
        Path()
          ..moveTo(0, -around)
          ..lineTo(0, -9.8)
          ..moveTo(-3.1, -7)
          ..lineTo(0, -10.1)
          ..lineTo(3.1, -7),
        pen,
      );
  }

  @override
  bool shouldRepaint(_Roundabout old) => old.leaves != leaves || old.colour != colour;
}

class _Springs extends StatelessWidget {
  const _Springs({required this.child, super.key});
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: .7, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.turnComes,
    curve: spring,
    builder: (context, size, child) => Transform.scale(scale: size, child: child),
    child: child,
  );
}

/// The arrow of a new way turns while it is looked for.
class _Spins extends StatefulWidget {
  const _Spins({required this.child});
  final Widget child;

  @override
  State<_Spins> createState() => _SpinsState();
}

class _SpinsState extends State<_Spins> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.spins);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _time.stop();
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
  Widget build(BuildContext context) => WhileSeen(
    child: RotationTransition(turns: _time, child: widget.child),
  );
}
