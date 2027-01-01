import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CaptainMoney, RideSummary;

import '../amount.dart';
import '../api.dart' show ltr;
import '../arrive.dart';
import '../button.dart';
import '../cases/cash_due.dart';
import '../cases/pieces.dart' show minus, plus;
import '../cases/complain_page.dart';
import '../cases/on_home.dart';
import '../choices.dart';
import '../customer/cars.dart';
import '../customer/city_map.dart';
import '../customer/map_scene.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show CarType, RideStage;
import '../customer/rides_page.dart' show endOf, startOf;
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_choice.dart';
import '../notice.dart';
import '../number.dart';
import '../pressable.dart';
import '../rating/rate_box.dart';
import '../rows.dart';
import '../sheet.dart';
import '../signed_in.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../writing/team_row.dart';
import 'joining/paper_now.dart';
import 'money/pieces.dart';
import 'money/words.dart';
import 'pieces.dart';
import 'report_pieces.dart';
import 'reports.dart';
import 'session.dart';
import 'way_voice.dart';
import 'working/pieces.dart' show asSentence;

RideStage _stageOf(RideSummary ride) => RideStage.of(ride.state.toJson());
bool _isPaid(RideSummary ride) => _stageOf(ride) == RideStage.completed;
String _timeOf(RideSummary ride) => syrianTime(ride.startedAt ?? ride.createdAt);

/// Every ride with what was taken, day by day, also without internet.
class CaptainRidesPage extends StatelessWidget {
  const CaptainRidesPage({
    required this.session,
    required this.onRide,
    required this.onWork,
    required this.onEarnings,
    super.key,
  });
  final CaptainSession session;
  final ValueChanged<RideSummary> onRide;
  final VoidCallback onWork;
  final VoidCallback onEarnings;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final rides = [
      for (final ride in session.kept.rides)
        if (!_stageOf(ride).isOn) ride,
    ];
    final days = <String, List<RideSummary>>{};
    for (final ride in rides) {
      (days[syrianDay(texts, CaptainSession.dayOf(ride), session.now)] ??= []).add(ride);
    }
    final (:received, :stays, :count) = session.today();
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
        children: [
          one(PageTitle(texts.tabRides)),
          if (session.isOffline && rides.isNotEmpty)
            one(Notice(kind: NoticeKind.offline, text: texts.ridesKeptHere)),
          if (rides.isEmpty && session.hasRides)
            one(
              Padding(
                padding: const EdgeInsets.only(top: 40),
                child: Nothing(
                  picture: const CarSide(CarType.taxi, width: 170, isGrey: true),
                  title: texts.noRides,
                  text: texts.noRidesCaptain,
                  button: session.atWork ? null : Button(text: texts.startWork, onPress: onWork),
                ),
              ),
            )
          else if (rides.isEmpty && session.isOffline)
            one(
              Notice(
                kind: NoticeKind.offline,
                text: texts.ridesFailed,
                action: (text: texts.retry, onPress: () => unawaited(session.askRides())),
              ),
            )
          else if (rides.isEmpty)
            one(const LoadingRows(count: 5, hasEnd: true))
          else
            one(Today(received: received, stays: stays, count: count, onPress: onEarnings)),
          for (final MapEntry(key: day, value: its) in days.entries)
            one(
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  if (day == texts.today) SmallTitle(day) else _Day(day, its, session),
                  RowList(
                    children: [
                      for (final ride in its)
                        ListRow(
                          key: ValueKey('ride ${ride.id}'),
                          place: session.typeOf(endOf(ride)),
                          title: placeText(texts, endOf(ride)),
                          text: _said(texts, ride),
                          end: _isPaid(ride)
                              ? amount((ride.received ?? cashDueOf(ride)) - billOfSummary(ride).moved)
                              : null,
                          state: _reported(context, ride),
                          onPress: () => onRide(ride),
                        ),
                    ],
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  ({String words, Color colour, bool isSquare})? _reported(BuildContext context, RideSummary ride) {
    final report = session.reports.of(ride.toJson());
    if (report == null) return null;
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final its = Commission.of(ride.commission?.toJson());
    final isStayed = hasStayed(its, report);
    return (
      words: isStayed ? texts.reportNoShort : titleOfReport(texts, report, its),
      colour: isStayed
          ? colours.warn
          : report.isAccepted || report.isRefused
          ? colours.good
          : colours.link,
      isSquare: isStayed,
    );
  }

  static String _said(Texts texts, RideSummary ride) {
    final time = _timeOf(ride);
    if (_isPaid(ride)) return texts.timeAndName(time, ride.customer ?? texts.theCustomer);
    if (_stageOf(ride) == RideStage.noShow) return texts.timeAndNoShow(time);
    if (ride.stopReason?.toJson() == 'car_broken') return texts.timeAndBroken(time);
    return ride.endedBy?.toJson() == 'customer' ? texts.timeAndCancelled(time) : texts.timeAndEnded(time);
  }
}

/// A day that is over, with what it brought.
class _Day extends StatelessWidget {
  const _Day(this.name, this.rides, this.session);
  final String name;
  final List<RideSummary> rides;
  final CaptainSession session;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final paid = rides.where(_isPaid);
    final sum = paid.fold(0, (sum, ride) => sum + keptFrom(ride, session.reports.of(ride.toJson())));
    final style = LookType.small.copyWith(color: coloursOf(context).soft);
    return MergeSemantics(
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: LookSpace.close,
        children: [
          SmallTitle(name),
          Text(texts.ridesAndSum(texts.countOfRides(paid.length), amount(sum)), style: style),
        ],
      ),
    );
  }
}

/// One ride of before.
class RideOfCaptain extends StatelessWidget {
  const RideOfCaptain({
    required this.session,
    required this.ride,
    required this.onComplain,
    required this.onCase,
    required this.onTeam,
    required this.onBack,
    super.key,
  });
  final CaptainSession session;
  final RideSummary ride;

