import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_mobile/src/floating_bar.dart';
import 'package:nawaina_mobile/src/generated/look.dart';
import 'package:nawaina_mobile/src/l10n/texts.dart';

void main() {
  testWidgets('a bar that is away is not seen behind the three buttons of the phone', (tester) async {
    const buttons = 48.0;
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = const Size(360, 780)
      ..viewPadding = const FakeViewPadding(bottom: buttons)
      ..padding = const FakeViewPadding(bottom: buttons);
    addTearDown(tester.view.reset);

    Future<double> top({required bool isShown}) async {
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: Texts.localizationsDelegates,
          supportedLocales: Texts.supportedLocales,
          home: Stack(
            children: [
              PositionedDirectional(
                start: 14,
                end: 14,
                bottom: 14 + buttons,
                child: FloatingBar(
                  tabs: [
                    (word: 'a', icon: LookIcons.home),
                    (word: 'b', icon: LookIcons.time),
                    (word: 'c', icon: LookIcons.messages),
                    (word: 'd', icon: LookIcons.account),
                  ],
                  chosen: 0,
                  onChoose: (_) {},
                  isShown: isShown,
                ),
              ),
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();
      return tester
          .getTopLeft(find.descendant(of: find.byType(FloatingBar), matching: find.byType(LayoutBuilder)))
          .dy;
    }

    expect(await top(isShown: true), lessThan(780 - buttons));
    expect(await top(isShown: false), greaterThan(780));
  });
}
