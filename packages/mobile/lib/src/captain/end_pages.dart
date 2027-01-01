import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart' show ltr;
import '../arrive.dart';
import '../button.dart';
import '../cases/pieces.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideStage;
import '../customer/ride_page.dart' show YellowPage;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../once.dart';
import '../penalties/end_page.dart';
import '../penalties/paper.dart';
import '../pressable.dart';
import '../rating/rate_box.dart';
import '../rating/rating.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../ticket.dart';
import '../writing/lost_notice.dart';
import 'money/calculation.dart';
import 'money/words.dart';
import 'pieces.dart';
import 'report_pieces.dart';
import 'reports.dart';
import 'session.dart';
import 'work.dart';

/// The ride is paid: what was taken, and what that makes today.
class FinishedPage extends StatefulWidget {
  const FinishedPage({
    required this.session,
    required this.ride,
    required this.onGoOn,
    required this.onStop,
    super.key,
  });
  final CaptainSession session;
  final CaptainRide ride;
  final VoidCallback onGoOn;
  final VoidCallback onStop;

  @override
  State<FinishedPage> createState() => _FinishedPageState();
}

class _FinishedPageState extends State<FinishedPage> {
  /// The totals run up when the paper has come out.
  static const _counts = Duration(milliseconds: 1500);
  late final Timer _timer;
  bool _isCounted = false;

  late final _rating = RatingDraft(
    (stars, words, {required key}) => widget.session.rate(widget.ride.id, stars, words, key: key),
  )..addListener(() => setState(() {}));

