import 'package:flutter/widgets.dart';

/// A point of the earth.
typedef Spot = ({double longitude, double latitude});

/// What a map of the app shows: the only thing that a page knows about it.
class MapScene {
  const MapScene({this.view = const [], this.onMoved});

  /// What the view is on.
  final List<Spot> view;

  /// After a finger moved the map: what lies in its middle, under the pin.
  final ValueChanged<Spot>? onMoved;
}

/// Draws a scene. A test puts its own in this place, because it has no graphics for a real map.
typedef MapEngine = Widget Function(BuildContext context, MapScene scene);
MapEngine mapEngine = (context, scene) => const SizedBox.expand();
