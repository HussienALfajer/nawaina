// The map for whoever looks at the apps without a phone: in pictures, in films and in the window. Neither a test
// nor Windows has graphics for the real one. The streets here are invented. What the app puts on them, where it
// stands, and what of it is seen above the page are not.
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_mobile/src/customer/cars.dart';
import 'package:nawaina_mobile/src/customer/map_scene.dart';
import 'package:nawaina_mobile/src/customer/ride.dart';
import 'package:nawaina_mobile/src/generated/look.dart';
import 'package:nawaina_mobile/src/theme.dart';

/// In metres east and south of the middle of Azaz.
Offset _metres(Spot spot) => Offset((spot.longitude - 37.0447) * 89380, (36.5862 - spot.latitude) * 110970);
Spot _spot(Offset metres) => (longitude: 37.0447 + metres.dx / 89380, latitude: 36.5862 - metres.dy / 110970);

/// Where the map looks: this place of the city stands on this place of the screen.
class _Camera {
  const _Camera(this.place, this.at, this.metresPerPoint, this.heading);
  final Offset place;
  final Offset at;
  final double metresPerPoint;
  final double heading;

  static double _turn(double from, double to, double part) => from + ((to - from + 540) % 360 - 180) * part;

  static _Camera between(_Camera one, _Camera other, double part) => _Camera(
    Offset.lerp(one.place, other.place, part)!,
    Offset.lerp(one.at, other.at, part)!,
    // Like a camera that rises: evenly for the eye.
    one.metresPerPoint * pow(other.metresPerPoint / one.metresPerPoint, part),
    _turn(one.heading, other.heading, part),
  );

  Offset onScreen(Offset metres) {
    final (way, turn) = ((metres - place) / metresPerPoint, -heading * pi / 180);
    return at + Offset(way.dx * cos(turn) - way.dy * sin(turn), way.dx * sin(turn) + way.dy * cos(turn));
  }

  @override
  bool operator ==(Object other) =>
      other is _Camera &&
      other.place == place &&
      other.at == at &&
      other.metresPerPoint == metresPerPoint &&
      other.heading == heading;
  @override
  int get hashCode => Object.hash(place, at, metresPerPoint, heading);
}

class _CameraTween extends Tween<_Camera> {
  _CameraTween({super.end});

  @override
  _Camera lerp(double t) => _Camera.between(begin!, end!, t);
}

class DrawnMap extends StatefulWidget {
  const DrawnMap(this.scene, {super.key});
  final MapScene scene;

  @override
  State<DrawnMap> createState() => _DrawnMapState();
}

class _DrawnMapState extends State<DrawnMap> with SingleTickerProviderStateMixin {
  late final _draws = AnimationController(vsync: this, duration: LookMotion.routeDraws);

  /// Where a finger left it.
  _Camera? _byHand;
  _Camera? _now;

