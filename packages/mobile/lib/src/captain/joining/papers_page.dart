import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Joining;

import '../../api.dart';
import '../../arrive.dart';
import '../../button.dart';
import '../../customer/pieces.dart';
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../noon.dart';
import '../../notice.dart';
import '../../press_motion.dart' show comes;
import '../../pressable.dart';
import '../../sign_in/countries_sheet.dart' show Tick;
import '../../theme.dart';
import 'joining_session.dart';
import 'paper_picture.dart';
import 'pieces.dart';

/// The papers one below the other, and one button that always leads to the next of them.
class PapersPage extends StatelessWidget {
  const PapersPage({
    required this.session,
    required this.onBack,
    required this.onPaper,
    required this.onNext,
    required this.onSend,
    required this.onDelete,
    super.key,
  });
  final JoiningSession session;
  final VoidCallback onBack;

  /// A row was pressed.
  final ValueChanged<PaperNow> onPaper;
  final ValueChanged<PaperNow> onNext;
  final VoidCallback onSend;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final papers = session.papers;
    final done = papers.where((one) => one.isReady).length;
    final next = session.next;
    final isAll = next == null;
    final isSent = session.isSent;
    Widget group(String title, {required bool isOfCar}) => Group(
      title: title,
      children: [
        for (final paper in papers)
          if (paper.kind.isOfCar == isOfCar)
            _PaperRow(
              paper,
              says: _saysOf(texts, paper, session.joining!),
              // Once the application is sent, what is there is looked at and stays as it is.
              onPress: isSent && const {PaperLook.arrived, PaperLook.waits}.contains(paper.look)
                  ? null
                  : () => onPaper(paper),
            ),
      ],
    );
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.yourPapers, onBack: onBack),
        foot: [
          if (session.failure case final failed? when isAll && !session.isOffline)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: failureText(texts, failed)),
            ),
          if (next != null)
            Button(
              text: next.look == PaperLook.failed
                  ? texts.sendItAgain
                  : (done == 0 ? texts.firstPaper : texts.nextPaper)(next.kind.title(texts)),
              onPress: () => onNext(next),
            )
          else
            Button(
              text: isSent ? texts.sendPapers : texts.sendApplication,
              offline: session.isOffline,
              // The last picture is still on its way.
              busy: session.pressed == 'send' || !session.isAllThere,
              onPress: onSend,
            ),
        ],
        children: [
          ThreeSteps(isAll ? 3 : 2),
          one(
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  liveRegion: true,
                  child: PageTitle(
                    isAll
                        ? texts.allPapersReady
                        : done > 0
                        ? texts.photographedOf(done, papers.length)
                        : texts.photographPapers(papers.length),
                  ),
                ),
                Say(isSent ? texts.papersKeptSent : texts.papersKept(session.joining!.draftKeptDays)),
              ],
            ),
          ),
          if (session.refused case final kind?)
            LineComes(
              child: Notice(kind: NoticeKind.warning, text: texts.pictureNotTaken(kind.title(texts))),
            ),
          if (session.hasChanged)
            LineComes(
              child: Notice(kind: NoticeKind.information, text: texts.changedMeanwhile),
            ),
          one(group(texts.yourPapers, isOfCar: false)),
          one(group(texts.papersOfCar, isOfCar: true)),
          one(
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: LookSpace.tight,
              children: [
                LookIcon(LookIcons.information, colour: coloursOf(context).soft),
                Expanded(
                  child: Text(
                    texts.whoSeesPapers,
                    style: LookType.small.copyWith(color: coloursOf(context).soft),
                  ),
                ),
              ],
            ),
          ),
          one(RedAction(isSent ? texts.withdrawApplication : texts.deleteApplication, onPress: onDelete)),
        ],
      ),
    );
  }
}

/// What the row says below the name of the paper.
String _saysOf(Texts texts, PaperNow paper, Joining joining) => switch (paper.look) {
  PaperLook.missing => paper.kind.hint(texts, recordMonths: joining.criminalRecordMonths),
  PaperLook.begun => texts.paperLacks(paper.kind.parts(texts)[paper.lacks.first - 1]),
  PaperLook.sending => texts.paperSending,
  PaperLook.waits => texts.paperWaits,
  PaperLook.failed => texts.paperFailed,
  PaperLook.arrived => texts.paperArrived,
  PaperLook.accepted => texts.paperAccepted,
  PaperLook.sentBack => paper.reason ?? texts.needAnotherPicture,
  PaperLook.toBring => texts.paperToBring,
};

