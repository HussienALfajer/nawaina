import 'dart:async';

import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart';

import '../../api.dart';
import '../../arrive.dart';
import '../../button.dart';
import '../../customer/cars.dart';
import '../../customer/phone.dart';
import '../../customer/pieces.dart';
import '../../customer/ride.dart' show CarType;
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../noon.dart';
import '../../notice.dart';
import '../../syrian_time.dart';
import '../../theme.dart';
import 'joining_session.dart';
import 'paper_now.dart';
import 'pieces.dart';
import 'step_path.dart';

/// Where the application stands, and what the person has to do for it, if anything.
class StatusPage extends StatelessWidget {
  const StatusPage({
    required this.session,
    required this.onBack,
    required this.onPaper,
    required this.onPapers,
    required this.onMove,
    required this.onWithdraw,
    super.key,
  });
  final JoiningSession session;
  final VoidCallback onBack;
  final ValueChanged<PaperNow> onPaper;
  final VoidCallback onPapers;
  final VoidCallback onMove;
  final VoidCallback onWithdraw;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final joining = session.joining!;
    final papers = session.papers;
    // One that was sent back keeps its card until the new picture has arrived.
    final back = papers.where((one) => one.look == PaperLook.sentBack || one.isUnderway).toList();
    final asks = back.any((one) => one.look == PaperLook.sentBack || one.look == PaperLook.failed);
    final missing = papers.where((one) => !one.isReady && !back.contains(one)).length;
    final brings = papers.any((one) => one.look == PaperLook.toBring);
    final isAccepted = papers.every((one) => one.look == PaperLook.accepted || one.look == PaperLook.toBring);
    final at = !isAccepted ? 1 : (joining.isMet ? 3 : 2);
    // It stands also while a paper has to be photographed again: the office expects them all the same.
    final interview = joining.isMet ? null : joining.interview;
    final phone = session.shelf.home?.supportPhone;
    final place = joining.officeAddress;
    final (title, text) = asks
        ? (texts.needAnotherPicture, texts.needAnotherPictureWhat)
        : missing > 0
        ? (texts.waitForPapers, texts.waitForPapersWhat)
        : at == 1
        ? (texts.weReview, texts.weReviewWhat)
        : at == 3 && brings
        ? (texts.recordLeft, texts.recordLeftWhat)
        : at == 3
        ? (texts.oneStepLeft, texts.oneStepLeftWhat)
        : interview == null
        ? (texts.papersAccepted, texts.papersAcceptedWhat)
        : (texts.weMeet, brings ? texts.weMeetWhatRecord : texts.weMeetWhat);
    // Large letters need the whole height, and then the buttons follow the text.
    final isLarge = hasLargeText(context);
    final foot = [
      if (interview != null)
        Button(text: texts.timeDoesNotFit, kind: ButtonKind.secondary, onPress: onMove)
      else if (phone != null)
        Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
    ];
    final withdraws = RedAction(texts.withdrawApplication, onPress: onWithdraw);
    // On a low phone it would hide the way of the application.
    final scrolls = isLarge || isLowScreen(context);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.yourApplication, onBack: onBack),
        foot: [if (!isLarge) ...foot, if (!scrolls) withdraws],
        children: [
          one(
            LineComes(
              key: ValueKey(title),
              child: Semantics(
                liveRegion: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [PageTitle(title), Say(text)],
                ),
              ),
            ),
          ),
          if (session.hasChanged)
            LineComes(
              child: Notice(kind: NoticeKind.information, text: texts.changedMeanwhile),
            ),
          if (session.refused case final kind?)
            LineComes(
              child: Notice(kind: NoticeKind.warning, text: texts.pictureNotTaken(kind.title(texts))),
            ),
          for (final paper in back) one(_SentBack(paper, onPress: () => onPaper(paper))),
          if (interview != null) one(_Meeting(interview, place: place)),
          if (interview?.note case final note?)
            one(Notice(kind: NoticeKind.warning, text: texts.beforeMeeting(note))),
          if (missing > 0)
            one(Button(text: texts.papersLeftPhotograph(texts.papersLeft(missing)), onPress: onPapers)),
          if (at == 1 && back.isEmpty && missing == 0)
            one(
              PaperCard(
                padding: const EdgeInsets.symmetric(vertical: LookSpace.tight, horizontal: LookSpace.near),
                child: Center(child: Waiting(texts.allArrived)),
              ),
            ),
          one(
            StepPath(at: at, isLeft: at == 3 && brings ? 1 : null, [
              (
                texts.pathArrived,
                joining.sentAt == null
                    ? null
                    : '${syrianDay(texts, joining.sentAt!, clock.now())} ${syrianTime(joining.sentAt!)}',
              ),
              (
                texts.pathPapers,
                isAccepted
                    ? (brings ? texts.pathPapersBring : texts.pathPapersAccepted)
                    : missing > 0
                    ? texts.papersLeft(missing)
                    : asks
                    ? texts.pathPapersPicture
                    : texts.pathPapersReview,
              ),
              (texts.pathMeet, texts.pathMeetWhat),
              (texts.stepBegin, null),
            ]),
          ),
          if (isLarge) ...foot,
          if (scrolls) withdraws,
        ],
      ),
    );
  }
}

