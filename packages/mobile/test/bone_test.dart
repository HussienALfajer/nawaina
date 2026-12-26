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
        home: const Column(
          children: [LoadingRows(count: 1, hasEnd: true), LoadingChoices(count: 1, hasPrice: true)],
        ),
      ),
    );
    final shapes = find.descendant(of: find.byType(Bone), matching: find.byType(DecoratedBox));
    expect(shapes, findsNWidgets(6));
    for (final shape in shapes.evaluate()) {
      expect(shape.size!.width, greaterThan(60));
      expect(shape.size!.height, greaterThan(8));
    }
  });

  for (final size in [1.0, 1.15, 1.3]) {
    testWidgets('rows without an end and cards without a price are as high while they load, text × $size', (
      tester,
    ) async {
      tester.view
        ..physicalSize = const Size(360, 2000)
        ..devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = size;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearAllTestValues);
      Future<double> height(Widget what) async {
        await tester.pumpWidget(
          NawainaLook(
            key: UniqueKey(),
            onGenerateTitle: (_) => '',
            home: Column(
              children: [KeyedSubtree(key: const ValueKey('it'), child: what)],
            ),
          ),
        );
        return tester.getSize(find.byKey(const ValueKey('it'))).height;
      }

      expect(
        await height(const LoadingRows(count: 1, hasEnd: false)),
        await height(
          RowList(
            children: [ListRow(place: 'bus_station', title: 'كراج', text: 'محفوظ', onPress: () {})],
          ),
        ),
      );
      expect(
        await height(const LoadingChoices(count: 1, hasPrice: false)),
        await height(
          Choices(
            chosen: 0,
            onChoose: (_) {},
            choices: const [Choice(value: 0, title: 'نقدًا', text: 'للكابتن')],
          ),
        ),
      );
    });
  }
}
