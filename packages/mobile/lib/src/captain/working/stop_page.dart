import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show WorkSuspension;

import '../../arrive.dart';
import '../../button.dart';
import '../../cases/on_home.dart';
import '../../customer/phone.dart';
import '../../customer/pieces.dart';
import '../../customer/turning.dart';
import '../../field.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../notice.dart';
import '../../penalties/on_home.dart';
import '../../safety/help.dart';
import '../../syrian_time.dart';
import '../../theme.dart';
import '../joining/paper_now.dart';
import '../joining/paper_picture.dart';
import '../joining/papers.dart';
import '../session.dart';
import 'office.dart';
import 'pieces.dart';

/// In the place of the work: the account is suspended, why, and what the captain can do about it.
class StopPage extends StatelessWidget {
  const StopPage({
    required this.session,
    required this.suspension,
    required this.onPhotograph,
    required this.onAppeal,
    required this.onHelp,
    required this.onCase,
    required this.onPenalty,
    required this.onBalance,
    super.key,
  });
  final CaptainSession session;
  final WorkSuspension suspension;
  final ValueChanged<PaperKind> onPhotograph;
  final VoidCallback onAppeal;
  final VoidCallback onHelp;

  /// Who is suspended still answers what a customer asks.
  final ValueChanged<String> onCase;
  final ValueChanged<String> onPenalty;
  final VoidCallback onBalance;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final office = session.office;
    final appeal = suspension.appeal;
    final waits = appeal != null && appeal.answer == null;
    final phone = session.kept.home?.supportPhone;
    final kind = PaperKind.values.asNameMap()[suspension.paper?.toJson()];
    final newer = kind == null ? null : office.newerOf(kind)?.look;
    final paper = kind?.title(texts);
    final since = texts.dayAndTime(syrianDay(texts, suspension.at, session.now), syrianTime(suspension.at));
    // Somebody accepted the newer one. It brings nobody back by itself (CAP-20).
    final isGoodAgain = newer == PaperLook.missing && (office.ownPaper(kind!)?.daysLeft ?? -1) >= 0;
    // The camera leads back to the work faster than words, as long as nothing is on its way.
    final asksPaper = switch (newer) {
      PaperLook.sentBack || PaperLook.failed => true,
      PaperLook.missing || PaperLook.begun => !isGoodAgain,
      _ => false,
    };
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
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
                      children: [PageTitle(texts.suspended), Say(texts.suspendedWhat)],
                    ),
                  ),
                  HelpButton(session, onPress: onHelp),
                ],
              ),
            ),
          ),
          one(Notice(kind: NoticeKind.error, text: texts.reasonSince(since, suspension.reason))),
          ...casesOnHome(context, session, onCase: onCase),
          ...penaltiesOnHome(context, session, onOne: onPenalty, onAll: onBalance),
          if (waits) ...[
            one(
              Quote(
                from: texts.youWrote,
                words: appeal.words,
                isMine: true,
                more: appeal.hasPicture
                    ? Row(
                        spacing: LookSpace.tight,
                        children: [
                          const PaperPicture(PaperShape.paper),
                          Expanded(
                            child: Text(
                              texts.withPicture,
                              style: LookType.small.copyWith(color: coloursOf(context).soft),
                            ),
                          ),
                        ],
                      )
                    : null,
              ),
            ),
            LineComes(
              key: ValueKey(appeal.isWithOwner),
              child: appeal.isWithOwner
                  ? Notice(kind: NoticeKind.warning, text: texts.answerIsLate)
                  : Notice(
                      kind: NoticeKind.information,
                      text: texts.answeredBefore(
                        syrianDate(texts, appeal.answerBy),
                        syrianTime(appeal.answerBy),
                      ),
                    ),
            ),
          ],
          if (appeal?.answer case final answer?) one(Quote(from: texts.ourAnswer, words: answer)),
          if (paper != null)
            if (switch (newer) {
                  PaperLook.arrived => (NoticeKind.information, texts.newerThenBack(paper)),
                  PaperLook.sending => (NoticeKind.information, texts.newerSending(paper)),
                  PaperLook.waits => (NoticeKind.information, texts.newerWaits(paper)),
                  PaperLook.failed => (NoticeKind.warning, texts.newerFailed(paper)),
                  PaperLook.sentBack => (
                    NoticeKind.warning,
                    texts.needAnotherBecause(office.newerOf(kind!)?.reason ?? ''),
                  ),
                  _ when isGoodAgain => (NoticeKind.success, texts.newerIsGood(paper)),
                  // The reason may not say which one.
                  _ when asksPaper => (NoticeKind.warning, texts.paperHasEnded(paper)),
                  _ => null,
                }
                case (final how, final text)?)
              LineComes(
                key: ValueKey((newer, isGoodAgain)),
                child: Notice(kind: how, text: text),
              ),
          if (asksPaper)
            one(
              Button(
                text: newer == PaperLook.failed ? texts.sendItAgain : texts.photographNewer,
                onPress: () => newer == PaperLook.failed ? office.sendAgain() : onPhotograph(kind!),
              ),
            ),
          if (!waits)
            one(
              Button(
                text: appeal == null ? texts.appeal : texts.appealAgain,
                kind: asksPaper ? ButtonKind.secondary : ButtonKind.main,
                onPress: onAppeal,
              ),
            ),
          if (phone != null)
            one(Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone)))),
        ],
      ),
    );
  }
}