/// Why a paper came back, and the way to the camera.
class _SentBack extends StatelessWidget {
  const _SentBack(this.paper, {required this.onPress});
  final PaperNow paper;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final title = paper.kind.title(texts);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.close,
      children: [
        Notice(
          kind: paper.look == PaperLook.waits ? NoticeKind.information : NoticeKind.warning,
          text: switch (paper.look) {
            PaperLook.waits => '$title. ${texts.paperWaits}.',
            PaperLook.failed => '$title. ${texts.paperFailed}.',
            _ => '$title. ${paper.reason ?? ''}'.trim(),
          },
        ),
        switch (paper.look) {
          PaperLook.sentBack => Button(text: texts.photographAgain, onPress: onPress),
          PaperLook.failed => Button(text: texts.sendItAgain, onPress: onPress),
          PaperLook.sending => ConstrainedBox(
            constraints: const BoxConstraints(minHeight: LookSize.button),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              spacing: LookSpace.close,
              children: [
                const FillingNoon(),
                Flexible(
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      texts.paperSending,
                      style: LookType.strong.copyWith(color: coloursOf(context).ink),
                    ),
                  ),
                ),
              ],
            ),
          ),
          _ => const SizedBox(),
        },
      ],
    );
  }
}

/// The day of the interview. The hour is the one in Syria, whatever the phone is set to.
class _Meeting extends StatelessWidget {
  const _Meeting(this.interview, {required this.place});
  final JoiningInterview interview;
  final String? place;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final words = LookColours.day.onBrand;
    final large = LookType.cardTitle.copyWith(color: words);
    final text = LookType.text.copyWith(color: words);
    return LineComes(
      key: ValueKey(interview.at),
      child: MergeSemantics(
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 20),
          decoration: BoxDecoration(
            color: LookColours.day.brand,
            borderRadius: const BorderRadius.all(LookCorner.turn),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.hair,
            children: [
              Text(texts.yourMeeting, style: text),
              Text(syrianDate(texts, interview.at), style: large),
              Text(texts.atHour(syrianTime(interview.at)), style: large),
              if (place case final place?)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: LookSpace.tight,
                  children: [
                    LookIcon(LookIcons.place, colour: words),
                    Expanded(child: Text('${texts.officeOfNawaina}${texts.comma}$place', style: text)),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The application was not accepted, with the words of whoever decided.
class RejectedPage extends StatelessWidget {
  const RejectedPage({
    required this.session,
    required this.onBack,
    required this.onAgain,
    required this.onDelete,
    super.key,
  });
  final JoiningSession session;
  final VoidCallback onBack;
  final VoidCallback onAgain;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final joining = session.joining!;
    final phone = session.shelf.home?.supportPhone;
    final isLarge = hasLargeText(context);
    final foot = [
      Button(
        text: texts.applyAgain,
        offline: session.isOffline,
        busy: session.pressed == 'again',
        onPress: onAgain,
      ),
      if (phone != null)
        Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
      RedAction(texts.deletePapersNow, onPress: onDelete),
    ];
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.yourApplication, onBack: onBack),
        foot: [if (!isLarge) ...foot],
        children: [
          one(PageTitle(texts.rejected)),
          if (joining.reason case final reason?)
            one(
              PaperCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: LookSpace.hair,
                  children: [
                    Text(texts.reviewerWrote, style: LookType.small.copyWith(color: colours.soft)),
                    Text(reason, style: LookType.strong.copyWith(color: colours.ink)),
                  ],
                ),
              ),
            ),
          one(Say(texts.rejectedWhat(joining.rejectedKeptDays))),
          if (session.hasChanged)
            LineComes(
              child: Notice(kind: NoticeKind.information, text: texts.changedMeanwhile),
            ),
          if (session.failure case final failed? when !session.isOffline)
            LineComes(
              child: Notice(kind: NoticeKind.error, text: failureText(texts, failed)),
            ),
          one(Text(texts.againAgrees, style: LookType.small.copyWith(color: colours.soft))),
          if (isLarge) ...foot,
        ],
      ),
    );
  }
}

