import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import '../press_motion.dart';
import '../theme.dart';
import 'cars.dart';
import 'map_file.dart';
import 'map_scene.dart';
import 'places.dart';
import 'ride.dart';

/// How wide each kind of road is, from a service road (0) to the road to Aleppo (4). As in the admin panel
/// (apps/admin/src/map-engine.ts).
const _widths = [
  (9, [0, 0, .5, 1, 1.6]),
  (12, [0, .6, 1.6, 2.6, 4]),
  (14, [.8, 2.6, 4.4, 6, 8]),
  (17, [7, 14, 20, 26, 32]),
];
const _closest = 16.5;

/// Our own map (ADR-0004): the streets from the file on this phone, and on them what belongs to the ride.
class LibraryMap extends StatefulWidget {
  const LibraryMap(this.scene, {super.key});

  final MapScene scene;

  @override
  State<LibraryMap> createState() => _LibraryMapState();
}

class _LibraryMapState extends State<LibraryMap> with TickerProviderStateMixin {
  late final _draws = AnimationController(
    vsync: this,
    duration: LookMotion.routeWaits + LookMotion.routeDraws,
  )..addListener(_showRoute);
  late final _drives = AnimationController(vsync: this, duration: LookMotion.glide)..addListener(_showCar);

  MapLibreMapController? _map;

  /// The style is there, so that sources can be filled.
  bool _isReady = false;

  /// It has drawn the streets. Until then its surface is black.
  bool _isDrawn = false;
  Timer? _soon;
  Size _size = Size.zero;
  Spot? _carFrom;
  double? _heading;

  /// The street lies in front of the car, and the car stands on the screen while the city goes past it. Not yet while
  /// the view still flies there.
  late bool _isOnStreet = widget.scene.street != null;
  Timer? _lands;
  final _pictures = <String>{};

  @override
  void initState() {
    super.initState();
    MapFile.path.addListener(_changeStyle);
  }