  /// Leads to the page of one kind of complaint, and to the one that was written.
  final ValueChanged<String> onComplain;
  final ValueChanged<String> onCase;
  final VoidCallback onTeam;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final (from, to) = (startOf(ride), endOf(ride));
    final received = ride.received;
    final its = Commission.of(ride.commission?.toJson());
    final report = session.reports.of(ride.toJson());
    final bill = billOfSummary(ride);
    final (due, added) = (_isPaid(ride) ? bill.forRide : 0, ride.discount?.used ?? 0);
    final canReport = due > 0 && session.reports.canReport(ride.toJson());
    final complaint = session.cases.ofRide(ride);
    void paidLess() =>
        unawaited(showPaidLess(context, session, rideId: ride.id, price: due, isWhole: due == bill.price));
    return PaperPage(
      top: PageTop(title: texts.rideOf(_timeOf(ride)), onBack: onBack),
      children: [
        ClipRRect(
          borderRadius: const BorderRadius.all(LookCorner.journey),
          child: SizedBox(
            height: 170,
            child: CityMap(
              MapScene(
                view: [from.spot, to.spot],
                start: from.spot,
                end: to.spot,
                names: session.places.namesNear(to.spot),
              ),
            ),
          ),
        ),
        JourneyCard(from: placeText(texts, from), to: placeText(texts, to), moves: false),
        if (!_isPaid(ride)) Notice(kind: NoticeKind.information, text: _why(texts)),
        PaperCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              // First what the cash was for, then the cash, and then what became of it.
              if (_isPaid(ride) && received != bill.price)
                NameAndValue(texts.lockedPrice, amount(bill.price)),
              if (_isPaid(ride) && bill.waiting > 0) NameAndValue(texts.waitingWord, plus(bill.waiting)),
              if (_isPaid(ride) && bill.own > 0) NameAndValue(texts.ownPenalty, plus(bill.own)),
              if (_isPaid(ride) && bill.moved > 0) NameAndValue(texts.penaltyOfOther, plus(bill.moved)),
              if (_isPaid(ride) && received != null) NameAndValue(texts.received, amount(received)),
              if (_isPaid(ride) && added > 0) NameAndValue(texts.addedToBalance, amount(added)),
              if (_isPaid(ride) && bill.moved > 0) NameAndValue(texts.weMovePenalty, minus(bill.moved)),
              if (_isPaid(ride) && received != null)
                if (its != null) ...[
                  NameAndValue(texts.ourCommission, commissionAfter(texts, its, report)),
                  NameAndValue(texts.stayedYours, signed(received - bill.moved + added - cutOf(its, report))),
                ],
              if (ride.customer case final customer?) NameAndValue(texts.theCustomer, customer),
              NameAndValue(
                texts.timeOfRide,
                texts.dayAndTime(syrianDay(texts, ride.createdAt, session.now), _timeOf(ride)),
              ),
              NameAndValue(texts.rideNumber, ride.number, isLtr: true),
            ],
          ),
        ),
        if (report != null)
          ReportCard(session: session, report: report, its: its)
        else if (canReport)
          Button(text: texts.customerPaidLess, kind: ButtonKind.secondary, onPress: paidLess),
        RateCard(
          question: texts.howWas(ride.customer ?? texts.theCustomer),
          thanks: texts.ratingSeenByCaptains,
          isOfCaptain: false,
          isGiven: ride.myRating != null,
          until: ride.rateUntil,
          now: session.now,
          isOffline: session.isOffline,
          send: (stars, words, {required key}) => session.rate(ride.id, stars, words, key: key),
        ),
        if (complaint != null)
          LineComes(
            key: ValueKey('complaint ${complaint.id}'),
            child: Group(children: [ComplaintLine(session, complaint, onPress: () => onCase(complaint.id))]),
          ),
        if (session.cases.canHelp(ride))
          Group(
            children: [
              if (_isPaid(ride))
                LineRow(
                  icon: LookIcons.search,
                  title: texts.foundSomething,
                  text: texts.weBringItBack,
                  onPress: onTeam,
                ),
              if (complaint == null)
                LineRow(
                  icon: LookIcons.attention,
                  title: texts.problemWithRide,
                  text: texts.problemOfCaptain,
                  onPress: () => unawaited(
                    showKinds(
                      context,
                      isCustomer: false,
                      onKind: onComplain,
                      onNotPaid: canReport ? paidLess : null,
                    ),
                  ),
                ),
            ],
          ),
      ],
    );
  }

  String _why(Texts texts) => _stageOf(ride) == RideStage.noShow
      ? texts.endedNoShow
      : ride.stopReason?.toJson() == 'car_broken'
      ? texts.endedBroken
      : ride.endedBy?.toJson() == 'customer'
      ? texts.cancelledByCustomer
      : texts.endedOther;
}

