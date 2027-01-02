import 'dart:math';

import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../sign_in/about_page.dart' show writtenWords;
import 'map_scene.dart';

/// Somewhere a car can stop: a point, and what people call it.
class Place {
  const Place(this.spot, this.name, {this.type = 'unknown', this.landmarkId, this.doorId});

  Place.of(RidePlace place, {String? type})
    : this(
        (longitude: place.longitude.toDouble(), latitude: place.latitude.toDouble()),
        place.name,
        type: type ?? 'unknown',
      );

  Place.landmark(Landmark place)
    : this(
        (longitude: place.longitude.toDouble(), latitude: place.latitude.toDouble()),
        place.name,
        type: place.type,
        landmarkId: place.id,
      );

  /// The captain stops at the door. The price is measured to the place (RIDE-44).
  Place.door(Landmark place, LandmarkDoor door, String name)
    : this(
        (longitude: door.longitude.toDouble(), latitude: door.latitude.toDouble()),
        name,
        type: place.type,
        landmarkId: place.id,
        doorId: door.id,
      );

  factory Place.fromJson(Map<String, dynamic> json) => Place(
    (longitude: (json['longitude'] as num).toDouble(), latitude: (json['latitude'] as num).toDouble()),
    json['name'] as String?,
    type: json['type'] as String? ?? 'unknown',
  );

  final Spot spot;

  /// Null where nothing with a name is near.
  final String? name;

  /// The type of a landmark, for its icon.
  final String type;

  /// Which place of our list it is, and which of its doors. Null for a point of the map.
  final String? landmarkId;
  final String? doorId;

  ChosenPlace toBody() {
    final written = writtenWords(name ?? '', 80);
    return ChosenPlace(
      longitude: spot.longitude,
      latitude: spot.latitude,
      name: written.isEmpty ? null : written,
      landmarkId: landmarkId,
      doorId: doorId,
    );
  }

  Map<String, dynamic> toJson() => {
    'longitude': spot.longitude,
    'latitude': spot.latitude,
    'name': name,
    'type': type,
  };

  /// The same door, whatever it was called.
  bool isAt(Place other) => metresBetween(spot, other.spot) < 30;
}

/// As the crow flies.
double metresBetween(Spot a, Spot b) {
  const radius = 6371008.8;
  double rad(double degrees) => degrees * pi / 180;
  final (dy, dx) = (rad(b.latitude - a.latitude), rad(b.longitude - a.longitude));
  final part = pow(sin(dy / 2), 2) + cos(rad(a.latitude)) * cos(rad(b.latitude)) * pow(sin(dx / 2), 2);
  return 2 * radius * asin(min(1, sqrt(part)));
}

/// Whether a point lies in the area with this line around it.
bool isWithin(Spot spot, List<Spot> line) {
  var isIn = false;
  for (var (one, before) = (0, line.length - 1); one < line.length; before = one++) {
    final (a, b) = (line[one], line[before]);
    if (a.latitude > spot.latitude == b.latitude > spot.latitude) continue;
    final share = (spot.latitude - a.latitude) / (b.latitude - a.latitude);
    if (spot.longitude < a.longitude + share * (b.longitude - a.longitude)) isIn = !isIn;
  }
  return isIn;
}

/// One form for what people write in several: without the forms of alif, with one letter for ta marbuta and ha, and for
/// alif maksura and ya, and without the marks.
String plainWord(String text) => text
    .replaceAll(RegExp('[\u0623\u0625\u0622\u0671]'), '\u0627')
    .replaceAll('\u0629', '\u0647')
    .replaceAll('\u0649', '\u064a')
    .replaceAll('\u0624', '\u0648')
    .replaceAll('\u0626', '\u064a')
    .replaceAll(RegExp('[\u064b-\u065f\u0670\u0640\u200e\u200f]'), '')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim()
    .toLowerCase();

/// The approved places of the city, as this phone has them. The search never leaves the phone.
class PlaceList {
  PlaceList(this.all)
    : _words = [
        for (final place in all)
          [
            for (final name in [place.name, ...place.nicknames]) ..._spellings(plainWord(name)),
          ],
      ];

  /// A hospital has two names in Syria, and the map has now one, now the other: whoever writes either finds it.
  static const _hospitals = ('\u0645\u0633\u062a\u0634\u0641\u064a', '\u0645\u0634\u0641\u064a');
  static List<String> _spellings(String name) => [
    name,
    if (name.contains(_hospitals.$1)) name.replaceAll(_hospitals.$1, _hospitals.$2),
    if (name.contains(_hospitals.$2)) name.replaceAll(_hospitals.$2, _hospitals.$1),
  ];

  final List<Landmark> all;
  final List<List<String>> _words;

  /// Whoever stands this close is there.
  static const _at = 30.0;
  static const _near = 300.0;

  /// The nearest one, and whether it is the place itself or only near it.
  ({Landmark place, bool isThere})? near(Spot spot) {
    Landmark? nearest;
    var best = double.infinity;
    for (final place in all) {
      final away = metresBetween(spot, Place.landmark(place).spot);
      if (away < best) (best, nearest) = (away, place);
    }
    return nearest == null || best > _near ? null : (place: nearest, isThere: best <= _at);
  }

  /// The nearest one within so many metres, for somebody who has to say where they are.
  Landmark? nearest(Spot spot, {required double within}) {
    final first = find('', from: spot).firstOrNull;
    return first == null || metresBetween(spot, Place.landmark(first).spot) > within ? null : first;
  }

  /// The names around a point, for a map.
  List<NamedSpot> namesNear(Spot spot) => [
    for (final place in find('', from: spot).take(16))
      (spot: Place.landmark(place).spot, name: place.name, type: place.type),
  ];

  /// Those with every word of [text] in a name or a nickname. The ones that begin with it come first, then the
  /// nearest.
  List<Landmark> find(String text, {Spot? from, Set<String>? types}) {
    final typed = plainWord(text);
    final words = typed.split(' ').where((word) => word.isNotEmpty).toList();
    final found = <({Landmark place, bool begins, double away})>[
      for (final (index, place) in all.indexed)
        if (types == null || types.contains(place.type))
          if (words.every((word) => _words[index].any((name) => name.contains(word))))
            (
              place: place,
              begins: typed.isNotEmpty && _words[index].any((name) => name.startsWith(typed)),
              away: from == null ? 0 : metresBetween(from, Place.landmark(place).spot),
            ),
    ];
    found.sort((a, b) {
      if (a.begins != b.begins) return a.begins ? -1 : 1;
      return from == null ? a.place.name.compareTo(b.place.name) : a.away.compareTo(b.away);
    });
    return [for (final one in found) one.place];
  }
}
