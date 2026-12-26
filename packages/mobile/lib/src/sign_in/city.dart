import 'dart:math';

import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';

import '../app.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../press_motion.dart';

/// How much room the city takes, and where the passenger sits in it.
class CityShape {
  const CityShape({
    required this.height,
    required this.road,
    required this.passenger,
    required this.place,
    required this.name,
    required this.top,
    required this.sun,
    required this.isOpen,
  });

  /// The first page, before anybody writes.
  static const large = CityShape(
    height: 300,
    road: 58,
    passenger: 150,
    place: .5,
    name: 104,
    top: 22,
    sun: 34,
    isOpen: 1,
  );

  /// While somebody writes a number.
  static const writing = CityShape(
    height: 170,
    road: 58,
    passenger: 78,
    place: .34,
    name: 104,
    top: 22,
    sun: 34,
    isOpen: 0,
  );

  /// Behind the other pages of a tall phone, beside the button that goes back.
  static const small = CityShape(
    height: 170,
    road: 58,
    passenger: 78,
    place: .34,
    name: 104,
    top: 22,
    sun: 84,
    isOpen: 0,
  );

  /// Behind the other pages of a short phone.
  static const low = CityShape(
    height: 112,
    road: 44,
    passenger: 56,
    place: .34,
    name: 78,
    top: 12,
    sun: 84,
    isOpen: 0,
  );

  /// The same, where the page below it leaves more room.
  static const lowWithSky = CityShape(
    height: 170,
    road: 44,
    passenger: 56,
    place: .34,
    name: 78,
    top: 12,
    sun: 84,
    isOpen: 0,
  );

  /// Over the whole screen, when somebody enters.
  static CityShape whole(CityShape from, double height) => CityShape(
    height: height,
    road: large.road,
    passenger: from.passenger,
    place: from.place,
    name: from.name,
    top: from.top,
    sun: from.sun,
    isOpen: from.isOpen,
  );

  final double height;
  final double road;
  final double passenger;

  /// The middle of the passenger, from the left: the seat faces left in every language.
  final double place;
  final double name;
  final double top;

  /// Where the sun stands, from the left.
  final double sun;

  /// Nothing covers the sky yet: the houses are clearer, and the captains see their moon.
  final double isOpen;

  static CityShape lerp(CityShape a, CityShape b, double t) {
    double of(double from, double to) => from + (to - from) * t;
    return CityShape(
      height: of(a.height, b.height),
      road: of(a.road, b.road),
      passenger: of(a.passenger, b.passenger),
      place: of(a.place, b.place),
      name: of(a.name, b.name),
      top: of(a.top, b.top),
      sun: of(a.sun, b.sun),
      isOpen: of(a.isOpen, b.isOpen),
    );
  }
}

class CityShapeTween extends Tween<CityShape> {
  CityShapeTween({super.end});
  @override
  CityShape lerp(double t) => CityShape.lerp(begin!, end!, t);
}

/// How far the world has passed. The passenger stays; the city and the road go by (docs/product/brand.md).
class PassingWorld extends ChangeNotifier {
  double far = 0;
  double near = 0;
  double road = 0;
  double _speed = 1;

  /// It stays this fast, as long as somebody enters.
  bool isEntering = false;

  /// A step with every digit, as if the number were the road.
  void hurry({required bool isComplete}) => _speed = isComplete ? 14 : 7;

  void pass(Duration time) {
    final ms = time.inMicroseconds / 1000 * (isEntering ? 9 : _speed);
    far = (far + ms / LookMotion.cityFar.inMilliseconds) % 1;
    near = (near + ms / LookMotion.cityNear.inMilliseconds) % 1;
    road = (road + ms / LookMotion.cityRoad.inMilliseconds) % 1;
    // A fifth slower every 60 ms.
    final slower = 1 - .2 * (time.inMicroseconds / 60000).clamp(0, 1);
    _speed = _speed * slower < 1 ? 1 : _speed * slower;
    notifyListeners();
  }
}

/// The city over the pages of the sign-in: a yellow day for customers, a night for captains, whatever the
/// phone is set to.
class City extends StatefulWidget {
  const City({
    required this.app,
    required this.shape,
    required this.world,
    this.inset = 0,
    this.ride = 0,
    super.key,
  });

  final MobileApp app;
  final CityShape shape;
  final PassingWorld world;

  /// What the clock of the phone covers above.
  final double inset;

  /// From 0 to 1 while somebody enters: the passenger is pushed into the seat, then sits larger.
  final double ride;

  @override
  State<City> createState() => _CityState();
}