class _PaperRow extends StatelessWidget {
  const _PaperRow(this.paper, {required this.says, required this.onPress});
  final PaperNow paper;
  final String says;
  final VoidCallback? onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final title = paper.kind.title(texts);
    final isHere = switch (paper.look) {
      PaperLook.missing || PaperLook.begun || PaperLook.toBring || PaperLook.sentBack => false,
      _ => true,
    };
    Widget mark(LookShape icon, Color colour) => Pops(child: LookIcon(icon, colour: colour, line: 2.5));
    return Pressable(
      label: '$title${texts.comma}$says',
      // Its own picture is on the way, and nobody can say yet whether it is there. An accepted one stands.
      onPress: paper.look == PaperLook.sending || paper.look == PaperLook.accepted ? null : onPress,
      isWide: true,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.row),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 9),
        child: Row(
          spacing: LookSpace.close,
          children: [
            if (isHere)
              Pops(child: PaperPicture(paper.kind.shape))
            else
              Container(
                width: 42,
                height: 42,
                alignment: Alignment.center,
                margin: const EdgeInsets.symmetric(horizontal: 1),
                decoration: BoxDecoration(
                  color: colours.ground,
                  borderRadius: const BorderRadius.all(LookCorner.tile),
                ),
                child: LookIcon(paper.kind.icon, colour: colours.ink),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(
                    says,
                    style: LookType.small.copyWith(
                      color: paper.look == PaperLook.failed || paper.look == PaperLook.sentBack
                          ? colours.bad
                          : colours.soft,
                    ),
                  ),
                ],
              ),
            ),
            KeyedSubtree(
              key: ValueKey(paper.look),
              child: switch (paper.look) {
                PaperLook.sending => const SizedBox.square(
                  dimension: 34,
                  child: Center(child: FillingNoon()),
                ),
                PaperLook.waits => mark(LookIcons.offline, colours.warn),
                PaperLook.failed => mark(LookIcons.warning, colours.bad),
                PaperLook.arrived || PaperLook.accepted => mark(LookIcons.check, colours.good),
                PaperLook.toBring => mark(LookIcons.time, colours.warn),
                _ => const Onward(),
              },
            ),
          ],
        ),
      ),
    );
  }
}

/// The law asks for a consent of its own before anybody keeps this paper (LAW-7).
class ConsentPage extends StatefulWidget {
  const ConsentPage({
    required this.hasAgreed,
    required this.onBack,
    required this.onAgree,
    required this.onBring,
    super.key,
  });

  /// Ticked by the person before, and not taken back since.
  final bool hasAgreed;
  final VoidCallback onBack;
  final VoidCallback onAgree;
  final VoidCallback onBring;

  @override
  State<ConsentPage> createState() => _ConsentPageState();
}

class _ConsentPageState extends State<ConsentPage> {
  late bool _agrees = widget.hasAgreed;
  final _choice = GlobalKey();

  /// Whoever presses too early is shown what has to be ticked.
  void _showChoice() => unawaited(
    Scrollable.ensureVisible(
      _choice.currentContext!,
      alignment: 1,
      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
      curve: comes,
    ),
  );

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.choice);
    // Large letters and low phones leave what has to be ticked no room beside two buttons.
    final isTight = hasLargeText(context) || isLowScreen(context);
    final bring = Button(text: texts.bringItInstead, kind: ButtonKind.quiet, onPress: widget.onBring);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.beforeRecord, onBack: widget.onBack),
        foot: [
          Button(
            text: texts.agreeAndPhotograph,
            missing: _agrees ? null : texts.agreeFirst,
            onMissing: _showChoice,
            onPress: widget.onAgree,
          ),
          if (!isTight) bring,
        ],
        children: [
          one(
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [PageTitle(texts.criminalRecord), Say(texts.recordIsPrivate)],
            ),
          ),
          one(
            PaperCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.close,
                children: [
                  for (final (question, answer) in [
                    (texts.recordWhy, texts.recordWhyAnswer),
                    (texts.recordWho, texts.recordWhoAnswer),
                    (texts.recordHowLong, texts.recordHowLongAnswer),
                  ])
                    MergeSemantics(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        spacing: 2,
                        children: [
                          Text(question, style: LookType.strong.copyWith(color: colours.ink)),
                          Text(answer, style: LookType.text.copyWith(color: colours.ink)),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ),
          one(
            Pressable(
              key: _choice,
              label: texts.recordConsent,
              isTicked: _agrees,
              isWide: true,
              corners: corners,
              onPress: () => setState(() => _agrees = !_agrees),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 14, horizontal: LookSpace.near),
                decoration: BoxDecoration(color: colours.card, borderRadius: corners),
                foregroundDecoration: BoxDecoration(
                  borderRadius: corners,
                  border: Border.all(color: _agrees ? colours.ink : Colors.transparent, width: 2.5),
                ),
                child: Row(
                  spacing: LookSpace.close,
                  children: [
                    Expanded(
                      child: Text(texts.recordConsent, style: LookType.strong.copyWith(color: colours.ink)),
                    ),
                    Stack(
                      children: [
                        Container(
                          width: LookSize.tick,
                          height: LookSize.tick,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(color: colours.edge, width: 2),
                          ),
                        ),
                        Tick(isShown: _agrees),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (isTight) one(bring),
        ],
      ),
    );
  }
}