  void _changeStyle() => setState(() {});

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.scene.drawsRoute && !MediaQuery.disableAnimationsOf(context)) {
      if (_draws.isDismissed) unawaited(_draws.forward());
    } else {
      _draws.value = 1;
    }
    _drives.value = 1;
  }

  @override
  void didUpdateWidget(LibraryMap old) {
    super.didUpdateWidget(old);
    final (was, now) = (old.scene, widget.scene);
    final isStill = MediaQuery.disableAnimationsOf(context);
    if (now.street != null) {
      if (was.street == null) {
        unawaited(_glide(isStill));
        _land(isStill ? Duration.zero : LookMotion.glide);
      } else if (was.street != now.street && _lands == null) {
        unawaited(_driveOn(isStill));
      }
    } else if (was.street != null || !listEquals(was.view, now.view) && now.view.isNotEmpty) {
      _lands?.cancel();
      _lands = null;
      _isOnStreet = false;
      unawaited(_glide(isStill));
      if (was.street != null) _showCar();
    }
    if (!listEquals(was.driven, now.driven) || (was.street == null) != (now.street == null)) _showDriven();
    if (!listEquals(was.arrow, now.arrow)) _showArrow();
    if ((was.street == null) != (now.street == null)) _showRoute();
    if (!listEquals(was.route, now.route)) {
      if (now.drawsRoute && !isStill) {
        _draws.forward(from: 0);
      } else {
        _draws.value = 1;
      }
      _showRoute();
    }
    if (was.start != now.start || was.end != now.end || was.me != now.me) _showPoints();
    final (from, to) = (was.car?.spot, now.car?.spot);
    if (now.carHeading case final known?) _heading = known;
    if (from != to) {
      _carFrom = _carAt(from);
      if (now.carHeading == null && from != null && to != null && metresBetween(from, to) > 4) {
        _heading = _bearing(from, to);
      }
      if (_isOnStreet) {
        // It stands on the screen: the map has none to move sixty times a second.
        _drives.value = 1;
      } else if (from == null || isStill) {
        _drives.value = 1;
        _showCar();
      } else {
        _drives.forward(from: 0);
      }
    } else if (was.isStale != now.isStale) {
      _showCar();
    }
    if (!listEquals(was.names, now.names)) unawaited(_showNames());
  }

  @override
  void dispose() {
    MapFile.path.removeListener(_changeStyle);
    _soon?.cancel();
    _lands?.cancel();
    _draws.dispose();
    _drives.dispose();
    super.dispose();
  }

  // --- the view

  static double _y(double latitude) => (1 - log(tan(pi / 4 + latitude * pi / 360)) / pi) / 2;
  static double _latitude(double y) => (2 * atan(exp((1 - 2 * y) * pi)) - pi / 2) * 180 / pi;

  /// How far the map lies back, and how far below the upper edge the car stands (Nav.tsx of the drawing).
  static const _tilt = 50 * pi / 180;
  double get _carAtHeight =>
      _size.height < 360 ? min(.84, 1 - (_OnStreet._long / 2 + 32) / max(200, _size.height)) : .76;

  /// The camera of the library stands one and a half heights above the middle of the map.
  CameraPosition _cameraOn(StreetView street) {
    final far = 1.5 * _size.height;
    final below = (_carAtHeight - .5) * _size.height;
    // The place in the middle of the screen, measured on the ground from the car.
    final ahead = far * below / (far * cos(_tilt) + below * sin(_tilt));
    final larger = far / (far - ahead * sin(_tilt));
    final latitude = street.next.latitude;
    final above = max(0, _size.height / 2 - street.covered);
    final seen = ahead + far * above / (far * cos(_tilt) - above * sin(_tilt));
    final perMetre = min(max(40, _size.width) / street.metresWide / larger, seen / max(1, street.ahead));
    final metres = ahead / perMetre;
    final turned = street.heading * pi / 180;
    return CameraPosition(
      target: LatLng(
        latitude + metres * cos(turned) / 111195,
        street.next.longitude + metres * sin(turned) / (111195 * cos(latitude * pi / 180)),
      ),
      zoom: log(perMetre * 40075016.686 * cos(latitude * pi / 180) / 512) / ln2,
      tilt: 50,
      bearing: (street.heading + 360) % 360,
    );
  }

  /// Calculated here and not by the library, so that the first picture is the right one already.
  CameraPosition _cameraFor(MapScene scene) {
    if (scene.street case final street?) return _cameraOn(street);
    final view = scene.view;
    if (view.isEmpty) return const CameraPosition(target: LatLng(36.586, 37.045), zoom: 13);
    final xs = [for (final spot in view) (spot.longitude + 180) / 360];
    final ys = [for (final spot in view) _y(spot.latitude)];
    final (left, right) = (xs.reduce(min), xs.reduce(max));
    final (top, bottom) = (ys.reduce(min), ys.reduce(max));
    final room = scene.room;
    final (wide, high) = (max(40.0, _size.width - room.horizontal), max(40.0, _size.height - room.vertical));
    if (scene.liesDown(wide: right - left, high: bottom - top, room: Size(wide, high))) {
      // West is up. What goes to the right goes to the north, and what goes down goes to the east.
      final scale = min(wide / max(bottom - top, 1e-9), high / max(right - left, 1e-9));
      final zoom = min(_closest, log(scale / 512) / ln2);
      final world = 512 * pow(2, zoom);
      final x = (left + right) / 2 + (room.bottom - room.top) / 2 / world;
      final y = (top + bottom) / 2 - (room.right - room.left) / 2 / world;
      return CameraPosition(target: LatLng(_latitude(y), x * 360 - 180), zoom: zoom, bearing: 270);
    }
    final scale = min(wide / max(right - left, 1e-9), high / max(bottom - top, 1e-9));
    final zoom = min(_closest, log(scale / 512) / ln2);
    final world = 512 * pow(2, zoom);
    // The middle of what is free stands on the middle of what is to be seen.
    final x = (left + right) / 2 + (room.right - room.left) / 2 / world;
    final y = (top + bottom) / 2 + (room.bottom - room.top) / 2 / world;
    return CameraPosition(target: LatLng(_latitude(y), x * 360 - 180), zoom: zoom);
  }

  Future<void> _glide(bool isStill) async {
    final camera = CameraUpdate.newCameraPosition(_cameraFor(widget.scene));
    try {
      await (isStill ? _map?.moveCamera(camera) : _map?.animateCamera(camera, duration: LookMotion.glide));
    } on Object catch (error) {
      debugPrint('The map did not move: ${error.runtimeType}');
    }
  }

  /// Evenly, for as long as it takes until the phone finds itself again.
  Future<void> _driveOn(bool isStill) async {
    final street = widget.scene.street;
    if (street == null) return;
    final camera = CameraUpdate.newCameraPosition(_cameraOn(street));
    try {
      await (isStill
          ? _map?.moveCamera(camera)
          : _map?.easeCamera(
              camera,
              duration: LookMotion.street,
              interpolation: CameraAnimationInterpolation.linear,
            ));
    } on Object catch (error) {
      debugPrint('The street did not move: ${error.runtimeType}');
    }
  }

  void _land(Duration after) {
    _lands?.cancel();
    _lands = Timer(after, () {
      _lands = null;
      if (!mounted || widget.scene.street == null) return;
      setState(() => _isOnStreet = true);
      _showCar();
      unawaited(_driveOn(MediaQuery.disableAnimationsOf(context)));
    });
  }

  /// A finger moved it. It also comes to rest after moves of our own, and those choose nothing.
  bool _isByHand = false;

  void _rests() {
    if (!_isByHand) return;
    _isByHand = false;
    final at = _map?.cameraPosition?.target;
    if (at != null) widget.scene.onMoved?.call((longitude: at.longitude, latitude: at.latitude));
  }

  // --- what stands on it

  static Map<String, Object?> _lineOf(
    List<Spot> spots, [
    Map<String, Object?> properties = const {'edge': 11, 'width': 6},
  ]) => {
    'type': 'FeatureCollection',
    'features': [
      if (spots.length > 1)
        {
          'type': 'Feature',
          'properties': properties,
          'geometry': {
            'type': 'LineString',
            'coordinates': [
              for (final spot in spots) [spot.longitude, spot.latitude],
            ],
          },
        },
    ],
  };
  static Map<String, Object?> _pointsOf(Iterable<(Spot, Map<String, Object?>)> points) => {
    'type': 'FeatureCollection',
    'features': [
      for (final (spot, properties) in points)
        {
          'type': 'Feature',
          'properties': properties,
          'geometry': {
            'type': 'Point',
            'coordinates': [spot.longitude, spot.latitude],
          },
        },
    ],
  };

  Future<void> _fill(String source, Map<String, Object?> data) async {
    final map = _map;
    if (map == null || !_isReady || !mounted) return;
    try {
      await map.setGeoJsonSource(source, data);
    } on Object catch (error) {
      // The map was closed or got another style meanwhile. Then all of it is shown again.
      debugPrint('$source could not be shown: ${error.runtimeType}');
    }
  }

  void _showRoute() {
    final route = widget.scene.route;
    final passed = _draws.value * _draws.duration!.inMilliseconds - LookMotion.routeWaits.inMilliseconds;
    final part = Curves.easeInOutQuad.transform(
      (passed / LookMotion.routeDraws.inMilliseconds).clamp(0.0, 1.0),
    );
    // On the street the way is as wide as the road.
    final wide = widget.scene.street == null
        ? const {'edge': 11, 'width': 6}
        : const {'edge': 25, 'width': 17};
    unawaited(_fill('route', _lineOf(part >= 1 ? route : _until(route, part), wide)));
  }

  void _showDriven() => unawaited(
    _fill('driven', _lineOf(widget.scene.driven, {'width': widget.scene.street == null ? 7 : 18})),
  );

  /// The road through the junction, and a point where it leads to, in metres on the ground. The map lies back, so a
  /// point that is not much longer than wide seems to lead to the other side.
  void _showArrow() {
    final arrow = widget.scene.arrow;
    if (arrow.length < 2) return unawaited(_fill('arrow', _lineOf(const [])));
    final end = arrow.last;
    final before = arrow.lastWhere((spot) => metresBetween(spot, end) > 2, orElse: () => arrow.first);
    final turned = _bearing(before, end) * pi / 180;
    final wide = 111195 * cos(end.latitude * pi / 180);
    List<double> point(double ahead, double beside) => [
      end.longitude + (ahead * sin(turned) + beside * cos(turned)) / wide,
      end.latitude + (ahead * cos(turned) - beside * sin(turned)) / 111195,
    ];
    final tip = point(13, 0);
    final line = _lineOf(arrow);
    unawaited(
      _fill('arrow', {
        ...line,
        'features': [
          ...line['features']! as List,
          {
            'type': 'Feature',
            'properties': const {'is': 'head'},
            'geometry': {
              'type': 'Polygon',
              'coordinates': [
                [tip, point(-3, 6.5), point(-3, -6.5), tip],
              ],
            },
          },
        ],
      }),
    );
  }

  static List<Spot> _until(List<Spot> line, double part) {
    if (part <= 0 || line.length < 2) return const [];
    final parts = [for (var i = 1; i < line.length; i++) metresBetween(line[i - 1], line[i])];
    var left = part * parts.fold<double>(0, (sum, one) => sum + one);
    final gone = [line.first];
    for (final (index, length) in parts.indexed) {
      if (left <= 0) break;
      final share = length == 0 ? 1.0 : min(1.0, left / length);
      gone.add(_between(line[index], line[index + 1], share));
      left -= length;
    }
    return gone;
  }

  static Spot _between(Spot a, Spot b, double part) => (
    longitude: a.longitude + (b.longitude - a.longitude) * part,
    latitude: a.latitude + (b.latitude - a.latitude) * part,
  );

  void _showPoints() {
    final MapScene(:me, :start, :end) = widget.scene;
    unawaited(
      _fill(
        'points',
        _pointsOf([
          if (me != null) (me, const {'kind': 'point'}),
          if (start != null) (start, const {'kind': 'point'}),
          if (end != null) (end, const {'kind': 'end'}),
        ]),
      ),
    );
  }

  Spot? _carAt(Spot? to) {
    final from = _carFrom;
    return from == null || to == null || _drives.value == 1
        ? to
        : _between(from, to, comes.transform(_drives.value));
  }

  /// Degrees from north, in the direction of the hand of a clock.
  static double _bearing(Spot from, Spot to) =>
      atan2((to.longitude - from.longitude) * cos(from.latitude * pi / 180), to.latitude - from.latitude) *
      180 /
      pi;

  void _showCar() {
    final car = widget.scene.car;
    final at = _carAt(car?.spot);
    _heading ??= widget.scene.carHeading;
    if (_heading == null && at != null && widget.scene.route.length > 1) {
      // It has not moved yet. It looks along its way.
      final route = widget.scene.route;
      final nearest = route.reduce((a, b) => metresBetween(a, at) <= metresBetween(b, at) ? a : b);
      final next = route[min(route.indexOf(nearest) + 1, route.length - 1)];
      _heading = metresBetween(nearest, next) < 1 ? 0 : _bearing(nearest, next);
    }
    unawaited(
      _fill(
        'car',
        _pointsOf([
          if (car != null && at != null && !_isOnStreet)
            (
              at,
              {
                'picture': 'car-${car.type.name}',
                'turn': _heading ?? 0,
                'seen': widget.scene.isStale ? .55 : 1,
              },
            ),
        ]),
      ),
    );
  }

  /// Every page has a map of its own, and most of them show the same names. Drawing one takes longer than
  /// giving it to the map.
  static final _made = <Object, Future<Uint8List>>{};

  Future<void> _showNames() async {
    final map = _map;
    if (map == null || !_isReady) return;
    final colours = coloursOf(context);
    final scale = MediaQuery.devicePixelRatioOf(context);
    final names = widget.scene.names;
    for (final place in names) {
      final name = 'name-${place.type}-${place.name}';
      if (!_pictures.add(name)) continue;
      if (_made.length > 300) _made.clear();
      final picture = await (_made[(name, scale, colours.mapGround)] ??= _nameImage(place, colours, scale));
      if (!mounted || !_isReady) return;
      try {
        await map.addImage(name, picture, false, scale);
      } on Object catch (error) {
        debugPrint('A name could not be drawn: ${error.runtimeType}');
      }
    }
    await _fill(
      'names',
      _pointsOf([
        for (final (index, place) in names.indexed)
          (place.spot, {'picture': 'name-${place.type}-${place.name}', 'order': index}),
      ]),
    );
  }

  /// The dot of a place with its name below it. The library can only write letters that somebody made into its
  /// own files, and joins no Arabic ones without another program. Flutter does both by itself.
  static Future<Uint8List> _nameImage(NamedSpot place, LookColours colours, double scale) async {
    TextPainter words(Paint? edge) => TextPainter(
      text: TextSpan(
        text: place.name,
        style: LookType.office.copyWith(
          fontWeight: LookType.label.fontWeight,
          color: edge == null ? colours.ink : null,
          foreground: edge,
        ),
      ),
      textDirection: TextDirection.rtl,
    )..layout();
    final letters = words(null);
    final edge = words(
      Paint()
        ..color = colours.mapGround
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4
        ..strokeJoin = StrokeJoin.round,
    );
    final size = Size(letters.width + 8, 2 * _dot + letters.height);
    return _png(size, scale, (canvas) {
      edge.paint(canvas, const Offset(4, 2 * _dot));
      letters.paint(canvas, const Offset(4, 2 * _dot));
      canvas
        ..drawCircle(Offset(size.width / 2, _dot), _dot, Paint()..color = colours.mapGround)
        ..drawCircle(
          Offset(size.width / 2, _dot),
          _dot - 1.5,
          Paint()..color = (lookPlaces[place.type] ?? lookPlaces['unknown']!).$2,
        );
    });
  }

  static const _dot = 6.0;

  static Future<Uint8List> _png(Size size, double scale, void Function(Canvas canvas) draw) async {
    final recorder = ui.PictureRecorder();
    draw(Canvas(recorder)..scale(scale));
    final picture = recorder.endRecording();
    final image = await picture.toImage((size.width * scale).ceil(), (size.height * scale).ceil());
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    picture.dispose();
    image.dispose();
    return bytes!.buffer.asUint8List();
  }

  /// The pin at the end of a way, black with the yellow of Nawaina.
  static Future<Uint8List> _pinImage(double scale) => _png(const Size(30, 42), scale, (canvas) {
    final pin = Path()
      ..moveTo(15, 40)
      ..cubicTo(3.7, 26.4, 1.2, 21.3, 1.2, 15)
      ..arcTo(Rect.fromCircle(center: const Offset(15, 15), radius: 13.8), pi, pi, false)
      ..cubicTo(28.8, 21.3, 26.3, 26.4, 15, 40)
      ..close();
    canvas
      ..drawPath(pin, Paint()..color = LookColours.day.onBrand)
      ..drawPath(
        pin,
        Paint()
          ..color = LookColours.day.onDark
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      )
      ..drawCircle(const Offset(15, 15), 5, Paint()..color = LookColours.day.brand);
  });

  /// As long as a car is on this map, however it was drawn: the middle of the car is the middle of the image.
  static Future<Uint8List> _carImage(CarType type, bool isNight, double long, double scale) async {
    final (:picture, :wide, long: longer, :middle) = carFromAbove(type, isNight: isNight);
    final data = await rootBundle.load('packages/nawaina_mobile/cars/$picture.webp');
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
    final image = (await codec.getNextFrame()).image;
    final high = long * longer;
    final below = max(middle, 1 - middle) * high;
    final bytes = await _png(
      Size(high * wide, 2 * below),
      scale,
      (canvas) => canvas.drawImageRect(
        image,
        Offset.zero & Size(image.width.toDouble(), image.height.toDouble()),
        Rect.fromLTWH(0, below - middle * high, high * wide, high),
        Paint()..filterQuality = FilterQuality.medium,
      ),
    );
    image.dispose();
    codec.dispose();
    return bytes;
  }

  void _uncover() {
    if (mounted && !_isDrawn) setState(() => _isDrawn = true);
  }

  Future<void> _onStyle() async {
    final map = _map;
    if (map == null || !mounted) return;
    // Long enough for its first picture. Its own word comes only when nothing moves any more.
    _soon ??= Timer(const Duration(milliseconds: 400), _uncover);
    final scale = MediaQuery.devicePixelRatioOf(context);
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    _pictures.clear();
    try {
      final pictures = await [
        for (final type in CarType.values)
          (_made[(type, scale, isNight)] ??= _carImage(
            type,
            isNight,
            54,
            scale,
          )).then((picture) => ('car-${type.name}', picture)),
        (_made[('end', scale)] ??= _pinImage(scale)).then((picture) => ('end', picture)),
      ].wait;
      for (final (name, picture) in pictures) {
        if (!mounted) return;
        await map.addImage(name, picture, false, scale);
      }
    } on Object catch (error) {
      debugPrint('The pictures of the map could not be made: ${error.runtimeType}');
    }
    if (!mounted) return;
    _isReady = true;
    _showRoute();
    _showDriven();
    _showArrow();
    _showPoints();
    _showCar();
    await _showNames();
  }

  // --- how it looks

  String _style(LookColours colours) {
    String colour(Color colour) {
      int part(double share) => (share * 255).round();
      return 'rgba(${part(colour.r)},${part(colour.g)},${part(colour.b)},${colour.a})';
    }

    Map<String, Object?> area(String name, Color fill) => {
      ...{'id': name, 'type': 'fill', 'source': 'map', 'source-layer': name},
      'paint': {'fill-color': colour(fill)},
    };
    Map<String, Object?> line(
      String id,
      Color stroke,
      Object width, {
      String source = 'route',
      List<Object>? filter,
    }) => {
      ...{'id': id, 'type': 'line', 'source': source, 'filter': ?filter},
      'layout': {'line-cap': 'round', 'line-join': 'round'},
      'paint': {'line-color': colour(stroke), 'line-width': width},
    };
    final isNight = colours == LookColours.night;
    final (arrow, arrowEdge) = isNight
        ? (colours.onBrand, colours.onDark)
        : (colours.onDark, colours.onBrand);
    const isLine = [
      '==',
      ['geometry-type'],
      'LineString',
    ];
    const isHead = [
      '==',
      ['geometry-type'],
      'Polygon',
    ];
    const empty = {
      'type': 'geojson',
      'data': {'type': 'FeatureCollection', 'features': <Object?>[]},
    };
    final file = MapFile.path.value;
    return jsonEncode({
      'version': 8,
      'transition': {'duration': 0, 'delay': 0},
      'sources': {
        if (file != null) 'map': {'type': 'vector', 'url': 'pmtiles://${Uri.file(file)}'},
        for (final name in ['route', 'driven', 'arrow', 'points', 'car', 'names']) name: empty,
      },
      'layers': [
        {
          ...{'id': 'ground', 'type': 'background'},
          'paint': {'background-color': colour(colours.mapGround)},
        },
        if (file != null) ...[
          area('green', colours.mapGreen),
          area('water', colours.mapWater),
          area('building', colours.bone),
          {
            ...{'id': 'road', 'type': 'line', 'source': 'map', 'source-layer': 'road'},
            'layout': {
              'line-cap': 'round',
              'line-join': 'round',
              'line-sort-key': ['get', 'kind'],
            },
            'paint': {
              'line-color': [
                'match',
                ['get', 'kind'],
                4,
                colour(colours.mapMainRoad),
                colour(colours.mapRoad),
              ],
              'line-width': [
                'interpolate',
                ['exponential', 1.6],
                ['zoom'],
                for (final (zoom, widths) in _widths) ...[
                  zoom,
                  [
                    'match',
                    ['get', 'kind'],
                    for (var kind = 1; kind < 5; kind++) ...[kind, widths[kind]],
                    widths[0],
                  ],
                ],
              ],
            },
          },
        ],
        line('route-edge', colours.mapGround, const ['get', 'edge']),
        line('route', colours.route, const ['get', 'width']),
        line('driven', colours.routeDriven, const ['get', 'width'], source: 'driven'),
        {
          ...{'id': 'names', 'type': 'symbol', 'source': 'names'},
          'layout': {
            'icon-image': ['get', 'picture'],
            'icon-anchor': 'top',
            'icon-offset': [0, -_dot],
            'icon-padding': 3,
            'symbol-sort-key': ['get', 'order'],
          },
        },
        // Above the names: at a junction the arrow is what counts.
        line('arrow-edge', arrowEdge, 14, source: 'arrow', filter: isLine),
        line('arrow-head-edge', arrowEdge, 9, source: 'arrow', filter: isHead),
        line('arrow', arrow, 9, source: 'arrow', filter: isLine),
        {
          ...{'id': 'arrow-head', 'type': 'fill', 'source': 'arrow', 'filter': isHead},
          'paint': {'fill-color': colour(arrow)},
        },
        {
          ...{'id': 'points', 'type': 'circle', 'source': 'points'},
          'filter': [
            '==',
            ['get', 'kind'],
            'point',
          ],
          'paint': {
            'circle-radius': 7,
            'circle-color': colour(LookColours.day.paper),
            'circle-stroke-width': 4,
            'circle-stroke-color': colour(LookColours.day.onBrand),
          },
        },
        {
          ...{'id': 'end', 'type': 'symbol', 'source': 'points'},
          'filter': [
            '==',
            ['get', 'kind'],
            'end',
          ],
          'layout': {
            'icon-image': 'end',
            'icon-anchor': 'bottom',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        },
        {
          ...{'id': 'car', 'type': 'symbol', 'source': 'car'},
          'layout': {
            'icon-image': ['get', 'picture'],
            'icon-rotate': ['get', 'turn'],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          'paint': {
            'icon-opacity': ['get', 'seen'],
          },
        },
      ],
    });
  }

  String? _shownStyle;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, space) {
      _size = space.biggest;
      final colours = coloursOf(context);
      final style = _style(colours);
      if (style != _shownStyle) {
        _shownStyle = style;
        _isReady = false;
      }
      final moves = widget.scene.onMoved != null;
      final map = MapLibreMap(
        styleString: style,
        initialCameraPosition: _cameraFor(widget.scene),
        minMaxZoomPreference: const MinMaxZoomPreference(9, 18),
        cameraTargetBounds: CameraTargetBounds(
          LatLngBounds(southwest: const LatLng(34.9, 35.9), northeast: const LatLng(37.4, 39.1)),
        ),
        foregroundLoadColor: colours.mapGround,
        compassEnabled: false,
        rotateGesturesEnabled: false,
        tiltGesturesEnabled: false,
        scrollGesturesEnabled: moves,
        zoomGesturesEnabled: moves,
        dragEnabled: false,
        trackCameraPosition: moves,
        // The credit stands on the map as our own text.
        attributionEnabled: false,
        gestureRecognizers: {
          if (moves) const Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new),
        },
        onMapCreated: (map) => _map = map,
        onMapIdle: _uncover,
        onStyleLoadedCallback: () => unawaited(_onStyle()),
        onCameraMoveStarted: moves
            ? (reason) => _isByHand = _isByHand || reason == CameraMoveReason.gesture
            : null,
        onCameraIdle: moves ? _rests : null,
      );
      return Stack(
        fit: StackFit.expand,
        children: [
          map,
          if (_isOnStreet)
            IgnorePointer(
              child: _OnStreet(
                car: widget.scene.car?.type,
                isStale: widget.scene.isStale,
                carAt: _carAtHeight,
              ),
            ),
          IgnorePointer(
            child: AnimatedOpacity(
              opacity: _isDrawn ? 0 : 1,
              duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pageFades,
              curve: Curves.easeIn,
              child: ColoredBox(color: colours.mapGround),
            ),
          ),
        ],
      );
    },
  );
}

