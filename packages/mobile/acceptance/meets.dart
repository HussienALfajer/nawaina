// What comes while something else stands there. Each page is drawn alone in the other tests, and there nobody sees that
// one hides the other: an order once lay behind the end of the ride before it, and forty tests and two reviews did not
// find it. Whatever the server, the other person or the connection brings gets a line in captain_meets_test.dart or
// customer_meets_test.dart, over every place where it can come.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'customer_world.dart' show close, press, wait;
import 'pictures.dart';
import 'safety_world.dart' show pressHelp;

/// Somewhere in the app: the way there, then what a finger presses.
class Place<App> {
  const Place(this.go, {this.presses = const [], this.asksForHelp = false});
  final Future<App> Function(WidgetTester tester) go;
  final List<String> presses;
  final bool asksForHelp;
}

/// Something [comes] over each of these places, and what it [says] is seen there: not only drawn, but on top. In the
/// [quiet] ones it is not said, and that is meant so.
void meets<App>(
  String what,
  Map<String, Place<App>> places,
  void Function(App app) comes, {
  required String says,
  Set<String> quiet = const {},
  Duration after = const Duration(seconds: 2),
}) {
  // What is seen is the same by day and by night, and only the pictures need both.
  for (final setting in drawing ? Brightness.values : const [Brightness.light]) {
    testWidgets('by ${setting.name}, text × 1: $what', (tester) async {
      final hidden = <String>{};
      for (final MapEntry(key: name, value: place) in places.entries) {
        final app = await place.go(tester);
        // Before a sheet opens: it keeps the colour of its paper.
        tester.platformDispatcher.platformBrightnessTestValue = setting;
        await wait(tester, 600);
        for (final button in place.presses) {
          await press(tester, button);
        }
        if (place.asksForHelp) await pressHelp(tester);
        comes(app);
        for (var past = Duration.zero; past < after; past += const Duration(milliseconds: 100)) {
          await tester.pump(const Duration(milliseconds: 100));
        }
        expect(tester.takeException(), isNull, reason: name);
        await picture(tester, 'over $name');
        if (find.textContaining(says, findRichText: true).hitTestable().evaluate().isEmpty) hidden.add(name);
        await close(tester);
      }
      expect(hidden, quiet, reason: 'where «$says» is not seen');
    });
  }
}
