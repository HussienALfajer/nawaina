import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Landmark;

import '../generated/look.dart';
import '../l10n/texts.dart';
import '../rows.dart';
import '../sheet.dart';
import 'pieces.dart';
import 'places.dart';
import 'session.dart';

/// Which door of a large place (RIDE-44). Nothing is chosen for the customer: whoever closes it goes nowhere.
Future<Place?> askForDoor(
  BuildContext context,
  CustomerSession session,
  Landmark place, {
  bool isMeeting = false,
}) {
  final texts = Texts.of(context);
  return showSheet<Place>(
    context,
    title: texts.whichDoor,
    children: (sheet) => [
      Say(isMeeting ? texts.whichDoorFrom(place.name) : texts.whichDoorTo(place.name)),
      RowList(
        children: [
          for (final (index, door) in doorsOf(place).indexed)
            LineRow(
              icon: LookIcons.place,
              title: door.name,
              text: index == 0 ? texts.mainDoorWhy : null,
              onPress: () => Navigator.of(sheet).pop(session.doorOf(place, door)),
            ),
        ],
      ),
    ],
  );
}

/// How many doors it has, for those with more than one.
String doorWords(Texts texts, Landmark place) => texts.doorCount('d${doorsOf(place).length}');

/// The place as it can be ordered: with its door, when it has more than one. Null when nobody chose.
Future<Place?> withDoor(
  BuildContext context,
  CustomerSession session,
  Place chosen, {
  bool isMeeting = false,
}) async {
  final place = session.places.known(chosen);
  final landmark = place.doorId == null ? session.places.byId(place.landmarkId) : null;
  return landmark == null || doorsOf(landmark).isEmpty
      ? place
      : askForDoor(context, session, landmark, isMeeting: isMeeting);
}
