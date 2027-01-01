import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CustomerSuspension;

import '../arrive.dart';
import '../button.dart';
import '../cases/on_home.dart';
import '../penalties/on_home.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../safety/help.dart';
import '../theme.dart';
import 'phone.dart';
import 'pieces.dart';
import 'session.dart';
import 'turning.dart';

/// In the place of the first page: this customer cannot order, why, and how it ends (AC-4 of S-027).
class SuspendedPage extends StatelessWidget {
  const SuspendedPage({
    required this.session,
    required this.suspension,
    required this.hasBanner,
    required this.onHelp,
    required this.onCase,
    required this.onPenalty,
    required this.onPenalties,
    required this.onTeam,
    required this.onRides,
    required this.onDelete,
    super.key,
  });
  final CustomerSession session;
  final CustomerSuspension suspension;
  final bool hasBanner;
  final VoidCallback onHelp;
  final ValueChanged<String> onCase;
  final ValueChanged<String> onPenalty;
  final VoidCallback onPenalties;
  final VoidCallback onTeam;
  final VoidCallback onRides;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final phone = session.kept.home?.supportPhone;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
        hasBanner: hasBanner,
        children: [
          one(
            Semantics(
              liveRegion: true,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: LookSpace.tight,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [PageTitle(texts.weSuspendedYou), Say(texts.weSuspendedYouWhat)],
                    ),
                  ),
                  HelpButton(session, onPress: onHelp),
                ],
              ),
            ),
          ),
          one(
            PaperCard(
              child: MergeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: LookSpace.hair,
                  children: [
                    Text(texts.reasonOfTeam, style: LookType.small.copyWith(color: colours.soft)),
                    Text(suspension.reason, style: LookType.strong.copyWith(color: colours.ink)),
                  ],
                ),
              ),
            ),
          ),
          ...casesOnHome(context, session, onCase: onCase),
          ...penaltiesOnHome(context, session, onOne: onPenalty, onAll: onPenalties),
          one(Say(texts.howItComesBack)),
          one(Button(text: texts.writeToUs, onPress: onTeam)),
          if (phone != null)
            one(Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone)))),
          one(
            Group(
              children: [
                LineRow(icon: LookIcons.tickets, title: texts.myRidesReceipts, onPress: onRides),
                LineRow(icon: LookIcons.delete, title: texts.deleteAccount, onPress: onDelete),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