/// Answers without anybody else, and a person when there is a number for one.
class CaptainHelpPage extends StatefulWidget {
  const CaptainHelpPage({required this.session, required this.onReady, required this.onTeam, super.key});
  final CaptainSession session;
  final VoidCallback onTeam;
  final VoidCallback onReady;

  @override
  State<CaptainHelpPage> createState() => _CaptainHelpPageState();
}

class _CaptainHelpPageState extends State<CaptainHelpPage> {
  String? _open;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final phone = widget.session.kept.home?.supportPhone;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
        children: [
          one(PageTitle(texts.howCanWeHelp)),
          if (phone != null)
            one(Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone)))),
          one(TeamRow(widget.session, onOpen: widget.onTeam)),
          one(
            LineRow(
              icon: LookIcons.bell,
              isAlone: true,
              title: texts.noOrdersCome,
              text: texts.noOrdersComeWhat,
              onPress: widget.onReady,
            ),
          ),
          one(
            Group(
              title: texts.questionsOfCaptains,
              children: [
                for (final (question, answer) in [
                  (texts.askRefuse, texts.askRefuseAnswer),
                  (texts.askThree, texts.askThreeAnswer),
                  (texts.askOffline, texts.askOfflineAnswer),
                  (texts.askTraffic, texts.askTrafficAnswer),
                  (texts.askUnpaid, texts.askUnpaidAnswer),
                ])
                  Question(
                    question: question,
                    answer: answer,
                    isOpen: _open == question,
                    onPress: () => setState(() => _open = _open == question ? null : question),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Who the captain is, the car, the phone, and the app itself.
class CaptainAccountPage extends StatelessWidget {
  const CaptainAccountPage({
    required this.session,
    required this.person,
    required this.look,
    required this.onAboutMe,
    required this.onBalance,
    required this.onEarnings,
    required this.onRating,
    required this.onCar,
    required this.onPapers,
    required this.onReady,
    required this.onVoice,
    required this.onAboutApp,
    required this.onSignOut,
    required this.onDelete,
    super.key,
  });
  final CaptainSession session;
  final SignedIn person;
  final LookChoice? look;
  final VoidCallback onAboutMe;
  final VoidCallback onBalance;
  final VoidCallback onEarnings;
  final VoidCallback onRating;
  final VoidCallback onCar;
  final VoidCallback onPapers;
  final VoidCallback onReady;
  final VoidCallback onVoice;
  final VoidCallback onAboutApp;
  final VoidCallback onSignOut;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    final isLoud = session.kept.isLoud;
    final car = session.car;
    final isReady = session.isPhoneReady && session.allowed.battery;
    final papers = _saysOfPapers(texts);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
        children: [
          one(PageTitle(texts.myAccount)),
          if (session.purse.aside != null) WaitingLine(session),
          one(
            Pressable(
              label: [person.name, ltr(shownNumber(person.number))].join(texts.comma),
              onPress: onAboutMe,
              isWide: true,
              corners: const BorderRadius.all(LookCorner.card),
              child: PaperCard(
                padding: const EdgeInsets.all(LookSpace.near),
                child: Row(
                  spacing: 14,
                  children: [
                    Face(name: person.firstName, size: 72),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(person.name, style: LookType.cardTitle.copyWith(color: colours.ink)),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(
                              ltr(shownNumber(person.number)),
                              style: LookType.text.copyWith(color: colours.soft),
                            ),
                          ),
                          if (session.office.portrait case final portrait?)
                            Text(
                              _saysOfPortrait(texts, portrait),
                              style: LookType.small.copyWith(
                                color: portrait.isReady ? colours.soft : colours.bad,
                              ),
                            ),
                        ],
                      ),
                    ),
                    const Onward(),
                  ],
                ),
              ),
            ),
          ),
          one(
            Group(
              children: [
                if (session.purse.money case final money?)
                  LineRow(
                    icon: LookIcons.wallet,
                    title: texts.myBalance,
                    text: _saysOfBalance(texts, money),
                    onPress: onBalance,
                  ),
                if (session.purse.standing != null)
                  LineRow(
                    icon: LookIcons.cash,
                    title: texts.myEarnings,
                    text: texts.myEarningsWhat,
                    onPress: onEarnings,
                  ),
                LineRow(
                  icon: LookIcons.star,
                  title: texts.myRating,
                  text: switch (session.ownRating) {
                    null => null,
                    final its when its.average == null => texts.averageShownAfter(its.shownFrom),
                    final its => '${its.average!.toStringAsFixed(1)} ${texts.outOfFive}',
                  },
                  onPress: onRating,
                ),
                LineRow(
                  icon: LookIcons.taxi,
                  title: texts.myCar,
                  text: session.office.changeState == 'sent'
                      ? texts.reviewingNewCar
                      : car == null
                      ? null
                      : [car.model, ltr(car.plate)].join(texts.comma),
                  onPress: onCar,
                ),
                LineRow(
                  icon: LookIcons.document,
                  title: texts.myPapers,
                  text: papers.text,
                  isBad: papers.isBad,
                  onPress: onPapers,
                ),
                LineRow(
                  icon: LookIcons.bell,
                  title: texts.isPhoneReadyForWork,
                  text: isReady ? texts.allReady : texts.couldBeBetter,
                  onPress: onReady,
                ),
              ],
            ),
          ),
          one(
            Group(
              title: texts.theApp,
              children: [
                LineRow(
                  icon: LookIcons.night,
                  title: texts.nightLook,
                  text: texts.nightLookWhy,
                  isOn: isNight,
                  end: OnOff(isOn: isNight),
                  onPress: () => unawaited(look?.choose(isNight ? ThemeMode.light : ThemeMode.dark)),
                ),
                if (chosenVoice != null)
                  LineRow(
                    icon: LookIcons.voice,
                    title: texts.wayVoice,
                    text: voiceWord(texts, session.kept.voice),
                    onPress: onVoice,
                  ),
                LineRow(
                  icon: LookIcons.bell,
                  title: texts.loudRing,
                  text: texts.loudRingWhy,
                  isOn: isLoud,
                  end: OnOff(isOn: isLoud),
                  onPress: () => session.ringLoud(isLoud: !isLoud),
                ),
                LineRow(icon: LookIcons.information, title: texts.aboutApp, onPress: onAboutApp),
              ],
            ),
          ),
          one(
            Button(
              text: texts.signOut,
              // The red one is in the sheet that asks.
              kind: ButtonKind.secondary,
              onPress: () => unawaited(_leave(context)),
            ),
          ),
          one(
            Group(
              children: [LineRow(icon: LookIcons.delete, title: texts.deleteAccount, onPress: onDelete)],
            ),
          ),
        ],
      ),
    );
  }

  static String _saysOfBalance(Texts texts, CaptainMoney money) {
    final standing = money.standing;
    if (standing != null && standing.isFree) return standing.freeWords(texts);
    final far = standing == null
        ? ''
        : standing.isPaused
        ? texts.topUpToReturn
        : standing.isBelowZero
        ? texts.belowZero
        : standing.lasts(texts);
    return [signed(money.balance), if (far.isNotEmpty) far].join(texts.comma);
  }

  /// The paper that asks for something first, and how the others stand.
  ({String? text, bool isBad}) _saysOfPapers(Texts texts) {
    final papers = session.office.papers;
    if (papers.isEmpty) return (text: null, isBad: false);
    final asked = papers.where((one) => one.asks).toList()
      ..sort((a, b) => (a.daysLeft ?? 0).compareTo(b.daysLeft ?? 0));
    if (asked.firstOrNull case final first?) {
      final name = first.kind.title(texts);
      return switch (first.newer.look) {
        PaperLook.failed => (text: texts.paperFailed, isBad: true),
        PaperLook.sentBack => (text: texts.needAnotherPicture, isBad: true),
        _ when (first.daysLeft ?? 0) < 0 => (text: texts.paperHasEnded(name), isBad: true),
        _ => (text: texts.paperEndsSoon(name), isBad: false),
      };
    }
    final looks = {for (final one in papers) one.newer.look};
    return (
      text: looks.contains(PaperLook.waits)
          ? texts.paperOnPhone
          : looks.contains(PaperLook.arrived) || looks.contains(PaperLook.sending)
          ? texts.reviewingNewer
          : texts.allValid,
      isBad: false,
    );
  }

  Future<void> _leave(BuildContext context) async {
    final texts = Texts.of(context);
    final leaves = await showSheet<bool>(
      context,
      title: texts.signOutQuestion,
      children: (context) => [
        ListenableBuilder(
          listenable: session,
          builder: (context, _) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.close,
            children: [
              if (session.hasUnsent)
                Notice(kind: NoticeKind.offline, text: texts.signOutWaits)
              else if (session.office.kept.waiting.isNotEmpty)
                Notice(kind: NoticeKind.warning, text: texts.signOutDropsPictures)
              else
                Say(texts.signOutWhatCaptain),
              Button(
                text: texts.signOut,
                kind: ButtonKind.danger,
                missing: session.hasUnsent ? texts.waitsForInternet : null,
                onPress: () => Navigator.of(context).pop(true),
              ),
              Button(
                text: texts.stayHere,
                kind: ButtonKind.quiet,
                onPress: () => Navigator.of(context).pop(false),
              ),
            ],
          ),
        ),
      ],
    );
    if (leaves ?? false) onSignOut();
  }
}

