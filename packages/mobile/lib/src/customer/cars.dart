import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import 'ride.dart';

const _package = 'nawaina_mobile';

/// A car from the side, and where its wheels are, as shares of its picture. The wheels lie over the picture as
/// round pieces of it, so that they turn.
const _sides = {
  CarType.taxi: (
    picture: 'cars/taxi.webp',
    high: .4725,
    wheels: [Offset(.193, .784), Offset(.805, .784)],
    radius: .066,
  ),
  CarType.private: (
    picture: 'cars/private.webp',
    high: .495,
    wheels: [Offset(.178, .798), Offset(.844, .798)],
    radius: .071,
  ),
};

/// Drives out to the left and comes in from the right when it is chosen.
class CarSide extends StatefulWidget {
  const CarSide(this.type, {required this.width, this.isChosen = false, this.isGrey = false, super.key});

  final CarType type;
  final double width;
  final bool isChosen;

  /// None was found.
  final bool isGrey;

  @override
  State<CarSide> createState() => _CarSideState();
}

class _CarSideState extends State<CarSide> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.carDrives, value: 1);
  static final _way = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: .0, end: .08).chain(CurveTween(curve: Curves.easeIn)), weight: 14),
    TweenSequenceItem(
      tween: Tween(begin: .08, end: -1.35).chain(CurveTween(curve: Curves.easeIn)),
      weight: 28,
    ),
    TweenSequenceItem(
      tween: Tween(begin: 1.35, end: -.03).chain(CurveTween(curve: const Cubic(.15, .8, .3, 1))),
      weight: 46,
    ),
    TweenSequenceItem(tween: Tween(begin: -.03, end: .0).chain(CurveTween(curve: Curves.easeIn)), weight: 12),
  ]);

  @override
  void didUpdateWidget(CarSide old) {
    super.didUpdateWidget(old);
    if (widget.isChosen && !old.isChosen && !MediaQuery.disableAnimationsOf(context)) {
      _time.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (:picture, :high, :wheels, :radius) = _sides[widget.type]!;
    final size = Size(widget.width, widget.width * high);
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    Widget car = Image.asset(
      picture,
      package: _package,
      width: size.width,
      height: size.height,
      fit: BoxFit.fill,
      // For cheap phones: as large as it is shown, not as it was drawn.
      cacheWidth: (size.width * MediaQuery.devicePixelRatioOf(context)).round(),
      excludeFromSemantics: true,
    );
    if (widget.isGrey) {
      car = ColorFiltered(
        colorFilter: const ColorFilter.matrix([
          ...[.45, .5, .05, 0, 20],
          ...[.15, .8, .05, 0, 20],
          ...[.15, .5, .35, 0, 20],
          ...[0, 0, 0, .8, 0],
        ]),
        child: car,
      );
    }
    return SizedBox.fromSize(
      size: size,
      child: ClipRect(
        child: AnimatedBuilder(
          animation: _time,
          builder: (context, car) => Transform.translate(
            offset: Offset(size.width * _way.evaluate(_time), 0),
            child: Stack(
              children: [
                // Its dark tyres would be lost on a dark card.
                if (isNight) Positioned.fill(child: Opacity(opacity: .35, child: _light(car!))),
                car!,
                if (_time.isAnimating)
                  for (final wheel in wheels)
                    Positioned.fill(
                      child: ClipOval(
                        clipper: _Wheel(wheel, radius),
                        child: Transform.rotate(
                          alignment: Alignment(wheel.dx * 2 - 1, wheel.dy * 2 - 1),
                          angle: -5 * pi * const Cubic(.3, .5, .2, 1).transform(_time.value),
                          child: car,
                        ),
                      ),
                    ),
              ],
            ),
          ),
          child: car,
        ),
      ),
    );
  }

  Widget _light(Widget car) => Transform.scale(
    scale: 1.02,
    child: ColorFiltered(colorFilter: ColorFilter.mode(LookColours.night.edge, BlendMode.srcIn), child: car),
  );
}

class _Wheel extends CustomClipper<Rect> {
  _Wheel(this.centre, this.radius);
  final Offset centre;
  final double radius;

  @override
  Rect getClip(Size size) => Rect.fromCircle(
    center: Offset(centre.dx * size.width, centre.dy * size.height),
    radius: radius * size.width,
  );

  @override
  bool shouldReclip(_Wheel old) => false;
}

/// From above, for the map. The night picture has the light of the lamps in front of the car, so its middle
/// is lower. `long` is how much longer that picture is than the car.
({String picture, double wide, double long, double middle}) carFromAbove(
  CarType type, {
  required bool isNight,
}) => switch ((type, isNight)) {
  (CarType.taxi, false) => (picture: 'taxi-top', wide: 161 / 320, long: 1, middle: .5),
  (CarType.taxi, true) => (picture: 'taxi-night', wide: 193 / 320, long: 1.47, middle: .66),
  (CarType.private, false) => (picture: 'private-top', wide: 173 / 320, long: 1, middle: .5),
  (CarType.private, true) => (picture: 'private-night', wide: 173 / 320, long: 1.36, middle: .63),
};
