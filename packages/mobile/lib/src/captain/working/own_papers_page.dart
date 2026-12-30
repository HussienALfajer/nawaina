import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../arrive.dart';
import '../../button.dart';
import '../../customer/pieces.dart';
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../noon.dart';
import '../../notice.dart';
import '../../rows.dart';
import '../../sheet.dart';
import '../../syrian_time.dart';
import '../../theme.dart';
import '../joining/paper_now.dart';
import '../joining/papers.dart';
import '../session.dart';
import 'office.dart';
import 'pieces.dart';

/// The papers that end, each with its day. Their pictures never stand on a phone.
class OwnPapersPage extends StatelessWidget {
  const OwnPapersPage({required this.session, required this.onBack, required this.onPhotograph, super.key});
  final CaptainSession session;
  final VoidCallback onBack;
  final ValueChanged<PaperKind> onPhotograph;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final office = session.office;
    final papers = office.papers;
    final asked = papers.where((one) => one.asks).toList()
      ..sort((a, b) => (a.daysLeft ?? 0).compareTo(b.daysLeft ?? 0));
    final next = asked.firstOrNull;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.myPapers, onBack: onBack),
        foot: [
          if (next != null)
            next.newer.look == PaperLook.failed
                ? Button(text: texts.sendItAgain, onPress: office.sendAgain)
                : Button(
                    text: texts.photographNewerOf(next.kind.title(texts)),
                    onPress: () => onPhotograph(next.kind),
                  ),
        ],
        children: [
          one(Say(texts.myPapersWhat)),
          if (office.refused case final kind?)
            LineComes(
              child: Notice(kind: NoticeKind.warning, text: texts.pictureNotTaken(kind.title(texts))),
            ),
          if (office.about == null)
            session.isOffline
                ? PaperCard(
                    child: Nothing(
                      picture: Nothing.icon(context, LookIcons.offline),
                      title: texts.pageDidNotOpen,
                      text: texts.pageNeedsInternet,
                    ),
                  )
                : const LoadingRows(count: 3, hasEnd: false)
          else if (papers.isEmpty)
            one(Notice(kind: NoticeKind.information, text: texts.noPapersHere))
          else
            one(Group(children: [for (final paper in papers) _row(context, paper)])),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, OwnPaperNow paper) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final days = paper.daysLeft;
    final date = paper.date;
    final look = paper.newer.look;
    final (says, isBad) = switch (look) {
      PaperLook.arrived => (texts.newerReviewed, false),
      PaperLook.sending => (texts.paperSending, false),
      PaperLook.waits => (texts.paperWaits, false),
      PaperLook.failed => (texts.paperFailed, true),
      PaperLook.sentBack => (texts.needAnotherBecause(paper.newer.reason ?? ''), true),
      _ when days == null => (texts.paperNotThere, false),
      _ when paper.isWarned || days < 0 || date == null => (whenOf(texts, days), days < 0),
      _ => (texts.endsOn(printedDate(texts, date)), false),
    };
    return LineRow(
      icon: LookIcons.document,
      title: paper.kind.title(texts),
      text: says,
      isBad: isBad,
      end: switch (look) {
        PaperLook.arrived => LookIcon(LookIcons.time, colour: colours.warn, line: 2.5),
        PaperLook.waits => LookIcon(LookIcons.offline, colour: colours.warn, line: 2.5),
        PaperLook.sending => const SizedBox.square(dimension: 34, child: Center(child: FillingNoon())),
        _ => null,
      },
      onPress: switch (look) {
        PaperLook.arrived || PaperLook.waits || PaperLook.sending => null,
        PaperLook.failed => session.office.sendAgain,
        _ => () => unawaited(_open(context, paper)),
      },
    );
  }

  Future<void> _open(BuildContext context, OwnPaperNow paper) async {
    final texts = Texts.of(context);
    final date = paper.date;
    final sends = await showSheet<bool>(
      context,
      title: paper.kind.title(texts),
      children: (context) => [
        if (date != null)
          PaperCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: LookSpace.tight,
              children: [
                NameAndValue(texts.paperEndsAt, printedDate(texts, date)),
                NameAndValue(texts.reviewedBy, texts.teamOfNawaina),
              ],
            ),
          ),
        if (paper.newer.look == PaperLook.sentBack)
          Notice(kind: NoticeKind.warning, text: texts.needAnotherBecause(paper.newer.reason ?? '')),
        Say(texts.newerIfYouHave),
        Button(
          text: texts.sendNewer,
          kind: ButtonKind.secondary,
          onPress: () => Navigator.of(context).pop(true),
        ),
        Button(text: texts.close, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop(false)),
      ],
    );
    if ((sends ?? false) && context.mounted) onPhotograph(paper.kind);
  }
}