String _saysOfPortrait(Texts texts, PaperNow portrait) => switch (portrait.look) {
  PaperLook.sending => texts.paperSending,
  PaperLook.waits => texts.portraitOnPhone,
  PaperLook.failed => texts.paperFailed,
  PaperLook.sentBack => texts.portraitSentBack(asSentence(portrait.reason ?? '')),
  _ => texts.portraitReviewed,
};

/// Who the captain is for the customer. Closed with true by whoever wants to send another portrait.
List<Widget> aboutMeSheet(BuildContext context, CaptainSession session, SignedIn person) {
  final texts = Texts.of(context);
  return [
    PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          NameAndValue(texts.wholeName, person.name),
          NameAndValue(texts.signInNumber, shownNumber(person.number), isLtr: true),
        ],
      ),
    ),
    ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        final portrait = session.office.portrait;
        final look = portrait?.look;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: [
            Notice(
              kind: look == PaperLook.sentBack || look == PaperLook.failed
                  ? NoticeKind.warning
                  : NoticeKind.information,
              text: portrait == null ? texts.customerSeesYou : _saysOfPortrait(texts, portrait),
            ),
            if (portrait == null || look == PaperLook.sentBack)
              Button(
                text: texts.sendNewPortrait,
                kind: ButtonKind.secondary,
                onPress: () => Navigator.of(context).pop(true),
              )
            else if (look == PaperLook.failed)
              Button(text: texts.sendItAgain, kind: ButtonKind.secondary, onPress: session.office.sendAgain),
          ],
        );
      },
    ),
    Button(text: texts.close, kind: ButtonKind.quiet, onPress: () => Navigator.of(context).pop()),
  ];
}