/// The welcome: the car drives in, and the work can begin.
class HelloPage extends StatelessWidget {
  const HelloPage({required this.firstName, required this.type, required this.onBegin, super.key});
  final String firstName;
  final CarType type;
  final VoidCallback onBegin;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = LookColours.day;
    final phone = MediaQuery.paddingOf(context);
    return AnnotatedRegion(
      value: systemBarsOf(context).copyWith(
        statusBarIconBrightness: Brightness.dark,
        statusBarBrightness: Brightness.light,
        systemNavigationBarColor: colours.brand,
        systemNavigationBarIconBrightness: Brightness.dark,
      ),
      child: ColoredBox(
        color: colours.brand,
        child: Column(
          children: [
            Expanded(
              child: LayoutBuilder(
                builder: (context, space) => SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SizedBox(
                        // With large words the car makes room for them.
                        height: phone.top + space.maxHeight * (hasLargeText(context) ? .34 : .5),
                        child: ExcludeSemantics(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              Flexible(
                                child: _DrivesIn(
                                  child: FittedBox(
                                    fit: BoxFit.scaleDown,
                                    alignment: Alignment.bottomCenter,
                                    child: CarSide(type, width: 240),
                                  ),
                                ),
                              ),
                              Container(height: 4, color: colours.onBrand),
                            ],
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(22, 18, 22, LookSpace.close),
                        child: Arriving(
                          after: waitOf(context),
                          builder: (context, one) => Column(
                            spacing: LookSpace.tight,
                            children: [
                              one(
                                Semantics(
                                  header: true,
                                  liveRegion: true,
                                  child: Text(
                                    texts.helloCaptainNow(firstName),
                                    textAlign: TextAlign.center,
                                    style: LookType.screenTitle.copyWith(color: colours.onBrand),
                                  ),
                                ),
                              ),
                              one(
                                Text(
                                  texts.accountIsReady,
                                  textAlign: TextAlign.center,
                                  style: LookType.text.copyWith(color: colours.onBrand),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(22, 10, 22, 14 + phone.bottom),
              child: Button(text: texts.letsBegin, kind: ButtonKind.onBrand, onPress: onBegin),
            ),
          ],
        ),
      ),
    );
  }
}

class _DrivesIn extends StatelessWidget {
  const _DrivesIn({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: 1.0, end: 0.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.carArrives,
    curve: const Interval(.26, 1, curve: Cubic(.15, .8, .3, 1)),
    builder: (context, left, child) =>
        Transform.translate(offset: Offset(left * MediaQuery.sizeOf(context).width, 0), child: child),
    child: child,
  );
}