/// What stands still on the screen while the street goes past below it: the car, and the haze over the distance.
class _OnStreet extends StatelessWidget {
  const _OnStreet({required this.car, required this.isStale, required this.carAt});
  final CarType? car;
  final bool isStale;
  final double carAt;

  static const _long = 72.0;

  @override
  Widget build(BuildContext context) {
    final ground = coloursOf(context).mapGround;
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    return LayoutBuilder(
      builder: (context, space) {
        final car = this.car;
        final shown = car == null ? null : carFromAbove(car, isNight: isNight);
        return Stack(
          children: [
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: space.maxHeight * .42,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [ground, ground.withValues(alpha: 0)],
                    stops: const [.12, 1],
                  ),
                ),
              ),
            ),
            if (shown != null)
              Positioned(
                top: space.maxHeight * carAt - _long * shown.long * shown.middle,
                left: space.maxWidth / 2 - _long * shown.long * shown.wide / 2,
                child: Transform(
                  alignment: Alignment(0, shown.middle * 2 - 1),
                  // It lies on the map, which lies back.
                  transform: Matrix4.identity()
                    ..setEntry(3, 2, 1 / 760)
                    ..rotateX(-_LibraryMapState._tilt),
                  child: Image.asset(
                    'cars/${shown.picture}.webp',
                    package: 'nawaina_mobile',
                    width: _long * shown.long * shown.wide,
                    height: _long * shown.long,
                    fit: BoxFit.fill,
                    opacity: AlwaysStoppedAnimation(isStale ? .55 : 1),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}