/// The captain's side of it, in their own words. What was written stays until it was sent.
class AppealPage extends StatefulWidget {
  const AppealPage({
    required this.office,
    required this.reason,
    required this.onBack,
    required this.onPicture,
    required this.onSent,
    super.key,
  });
  final Office office;
  final String reason;
  final VoidCallback onBack;
  final VoidCallback onPicture;
  final VoidCallback onSent;

  @override
  State<AppealPage> createState() => _AppealPageState();
}

class _AppealPageState extends State<AppealPage> {
  late final _words = TextEditingController(text: widget.office.words)..addListener(_onWords);

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  void _onWords() => setState(() => widget.office.words = _words.text);

  Future<void> _send() async {
    FocusManager.instance.primaryFocus?.unfocus();
    if (await widget.office.appeal() && mounted) widget.onSent();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final office = widget.office;
    // Also while something else is on its way: only one goes at a time.
    final isBusy = office.pressed != null;
    final hasWords = _words.text.trim().characters.length >= 4;
    final hasPicture = office.picture != null;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.yourAppeal, onBack: widget.onBack),
        foot: [
          Button(
            text: texts.sendAppeal,
            busy: isBusy,
            missing: hasWords ? null : texts.whatHappenedFirst,
            offline: hasWords && office.isOffline,
            onPress: () => unawaited(_send()),
          ),
        ],
        children: [
          one(Quote(from: texts.whySuspended, words: widget.reason)),
          one(
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: LookSpace.tight,
              children: [
                ExcludeSemantics(
                  child: Text(texts.whatHappened, style: LookType.label.copyWith(color: colours.ink)),
                ),
                LongField(
                  label: texts.whatHappened,
                  controller: _words,
                  example: texts.writeAsYouSpeak,
                  isLocked: isBusy,
                ),
              ],
            ),
          ),
          one(
            Group(
              children: [
                LineRow(
                  icon: hasPicture ? LookIcons.document : LookIcons.camera,
                  title: hasPicture ? texts.onePicture : texts.addPicture,
                  text: hasPicture ? texts.pressToRemove : texts.addPictureWhy,
                  end: hasPicture ? LookIcon(LookIcons.erase, colour: colours.ink) : null,
                  onPress: isBusy
                      ? null
                      : hasPicture
                      ? () => office.addPicture(null)
                      : widget.onPicture,
                ),
              ],
            ),
          ),
          if (OfficeSays.isShown(office)) OfficeSays(office),
        ],
      ),
    );
  }
}
