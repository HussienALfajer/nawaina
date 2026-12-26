import 'package:material_ui/material_ui.dart';

import 'api.dart' show ltr;
import 'app.dart';
import 'arrive.dart';
import 'button.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'number.dart';
import 'sheet.dart';
import 'signed_in.dart';
import 'theme.dart';

/// Who is signed in, and the way out. The map of S-014 and the profile of S-013 take its place.
class Home extends StatelessWidget {
  const Home({
    required this.app,
    required this.person,
    required this.after,
    required this.onSignOut,
    super.key,
  });

  final MobileApp app;
  final SignedIn person;

  /// How long its contents wait, while the city still covers them.
  final Duration after;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    return Scaffold(
      backgroundColor: colours.ground,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, space) => SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: space.maxHeight - 40),
              child: Arriving(
                after: after,
                builder: (context, one) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: LookSpace.near,
                  children: [
                    one(
                      Semantics(
                        header: true,
                        child: Text(texts.myAccount, style: LookType.pageTitle.copyWith(color: colours.ink)),
                      ),
                    ),
                    one(_Person(person)),
                    one(
                      Text(
                        app == MobileApp.captain ? texts.soonOrdersCaptain : texts.soonOrders,
                        style: LookType.text.copyWith(color: colours.soft),
                      ),
                    ),
                    one(
                      Button(
                        text: texts.signOut,
                        // The red one is in the sheet that asks.
                        kind: ButtonKind.secondary,
                        onPress: () => _ask(context, texts),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _ask(BuildContext context, Texts texts) async {
    final leaves = await showSheet<bool>(
      context,
      title: texts.signOutQuestion,
      children: (context) => [
        Text(
          app == MobileApp.captain ? texts.signOutWhatCaptain : texts.signOutWhat,
          style: LookType.text.copyWith(color: coloursOf(context).soft),
        ),
        Button(text: texts.signOut, kind: ButtonKind.danger, onPress: () => Navigator.of(context).pop(true)),
        Button(text: texts.stayHere, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop(false)),
      ],
    );
    if (leaves ?? false) onSignOut();
  }
}

class _Person extends StatelessWidget {
  const _Person(this.person);
  final SignedIn person;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return MergeSemantics(
      child: Container(
        padding: const EdgeInsets.all(LookSpace.near),
        decoration: BoxDecoration(color: colours.card, borderRadius: const BorderRadius.all(LookCorner.card)),
        child: Row(
          spacing: 14,
          children: [
            ExcludeSemantics(
              // The size of a picture of the person, which comes later.
              child: MediaQuery.withNoTextScaling(
                child: Container(
                  width: 72,
                  height: 72,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: colours.brand),
                  child: Text(
                    person.firstName.characters.firstOrNull ?? '',
                    style: LookType.screenTitle.copyWith(color: colours.onBrand),
                  ),
                ),
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(person.name, style: LookType.strong.copyWith(color: colours.ink)),
                  // On one line, however large the text is: a number that is cut in two is hard to check.
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      ltr(shownNumber(person.number)),
                      style: LookType.small.copyWith(color: colours.soft),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
