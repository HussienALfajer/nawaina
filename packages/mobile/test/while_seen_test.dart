import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/while_seen.dart';

void main() {
  testWidgets('what moves goes on when something above it becomes shorter', (tester) async {
    Future<bool> isMoving(double above) async {
      late bool moves;
      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.rtl,
          child: SingleChildScrollView(
            child: Column(
              children: [
                SizedBox(height: above),
                const _Kept(),
              ],
            ),
          ),
        ),
      );
      await tester.pump();
      moves = TickerMode.valuesOf(tester.element(find.byKey(const ValueKey('it')))).enabled;
      return moves;
    }

    expect(await isMoving(5000), isFalse);
    expect(await isMoving(10), isTrue);
  });
}

/// `const`, so that nothing around it tells it to look again.
class _Kept extends StatelessWidget {
  const _Kept();

  @override
  Widget build(BuildContext context) =>
      const WhileSeen(child: SizedBox(key: ValueKey('it'), width: 10, height: 10));
}