class _CityState extends State<City> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker(_tick);
  Duration _last = Duration.zero;

  void _tick(Duration now) {
    final passed = now - _last;
    _last = now;
    // After a pause, such as behind another app, it goes on from where it was.
    if (passed > Duration.zero && passed < const Duration(milliseconds: 200)) widget.world.pass(passed);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final isStill = MediaQuery.disableAnimationsOf(context);
    if (isStill && _ticker.isActive) _ticker.stop();
    if (!isStill && !_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final City(:app, :shape, :world, :inset) = widget;
    final isCaptain = app == MobileApp.captain;
    const colours = LookColours.day;
    final ink = isCaptain ? colours.brand : colours.onBrand;
    return SizedBox(
      height: shape.height + inset,
      child: RepaintBoundary(
        child: ClipRect(
          child: Stack(
            fit: StackFit.expand,
            children: [
              CustomPaint(painter: _Painter(isCaptain, shape, world, inset)),
              Align(
                alignment: Alignment(shape.place * 2 - 1, 1),
                child: FractionalTranslation(
                  // `place` is the middle of the passenger, and not of the room around them.
                  translation: Offset(shape.place - .5, 0),
                  child: Padding(
                    padding: EdgeInsets.only(bottom: shape.road + (shape.road > 50 ? 4 : 0)),
                    child: _Riding(
                      widget.ride,
                      child: PassengerMark(colour: ink, width: shape.passenger),
                    ),
                  ),
                ),
              ),
              PositionedDirectional(
                top: shape.top + inset,
                start: 22,
                child: Row(
                  children: [
                    Semantics(
                      label: Texts.of(context).customer,
                      image: true,
                      child: CustomPaint(
                        size: Size(shape.name, shape.name * LookName.size.height / LookName.size.width),
                        painter: _Name(ink),
                      ),
                    ),
                    if (isCaptain) ...[const SizedBox(width: 10), const _CaptainMark()],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Riding extends StatelessWidget {
  const _Riding(this.passed, {required this.child});
  final double passed;
  final Widget child;

  /// Where the passenger is after a quarter, after a good half and at the end: aside, turned, larger.
  static const _steps = [
    (0.0, 0.0, 0.0, 1.0),
    (.25, 14.0, 6.0, 1.0),
    (.55, 0.0, -3.0, 1.3),
    (1.0, 0.0, 0.0, 1.3),
  ];

  @override
  Widget build(BuildContext context) {
    if (passed == 0) return child;
    var step = 1;
    while (step < _steps.length - 1 && passed > _steps[step].$1) {
      step++;
    }
    final (from, to) = (_steps[step - 1], _steps[step]);
    final part = comes.transform(((passed - from.$1) / (to.$1 - from.$1)).clamp(0, 1));
    double of(double a, double b) => a + (b - a) * part;
    return Transform.translate(
      offset: Offset(of(from.$2, to.$2), 0),
      child: Transform.rotate(
        angle: of(from.$3, to.$3) * pi / 180,
        child: Transform.scale(scale: of(from.$4, to.$4), child: child),
      ),
    );
  }
}

class _CaptainMark extends StatelessWidget {
  const _CaptainMark();

  @override
  Widget build(BuildContext context) => MediaQuery.withClampedTextScaling(
    // It belongs to the logo beside it.
    maxScaleFactor: 1.3,
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.close, vertical: 3),
      decoration: BoxDecoration(
        color: LookColours.day.brand,
        borderRadius: const BorderRadius.all(LookCorner.full),
      ),
      child: Text(
        Texts.of(context).captainMark,
        style: LookType.label.copyWith(
          color: LookColours.day.onBrand,
          fontWeight: LookType.strong.fontWeight,
        ),
      ),
    ),
  );
}

class _Name extends CustomPainter {
  _Name(this.colour);
  final Color colour;

  @override
  void paint(Canvas canvas, Size size) => canvas
    ..scale(size.width / LookName.size.width)
    ..drawPath(LookName.path, Paint()..color = colour);

  @override
  bool shouldRepaint(_Name old) => old.colour != colour;
}

class _Painter extends CustomPainter {
  _Painter(this.isCaptain, this.shape, this.world, this.inset) : super(repaint: world);

  final bool isCaptain;
  final CityShape shape;
  final PassingWorld world;
  final double inset;

  @override
  void paint(Canvas canvas, Size size) {
    const colours = LookColours.day;
    canvas.drawRect(Offset.zero & size, Paint()..color = isCaptain ? colours.onBrand : colours.brand);
    _light(canvas, colours);

    final road = size.height - shape.road;
    void row(Path houses, double passed, Color colour) {
      canvas.save();
      // They pass from left to right, and one more of each waits on the left.
      canvas.translate((passed - 1) * LookCity.size.width, road - LookCity.size.height);
      final paint = Paint()..color = colour.withValues(alpha: .8 + .2 * shape.isOpen.clamp(0, 1));
      for (var from = -LookCity.size.width * (1 - passed); from < size.width; from += LookCity.size.width) {
        canvas
          ..drawPath(houses, paint)
          ..translate(LookCity.size.width, 0);
      }
      canvas.restore();
    }

    row(LookCity.far, world.far, isCaptain ? colours.cityFarAtNight : colours.cityFar);
    row(LookCity.near, world.near, isCaptain ? colours.cityNearAtNight : colours.cityNear);

    canvas.drawRect(
      Rect.fromLTRB(0, road, size.width, size.height),
      Paint()..color = isCaptain ? colours.roadAtNight : colours.onBrand,
    );
    const dash = 32.0;
    const step = 60.0;
    final yellow = Paint()..color = colours.brand;
    for (var at = world.road * step - step; at < size.width; at += step) {
      canvas.drawRect(Rect.fromLTWH(at, road + 14, dash, 4), yellow);
    }
  }

  /// The sun of the customers, the moon of the captains.
  void _light(Canvas canvas, LookColours colours) {
    const size = 54.0;
    final place = Rect.fromLTWH(shape.sun, 34 + inset, size, size);
    if (!isCaptain) {
      canvas.drawOval(place, Paint()..color = colours.brandPale);
      return;
    }
    if (shape.isOpen == 0) return;
    final whole = Path()..addOval(place);
    final shadow = Path()..addOval(place.shift(const Offset(-13, 5)));
    canvas.drawPath(
      Path.combine(PathOperation.difference, whole, shadow),
      Paint()..color = colours.brand.withValues(alpha: shape.isOpen.clamp(0, 1)),
    );
  }

  @override
  bool shouldRepaint(_Painter old) =>
      old.shape != shape || old.isCaptain != isCaptain || old.inset != inset || old.world != world;
}
