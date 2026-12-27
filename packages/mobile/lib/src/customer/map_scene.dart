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
    this.onMoved,
    this.me,
    this.start,
    this.end,
    this.route = const [],
    this.drawsRoute = false,
    this.car,
    this.isStale = false,
    this.names = const [],
  });

  /// The points that have to be seen. Without a finger on it the map goes where they are.
  final List<Spot> view;

  /// Kept free around them.
  final EdgeInsets room;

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
  final List<NamedSpot> names;
}

typedef MapEngine = Widget Function(BuildContext context, MapScene scene);

/// Draws the map. A test puts something else here, because it has no graphics.
MapEngine mapEngine = (context, scene) => LibraryMap(scene);
