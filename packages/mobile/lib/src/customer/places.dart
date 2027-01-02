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

/// Those of a place that the customer chooses from. One door is no choice.
List<LandmarkDoor> doorsOf(Landmark place) => (place.doors?.length ?? 0) > 1 ? place.doors! : const [];

/// The approved places of the city, as this phone has them. The search never leaves the phone.
class PlaceList {
  PlaceList(this.all, [this.aleppo = const []]);

  /// A hospital has two names in Syria, and the map has now one, now the other: whoever writes either finds it.
  static const _hospitals = ('\u0645\u0633\u062a\u0634\u0641\u064a', '\u0645\u0634\u0641\u064a');
  static List<String> _spellings(String name) => [
    name,
    if (name.contains(_hospitals.$1)) name.replaceAll(_hospitals.$1, _hospitals.$2),
    if (name.contains(_hospitals.$2)) name.replaceAll(_hospitals.$2, _hospitals.$1),
  ];

  /// Those of Azaz and its villages.
  final List<Landmark> all;

  /// Those inside the border of Aleppo. Between two of them nobody is driven, so they are never mixed with the others in a list.
  final List<Landmark> aleppo;

  late final _everywhere = [...all, ...aleppo];
  late final _words = {
    for (final place in _everywhere)
      place: [
        for (final name in [place.name, ...place.nicknames]) ..._spellings(plainWord(name)),
      ],
  };

  /// Whoever stands this close is there.
  static const _at = 30.0;
  static const _near = 300.0;

  static Spot _spotOf(LandmarkDoor door) =>
      (longitude: door.longitude.toDouble(), latitude: door.latitude.toDouble());

  /// The nearest one, whether it is the place itself or only near it, and the door that somebody stands at.
  ({Landmark place, LandmarkDoor? door, bool isThere})? near(Spot spot) {
    ({Landmark place, LandmarkDoor? door})? nearest;
    var best = double.infinity;
    for (final place in _everywhere) {
      final away = metresBetween(spot, Place.landmark(place).spot);
      if (away < best) (best, nearest) = (away, (place: place, door: null));
      // A door counts for those who stand at it. Everywhere else the place has the name.
      for (final door in place.doors ?? const <LandmarkDoor>[]) {
        final toDoor = metresBetween(spot, _spotOf(door));
        if (toDoor <= _at && toDoor < best) (best, nearest) = (toDoor, (place: place, door: door));
      }
    }
    return nearest == null || best > _near
        ? null
        : (place: nearest.place, door: nearest.door, isThere: best <= _at);
  }

  /// The place of our list, and the door, that a ride of before went to. It says only a point and a name.
  ({Landmark place, LandmarkDoor? door})? knownAt(Spot spot) {
    for (final place in _everywhere) {
      for (final door in place.doors ?? const <LandmarkDoor>[]) {
        if (metresBetween(spot, _spotOf(door)) < 1) return (place: place, door: door);
      }
      if (metresBetween(spot, Place.landmark(place).spot) < 1) return (place: place, door: null);
    }
    return null;
  }

  /// The same place with its ID, so that it costs what it cost before (RIDE-43, RIDE-44).
  Place known(Place place) {
    if (place.landmarkId != null) return place;
    final known = knownAt(place.spot);
    return known == null
        ? place
        : Place(
            place.spot,
            place.name,
            type: known.place.type,
            landmarkId: known.place.id,
            doorId: known.door?.id,
          );
  }

  /// A place with several doors so near that somebody who puts the pin there may mean one of them.
  Landmark? withDoorsNear(Spot spot) => find('', from: spot, among: _everywhere)
      .where((place) => doorsOf(place).isNotEmpty && metresBetween(spot, Place.landmark(place).spot) <= _near)
      .firstOrNull;

  Landmark? byId(String? id) => _everywhere.where((place) => place.id == id).firstOrNull;

  /// The nearest one within so many metres, for somebody who has to say where they are.
  Landmark? nearest(Spot spot, {required double within}) {
    final first = find('', from: spot, among: _everywhere).firstOrNull;
    return first == null || metresBetween(spot, Place.landmark(first).spot) > within ? null : first;
  }

  /// The names around a point, for a map.
  List<NamedSpot> namesNear(Spot? spot, {int count = 16}) => [
    for (final place in find('', from: spot, among: _everywhere).take(count))
      (spot: Place.landmark(place).spot, name: place.name, type: place.type),
  ];

  /// Those with every word of [text] in a name or a nickname. The ones that begin with it come first, then the
  /// nearest. Those of Azaz, unless [among] says others.
  List<Landmark> find(String text, {Spot? from, Set<String>? types, List<Landmark>? among}) {
    final typed = plainWord(text);
    final words = typed.split(' ').where((word) => word.isNotEmpty).toList();
    final found = <({Landmark place, bool begins, double away})>[
      for (final place in among ?? all)
        if (types == null || types.contains(place.type))
          if (words.every((word) => _words[place]!.any((name) => name.contains(word))))
            (
              place: place,
              begins: typed.isNotEmpty && _words[place]!.any((name) => name.startsWith(typed)),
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
