// The page of pieces is for us. What an app contains is what its `main.dart` leads to.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  Set<String> reachedFrom(String start) {
    final reached = <String>{};
    void follow(Uri file) {
      if (!reached.add(file.pathSegments.last)) return;
      final directives = RegExp(r"^(?:import|export|part) '([^':]+)'", multiLine: true);
      for (final match in directives.allMatches(File.fromUri(file).readAsStringSync())) {
        follow(file.resolve(match[1]!));
      }
    }

    follow(File(start).absolute.uri);
    return reached;
  }

  test('no app contains the page of pieces', () {
    final app = reachedFrom('lib/nawaina_mobile.dart');
    expect(app, containsAll(['app.dart', 'seat.dart', 'pull.dart']));
    expect(app, isNot(contains('page.dart')));
    expect(app, isNot(contains('examples.dart')));
    // The same way of looking finds it where it is.
    expect(reachedFrom('test/pieces/main.dart'), containsAll(['page.dart', 'examples.dart']));
  });
}