String voiceWord(Texts texts, VoiceChoice choice) => switch (choice) {
  VoiceChoice.all => texts.voiceAll,
  VoiceChoice.atTurn => texts.voiceAtTurn,
  VoiceChoice.none => texts.voiceNone,
};

/// How much the voice of the way says, and how it sounds.
class VoicePage extends StatelessWidget {
  const VoicePage({required this.session, required this.onBack, super.key});
  final CaptainSession session;
  final VoidCallback onBack;

  void _choose(VoiceChoice choice) {
    session.chooseVoice(choice);
    // Whoever chooses hears at once what it means.
    if (choice != VoiceChoice.none) {
      session.speak([if (choice == VoiceChoice.all) 'in-200' else 'now', 'right']);
    }
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return PaperPage(
      top: PageTop(title: texts.wayVoice, onBack: onBack),
      children: [
        Choices(
          choices: [
            for (final (choice, what) in [
              (VoiceChoice.all, texts.voiceAllWhat),
              (VoiceChoice.atTurn, texts.voiceAtTurnWhat),
              (VoiceChoice.none, texts.voiceNoneWhat),
            ])
              Choice(value: choice, title: voiceWord(texts, choice), text: what),
          ],
          chosen: session.kept.voice,
          onChoose: _choose,
        ),
        Notice(kind: NoticeKind.information, text: texts.voiceHow),
        Button(text: texts.voiceTry, kind: ButtonKind.secondary, onPress: () => session.speak(['try'])),
      ],
    );
  }
}