  bool get _isStill => MediaQuery.disableAnimationsOf(context);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_draws.value == 0) _drawRoute();
  }

  @override
  void didUpdateWidget(DrawnMap old) {
    super.didUpdateWidget(old);
    if (old.scene.route.length != widget.scene.route.length) _drawRoute();
    if (!listEquals(old.scene.view, widget.scene.view)) _byHand = null;
  }

  void _drawRoute() {
    if (widget.scene.drawsRoute && !_isStill) {
      _draws.forward(from: 0);
    } else {
      _draws.value = 1;
    }
  }

  @override
  void dispose() {
    _draws.dispose();
    super.dispose();
  }

  _Camera _cameraFor(Size size) {
    final scene = widget.scene;
    if (scene.street case final street?) {
      // The car stands where it stands on the real one.
      final at = Offset(size.width / 2, size.height * .76);
      return _Camera(_metres(street.next), at, street.metresWide / size.width, street.heading);
    }
    final seen = [for (final spot in scene.view) _metres(spot)];
    if (seen.isEmpty) return _now ?? _Camera(Offset.zero, size.center(Offset.zero), 1.2, 0);
    final box = seen.skip(1).fold(seen.first & Size.zero, (box, one) => box.expandToInclude(one & Size.zero));
    final free = scene.room.deflateRect(Offset.zero & size);
    // As on the real one: west is up.
    if (scene.liesDown(wide: box.width, high: box.height, room: free.size)) {
      final along = max(box.height / max(40, free.width), box.width / max(40, free.height));
      return _Camera(box.center, free.center, max(1.2, along), 270);
    }
    final across = max(box.width / max(40, free.width), box.height / max(40, free.height));
    return _Camera(box.center, free.center, max(1.2, across), 0);
  }

  void _drag(DragUpdateDetails drag) => setState(() {
    final now = _now!;
    _byHand = _Camera(now.place - drag.delta * now.metresPerPoint, now.at, now.metresPerPoint, now.heading);
  });

  void _rests(Size size) {
    final now = _byHand;
    if (now == null) return;
    widget.scene.onMoved!(_spot(now.place + (size.center(Offset.zero) - now.at) * now.metresPerPoint));
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, space) {
      final scene = widget.scene;
      final size = space.biggest;
      final moves = scene.onMoved != null;
      final isAtOnce = _isStill || _byHand != null;
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        onPanUpdate: moves ? _drag : null,
        onPanEnd: moves ? (_) => _rests(size) : null,
        child: TweenAnimationBuilder(
          tween: _CameraTween(end: _byHand ?? _cameraFor(size)),
          duration: isAtOnce
              ? Duration.zero
              : scene.street == null
              ? LookMotion.glide
              : LookMotion.street,
          curve: scene.street == null ? Curves.easeOutCubic : Curves.linear,
          builder: (context, camera, _) {
            _now = camera;
            final car = scene.car;
            final isNight = Theme.brightnessOf(context) == Brightness.dark;
            return ClipRect(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  AnimatedBuilder(
                    animation: _draws,
                    builder: (context, _) =>
                        CustomPaint(painter: _City(scene, camera, _draws.value, coloursOf(context), isNight)),
                  ),
                  if (car != null) _car(scene, car, camera, isNight),
                ],
              ),
            );
          },
        ),
      );
    },
  );

  Widget _car(MapScene scene, ({CarType type, Spot spot}) car, _Camera camera, bool isNight) {
    final (:picture, :wide, :long, :middle) = carFromAbove(car.type, isNight: isNight);
    final size = scene.street == null ? 54.0 : 72.0;
    final high = size * long;
    final at = scene.street == null ? camera.onScreen(_metres(car.spot)) : camera.at;
    return Positioned(
      left: at.dx - high * wide / 2,
      top: at.dy - high * middle,
      child: Transform.rotate(
        alignment: Alignment(0, middle * 2 - 1),
        angle: ((scene.carHeading ?? 0) - camera.heading) * pi / 180,
        child: Image.asset(
          'cars/$picture.webp',
          package: 'nawaina_mobile',
          width: high * wide,
          height: high,
          fit: BoxFit.fill,
          opacity: AlwaysStoppedAnimation(scene.isStale ? .55 : 1),
        ),
      ),
    );
  }
}

class _City extends CustomPainter {
  _City(this.scene, this.camera, this.drawn, this.colours, this.isNight);
  final MapScene scene;
  final _Camera camera;
  final double drawn;
  final LookColours colours;
  final bool isNight;

  /// The streets of an invented city, a little askew, with a wide one now and then.
  static const _askew = .21;
  static const _block = 95.0;

  Offset _screen(Spot spot) => camera.onScreen(_metres(spot));
  Paint _line(Color colour, double width) => Paint()
    ..color = colour
    ..strokeWidth = width
    ..style = PaintingStyle.stroke
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;

