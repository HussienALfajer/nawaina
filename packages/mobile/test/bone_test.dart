// What loads holds the places of what will come. A bone has no text, so it could be there without
// being seen, and nothing would be too small or too high.
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/app.dart';
import 'package:nawaina_mobile/src/bone.dart';
import 'package:nawaina_mobile/src/choices.dart';
import 'package:nawaina_mobile/src/rows.dart';

void main() {
  testWidgets('the grey shapes of what loads are seen', (tester) async {
    await tester.pumpWidget(
      NawainaLook(
        onGenerateTitle: (_) => '',
        home: const Column(children: [LoadingRows(count: 1), LoadingChoices(count: 1)]),
      ),
    );
    final shapes = find.descendant(of: find.byType(Bone), matching: find.byType(DecoratedBox));
    expect(shapes, findsNWidgets(4));
    for (final shape in shapes.evaluate()) {
      expect(shape.size!.width, greaterThan(100));
      expect(shape.size!.height, greaterThan(8));
    }
  });
}
