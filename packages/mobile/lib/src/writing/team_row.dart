import 'package:material_ui/material_ui.dart';

import '../customer/pieces.dart';
import '../floating_bar.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../theme.dart';
import 'writing.dart';

/// The way to the conversation with the team, and whether an answer lies there.
class TeamRow extends StatelessWidget {
  const TeamRow(this.who, {required this.onOpen, super.key});
  final WhoWrites who;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final hasNews = who.writing.team.hasNews;
    return LineRow(
      icon: LookIcons.messages,
      isAlone: true,
      title: texts.writeToTeam,
      text: hasNews ? texts.teamAnswered : texts.teamAnswersHere,
      end: hasNews
          ? NewsDot(isShown: true, child: LookIcon(LookIcons.messages, colour: coloursOf(context).ink))
          : null,
      onPress: onOpen,
    );
  }
}
