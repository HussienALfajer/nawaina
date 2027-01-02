import 'package:flutter/widgets.dart';

import 'library_map.dart';
import 'ride.dart';

typedef Spot = ({double longitude, double latitude});

/// A name on the map, with the colour of its type.
typedef NamedSpot = ({Spot spot, String name, String type});

/// What a map of the city shows. It says nothing about how it is drawn.
class MapScene {
  const MapScene({
    this.view = const [],
    this.room = const EdgeInsets.all(48),
    this.mayLie = false,
    this.onMoved,
    this.me,
    this.start,
    this.end,
    this.route = const [],
    this.drawsRoute = false,
    this.car,
    this.isStale = false,
    this.carHeading,
    this.names = const [],
    this.street,
    this.driven = const [],
    this.arrow = const [],
  });

  /// The points that have to be seen. Without a finger on it the map goes where they are.
  final List<Spot> view;

  /// Kept free around them.
  final EdgeInsets room;

  /// The road to Aleppo runs from north to south, and on a low map it would be a few pixels long. There the map lies
  /// down with the north on the right, so that the way is read like the words. For a map that nobody moves.
  final bool mayLie;

  /// Whether it does, for what has to be seen [wide] and [high], in a room of this size.
  bool liesDown({required double wide, required double high, required Size room}) =>
      mayLie && high > wide * 1.5 && room.width > room.height * 1.15;

  /// A finger may move this map, and this is where its middle came to rest.
  final ValueChanged<Spot>? onMoved;

  /// Where the customer is.
  final Spot? me;
  final Spot? start;
  final Spot? end;
  final List<Spot> route;

  /// The route draws itself when it comes, as on the page of the price.
  final bool drawsRoute;
  final ({CarType type, Spot spot})? car;

  /// The car was there a while ago.
  final bool isStale;

  /// Where the car looks, in degrees from north, when somebody knows it better than from its last two places.
  final double? carHeading;
  final List<NamedSpot> names;

  /// The street in front of the car instead of [view].
  final StreetView? street;

  /// The part of the route that lies behind the car.
  final List<Spot> driven;

  /// The road through the next junction, with a point at its end.
  final List<Spot> arrow;
}

/// The street as a captain sees it: ahead is up, and the map lies back.
class StreetView {
  const StreetView({
    required this.next,
    required this.heading,
    required this.metresWide,
    this.ahead = 0,
    this.covered = 0,
  });

  /// Where the car will be in a second, so that the street moves evenly until the phone finds itself again.
  final Spot next;

  /// In degrees from north.
  final double heading;

  /// So much of the street is seen from one side to the other, beside the car.
  final double metresWide;

  /// So many metres in front of the car have to be seen, below what covers the upper [covered] of the map.
  final double ahead;
  final double covered;

  @override
  bool operator ==(Object other) =>
      other is StreetView &&
      other.next == next &&
      other.heading == heading &&
      other.metresWide == metresWide &&
      other.ahead == ahead &&
      other.covered == covered;

  @override
  int get hashCode => Object.hash(next, heading, metresWide, ahead, covered);
}

typedef MapEngine = Widget Function(BuildContext context, MapScene scene);

/// Draws the map. A test puts something else here, because it has no graphics.
MapEngine mapEngine = (context, scene) => LibraryMap(scene);