  /// Not before the server knows of the end. Then it stays for as long as the page is open, with its thanks.
  bool _canRate = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer(_counts, () => setState(() => _isCounted = true));
  }

  @override
  void dispose() {
    _timer.cancel();
    _rating.dispose();
    super.dispose();
  }

  List<Widget> _commission(Texts texts, int received, Commission its, Report? report) {
    final purse = widget.session.purse;
    return [
      NameAndValue(texts.ourCommission, commissionAfter(texts, its, report)),
      const ThinLine(),
      NameAndValue(
        texts.stayedYours,
        signed(received - widget.ride.bill.moved + widget.ride.bill.discount - cutOf(its, report)),
        isLarge: true,
      ),
      if (its.isFree)
        NameAndValue(texts.wouldHaveBeen, amount(its.wouldBe))
      else if (purse.money case final money?)
        // The one before this ride would be a wrong one.
        NameAndValue(
          texts.balanceNow,
          widget.session.knowsBalanceAfter(widget.ride) ? signed(money.balance) : '…',
        ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final FinishedPage(:session, :ride) = widget;
    final received = ride.received ?? ride.cash;
    final bill = ride.bill;
    final before = session.today(without: ride.id);
    final isDone = _isCounted || MediaQuery.disableAnimationsOf(context);
    final its = ride.commission;
    final report = session.reports.of(ride.json);
    final canReport = session.kept.steps.isEmpty && session.reports.canReport(ride.json);
    // What we can do about it comes before the next ride.
    // Another captain's money that was not paid is not missing here.
    final isLess = received < bill.forRide;
    final asksFirst = canReport && isLess;
    _canRate = _canRate || session.kept.steps.isEmpty && RateBox.isDue(ride.rateUntil, session.now);
    final sends = _canRate && _rating.stars > 0 && !ride.isRated;
    final waits = session.waitsForCommissionOf(ride) && session.purse.standing != null;
    return YellowPage(
      child: Theme(
        data: themeOf(Brightness.light),
        child: PaperPage(
          colour: LookColours.day.brand,
          foot: [
            if (sends)
              Button(
                text: texts.sendRating,
                kind: ButtonKind.onBrand,
                busy: _rating.isSending,
                offline: session.isOffline,
                onPress: _rating.send,
              )
            else
              Button(
                text: texts.goOnWorking,
                kind: asksFirst ? ButtonKind.secondary : ButtonKind.onBrand,
                onPress: widget.onGoOn,
              ),
            Button(
              text: texts.stopWork,
              kind: asksFirst ? ButtonKind.quiet : ButtonKind.secondary,
              onPress: widget.onStop,
            ),
          ],
          children: [
            Column(
              spacing: LookSpace.tight,
              children: [
                // Nothing is ticked off when a part of the price is missing, and what can be done about it is seen sooner.
                if (!isLess)
                  ExcludeSemantics(
                    child: RoundMark(
                      LookIcons.check,
                      ground: LookColours.day.onBrand,
                      colour: LookColours.day.brand,
                      size: 62,
                    ),
                  ),
                Semantics(
                  header: true,
                  liveRegion: true,
                  child: Text(
                    texts.rideDone,
                    style: LookType.pageTitle.copyWith(color: LookColours.day.onBrand),
                  ),
                ),
              ],
            ),
            if (LostNotice.isDue(session.writing.ride, alsoWaiting: true))
              LostNotice(session.writing.ride, waitsFor: ride.name),
            if (wordOf(texts, session.said) case final said?)
              LineComes(
                key: ValueKey(said),
                child: Notice(kind: NoticeKind.information, text: said),
              ),
            // Before the ticket: below it, on a small phone, the buttons would cover them.
            if (ride.wrongCode == 'asked' || ride.wrongCode == 'not_in_his_car')
              LineComes(
                child: Notice(
                  kind: NoticeKind.error,
                  text: ride.wrongCode == 'asked'
                      ? texts.codeWrongAtEnd(ride.name)
                      : texts.saidNotInCar(ride.name),
                ),
              ),
            if (session.isOffline || session.kept.steps.isNotEmpty)
              Notice(kind: NoticeKind.offline, text: texts.keptOnPhone),
            // Before the ticket too, and it stays there with its answer.
            if (isLess)
              if (report != null)
                ReportCard(session: session, report: report, its: its)
              else if (canReport)
                PaidLessCard(
                  session: session,
                  rideId: ride.id,
                  price: bill.forRide,
                  isWhole: bill.forRide == bill.price,
                  received: received,
                  its: its,
                ),
            Printed(
              after: const Duration(milliseconds: 250),
              child: BlankTicket(
                children: [
                  NameAndValue(texts.to, placeText(texts, ride.to)),
                  if (received != bill.price) NameAndValue(texts.lockedPrice, amount(bill.price)),
                  if (bill.waiting > 0) NameAndValue(texts.waitingWord, plus(bill.waiting)),
                  if (bill.moved > 0) NameAndValue(texts.penaltyOfOther, plus(bill.moved)),
                  if (bill.own > 0) NameAndValue(texts.ownPenalty, plus(bill.own)),
                  NameAndValue(texts.received, amount(received)),
                  if (bill.discount > 0) NameAndValue(texts.discountToBalance, plus(bill.discount)),
                  if (bill.moved > 0) NameAndValue(texts.weMovePenalty, minus(bill.moved)),
                  if (waits)
                    Say(texts.commissionComesLater)
                  else if (its != null)
                    ..._commission(texts, received, its, report)
                  else ...[
                    // From a server that says nothing of a commission.
                    NameAndValue(texts.rideNumber, ltr(ride.number)),
                    const ThinLine(),
                    Today(
                      isPlain: true,
                      received: before.received + (isDone ? received : 0),
                      count: before.count + (isDone ? 1 : 0),
                    ),
                  ],
                ],
              ),
            ),
            if (its != null && !waits && report == null)
              if (_whyLess(texts, its) case (final title, final text)?)
                LineComes(
                  child: PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(title, style: LookType.strong.copyWith(color: LookColours.day.ink)),
                        Say(text),
                      ],
                    ),
                  ),
                ),
            if (report != null && !isLess)
              ReportCard(session: session, report: report, its: its)
            else if (canReport && !isLess && bill.forRide > 0)
              Center(
                child: UnderlinedAction(
                  texts.iReceivedOther,
                  colour: LookColours.day.onBrand,
                  onPress: () => unawaited(
                    showPaidLess(
                      context,
                      session,
                      rideId: ride.id,
                      price: bill.forRide,
                      isWhole: bill.forRide == bill.price,
                    ),
                  ),
                ),
              ),
            if (_canRate)
              RateBoxComes(
                after: LookMotion.rateComes,
                child: RateBox(
                  draft: _rating,
                  question: texts.howWas(ride.name),
                  isOfCaptain: false,
                  isGiven: ride.isRated,
                  thanks: texts.ratingSeenByCaptains,
                  isOnYellow: true,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Fewer pounds than the rate says, and until when (CAP-11).
(String, String)? _whyLess(Texts texts, Commission its) => switch (its.limit) {
  'day' when its.isFull => (texts.noCommissionHere, texts.noMoreToday(amount(its.cap ?? 0))),
  'month' when its.isFull => (texts.noCommissionHere, texts.noMoreThisMonth(amount(its.cap ?? 0))),
  'day' when !its.isFree => (texts.dayIsFull, texts.lastOfDay(amount(its.amount))),
  'month' when !its.isFree => (texts.monthIsFull, texts.lastOfMonth(amount(its.amount))),
  _ => null,
};

/// It ended before the destination. Every one of them says that it does not count against the captain.
class CaptainEnded extends StatelessWidget {
  const CaptainEnded({
    required this.session,
    required this.ride,
    required this.onGoOn,
    required this.onStop,
    super.key,
  });
  final CaptainSession session;
  final CaptainRide ride;
  final VoidCallback onGoOn;
  final VoidCallback onStop;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final phone = session.kept.home?.supportPhone;
    final isWrong = ride.wrongCode == 'not_in_his_car';
    final isCar = ride.stopReason == 'car_broken';
    final isNoShow = ride.stage == RideStage.noShow;
    final notices = [
      if (LostNotice.isDue(session.writing.ride, alsoWaiting: true))
        LostNotice(session.writing.ride, waitsFor: ride.name),
      if (wordOf(texts, session.said) case final said?)
        LineComes(
          key: ValueKey(said),
          child: Notice(kind: NoticeKind.information, text: said),
        ),
    ];
    if (!isWrong && !isCar && ride.terms != null && (isNoShow || ride.endedBy == 'customer')) {
      return _LetDown(
        session: session,
        ride: ride,
        notices: notices,
        foot: [Button(text: texts.goOnWorking, onPress: onGoOn)],
      );
    }
    final (title, text) = isWrong
        ? (
            texts.weStoppedRide,
            phone == null ? texts.weStoppedRideWhat(ride.name) : texts.weStoppedRideCall(ride.name),
          )
        : isCar
        ? (
            texts.staySafe,
            session.kept.steps.isEmpty ? texts.staySafeWhat(ride.name) : texts.staySafeOffline(ride.name),
          )
        : isNoShow
        ? (texts.rideOver, texts.rideOverNoShow(texts.minutes(session.noShowMinutes), ride.name))
        : ride.endedBy == 'customer'
        ? (
            texts.nameCancelled(ride.name),
            session.wasOvertaken ? texts.nameCancelledBefore : texts.nameCancelledWhat,
          )
        : (texts.rideOver, texts.rideOverWhat);
    return PaperPage(
      isMiddle: true,
      foot: [
        if (isWrong && phone != null)
          Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
        if (isCar) ...[
          Button(text: texts.stopUntilFixed, onPress: onStop),
          Button(text: texts.carIsReady, kind: ButtonKind.quiet, onPress: onGoOn),
        ] else
          Button(
            text: texts.goOnWorking,
            kind: isWrong ? ButtonKind.secondary : ButtonKind.main,
            onPress: onGoOn,
          ),
      ],
      children: [
        // Nothing moves beside a ride that was stopped.
        InTheMiddle(
          picture: Container(
            width: 92,
            height: 92,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: isWrong ? LookColours.day.danger : colours.card,
            ),
            child: LookIcon(
              isCar
                  ? LookIcons.taxi
                  : isWrong
                  ? LookIcons.attention
                  : LookIcons.information,
              colour: isWrong ? LookColours.day.onDark : colours.ink,
              size: 46,
            ),
          ),
          title: title,
          text: text,
        ),
        ...notices,
      ],
    );
  }
}

/// A customer cancelled or did not come: what happened, and what comes to this captain for it, or why nothing does
/// (RIDE-30, RIDE-41).
class _LetDown extends StatelessWidget {
  const _LetDown({required this.session, required this.ride, required this.notices, required this.foot});
  final CaptainSession session;
  final CaptainRide ride;
  final List<Widget> notices;
  final List<Widget> foot;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final isNoShow = ride.stage == RideStage.noShow;
    final ending = ride.ending;
    final penalty = ending?.penalty;
    final why = ending?.why?.toJson();
    return EndedPage(
      title: isNoShow ? texts.didNotComeTitle(ride.name) : texts.nameCancelled(ride.name),
      text: isNoShow
          ? texts.weSawYouThere
          : session.wasOvertaken
          ? texts.nameCancelledBefore
          : texts.nameCancelledWhat,
      rows: _rows(texts, isLate: why == 'late', isPaid: penalty != null),
      // Without internet only the server knows, and it has not said it yet.
      stubTitle: ending == null ? null : (penalty == null ? texts.penaltyWord : texts.penaltyRecorded),
      stubText: penalty != null
          ? texts.notPaidYet
          : isNoShow
          ? texts.nothingHere
          : switch (why) {
              'late' => texts.noPenaltyLate,
              'just_accepted' => texts.noPenaltyInTime,
              'not_nearer' => texts.noPenaltyFar,
              _ => texts.nothingHere,
            },
      sum: penalty?.amount ?? 0,
      say: penalty != null
          ? texts.comesWhenPaid(ride.name)
          : ending == null
          ? (session.waitsFor(ride) ? texts.penaltyWhenOnline : null)
          : switch (why) {
              'late' when isNoShow => texts.noPenaltyLateThere,
              'unheard' => texts.noPenaltyUnheard,
              'place' => texts.noPenaltyPlace,
              _ => null,
            },
      notices: notices,
      foot: foot,
    );
  }

  List<Minute> _rows(Texts texts, {required bool isLate, required bool isPaid}) {
    final (accepted, arrived) = (ride.since(RideStage.accepted), ride.since(RideStage.arrived));
    final ended = ride.since(ride.stage);
    final promised = ride.promisedAt;
    final decides = isPaid ? MinuteKind.decides : MinuteKind.past;
    final calls = ride.ending?.calls ?? 0;
    int minutesFrom(DateTime start) => ended!.difference(start).inMinutes;
    return [
      if (accepted != null) minute(syrianTime(accepted), texts.youAccepted),
      if (isLate && promised != null) minute(syrianTime(promised), texts.yourTimePassed, MinuteKind.decides),
      if (arrived != null)
        minute(
          syrianTime(arrived),
          ride.from.name == null ? texts.youCame : texts.youCameTo(ride.from.name!),
        ),
      if (ended != null)
        minute(
          syrianTime(ended),
          ride.stage == RideStage.noShow && arrived != null
              ? () {
                  final waited = texts.minutes(minutesFrom(arrived).clamp(1, 600));
                  return calls > 0 ? texts.youWaitedCalled(waited, calls) : texts.youWaited(waited);
                }()
              : ride.ending?.byTeam ?? false
              ? texts.teamCancelledForHim(ride.name)
              : arrived != null
              ? texts.nameCancelledHere(ride.name)
              : isPaid
              ? texts.nameCancelledOnWay(ride.name)
              : accepted != null && !isLate && minutesFrom(accepted) >= 1
              ? texts.nameCancelledAfter(ride.name, texts.minutes(minutesFrom(accepted)))
              : texts.nameCancelledIt(ride.name),
          decides,
        ),
    ];
  }
}