  void _streets(Canvas canvas, Size size) {
    // From further away only the larger streets are drawn.
    var apart = _block;
    while (apart / camera.metresPerPoint < 26) {
      apart *= 2;
    }
    Offset corner(num column, num row) {
      final (x, y) = (column * apart, row * apart);
      return camera.onScreen(Offset(x * cos(_askew) - y * sin(_askew), x * sin(_askew) + y * cos(_askew)));
    }

    final reach = (size.longestSide * camera.metresPerPoint * 1.5 / apart).ceil();
    final middle = Offset(
      camera.place.dx * cos(_askew) + camera.place.dy * sin(_askew),
      camera.place.dy * cos(_askew) - camera.place.dx * sin(_askew),
    );
    final (column, row) = ((middle.dx / apart).round(), (middle.dy / apart).round());
    for (var x = column - reach; x < column + reach; x++) {
      for (var y = row - reach; y < row + reach; y++) {
        if ((x * 7 + y * 13) % 17 != 0) continue;
        final park = Path()
          ..addPolygon([corner(x, y), corner(x + 1, y), corner(x + 1, y + 1), corner(x, y + 1)], true);
        canvas.drawPath(park, Paint()..color = colours.mapGreen);
      }
    }
    for (final isMain in [false, true]) {
      for (var each = -reach; each <= reach; each++) {
        for (final (at, from, to) in [
          (column + each, corner(column + each, row - reach), corner(column + each, row + reach)),
          (row + each, corner(column - reach, row + each), corner(column + reach, row + each)),
        ]) {
          if ((at % 5 == 0) != isMain) continue;
          final width = (isMain ? 15 : 8) / camera.metresPerPoint;
          canvas.drawLine(
            from,
            to,
            _line(
              isMain ? colours.mapMainRoad : colours.mapRoad,
              width.clamp(isMain ? 4 : 2, isMain ? 34 : 20),
            ),
          );
        }
      }
    }
  }

  void _way(Canvas canvas, List<Spot> spots, Color colour, double width, {double part = 1}) {
    if (spots.length < 2 || part == 0) return;
    final path = Path()..addPolygon([for (final spot in spots) _screen(spot)], false);
    final seen = Path();
    for (final piece in path.computeMetrics()) {
      seen.addPath(piece.extractPath(0, piece.length * part), Offset.zero);
    }
    canvas.drawPath(seen, _line(colour, width));
  }

  void _name(Canvas canvas, NamedSpot place) {
    final at = _screen(place.spot);
    TextPainter words(Paint? edge) => TextPainter(
      text: TextSpan(
        text: place.name,
        style: LookType.credit.copyWith(
          fontSize: 12,
          color: edge == null ? colours.ink : null,
          foreground: edge,
        ),
      ),
      textDirection: TextDirection.rtl,
      maxLines: 1,
    )..layout(maxWidth: 140);
    for (final each in [words(_line(colours.mapGround, 4)), words(null)]) {
      each.paint(canvas, at + Offset(-each.width / 2, 6));
    }
    canvas
      ..drawCircle(at, 6, Paint()..color = colours.mapGround)
      ..drawCircle(at, 4.5, Paint()..color = (lookPlaces[place.type] ?? lookPlaces['unknown']!).$2);
  }

  @override
  void paint(Canvas canvas, Size size) {
    canvas.clipRect(Offset.zero & size);
    _streets(canvas, size);
    final width = scene.street == null ? 6.0 : 13.0;
    _way(canvas, scene.route, colours.mapGround, width + 5, part: drawn);
    _way(canvas, scene.route, colours.route, width, part: drawn);
    _way(canvas, scene.driven, colours.routeDriven, width);
    for (final place in scene.names) {
      _name(canvas, place);
    }
    final (arrow, edge) = isNight ? (colours.onBrand, colours.onDark) : (colours.onDark, colours.onBrand);
    _way(canvas, scene.arrow, edge, 14);
    _way(canvas, scene.arrow, arrow, 9);
    for (final spot in [scene.me, scene.start].nonNulls) {
      canvas
        ..drawCircle(_screen(spot), 9, Paint()..color = LookColours.day.onBrand)
        ..drawCircle(_screen(spot), 5, Paint()..color = LookColours.day.paper);
    }
    if (scene.end case final end?) {
      final at = _screen(end);
      canvas
        ..drawCircle(at - const Offset(0, 26), 13, Paint()..color = LookColours.day.onBrand)
        ..drawPath(
          Path()..addPolygon([at, at - const Offset(11, 20), at - const Offset(-11, 20)], true),
          Paint()..color = LookColours.day.onBrand,
        )
        ..drawCircle(at - const Offset(0, 26), 5, Paint()..color = LookColours.day.brand);
    }
  }

  @override
  bool shouldRepaint(_City old) =>
      old.camera != camera ||
      old.drawn != drawn ||
      old.scene != scene ||
      old.colours != colours ||
      old.isNight != isNight;
}
