import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RideSummary;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../l10n/texts.dart';
import '../generated/look.dart';
import '../notice.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../rows.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'cars.dart';
import 'phone.dart';
import 'pieces.dart';
import 'places.dart';
import 'ride.dart';
import 'session.dart';
import 'turning.dart';

Place endOf(RideSummary ride) => Place.fromJson(ride.to.toJson());
Place startOf(RideSummary ride) => Place.fromJson(ride.from.toJson());

String _when(Texts texts, RideSummary ride, DateTime now) =>
    texts.dayAndTime(syrianDay(texts, ride.createdAt, now), syrianTime(ride.createdAt));

/// Whether money changed hands.
bool _isPaid(RideSummary ride) => ride.state.toJson() == 'completed';
bool _isOn(RideSummary ride) => RideStage.of(ride.state.toJson()).isOn;

/// Every ride with its receipt, the last one first, also without internet.
class RidesPage extends StatefulWidget {
  const RidesPage({
    required this.session,
    required this.hasBanner,
    required this.onRide,
    required this.onFirst,
    super.key,
  });

  final CustomerSession session;
  final bool hasBanner;
  final ValueChanged<RideSummary> onRide;
  final VoidCallback onFirst;

  @override
  State<RidesPage> createState() => _RidesPageState();
}

class _RidesPageState extends State<RidesPage> {
  bool _isAsking = false;
  Failed<Object?>? _failure;

  Future<void> _older() async {
    if (_isAsking) return;
    setState(() {
      _isAsking = true;
      _failure = null;
    });
    final answer = await widget.session.askOlderRides();
    if (!mounted) return;
    setState(() {
      _isAsking = false;
      _failure = answer is Failed<List<RideSummary>> ? answer : null;
    });
  }

  Future<void> _again() async {
    setState(() => _isAsking = true);
    await widget.session.askRides();
    if (mounted) setState(() => _isAsking = false);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final rides = session.rides;
    final hasMore = rides.length >= 50 && !session.hasAllRides;
    // The titles of the months stand among the rides.
    final lines = <Object>[];
    ({int month, int year})? month;
    for (final ride in rides) {
      final its = syrianMonth(ride.createdAt);
      if (its != month) lines.add(month = its);
      lines.add(ride);
    }
    final phone = MediaQuery.paddingOf(context);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => ClearOfStatusBar(
        from: 8,
        child: CustomScrollView(
          key: const PageStorageKey('rides'),
          slivers: [
            SliverPadding(
              padding: EdgeInsets.fromLTRB(pageEdge, 22 + phone.top, pageEdge, 14),
              sliver: SliverToBoxAdapter(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 14,
                  children: [
                    one(PageTitle(texts.tabRides)),
                    if (session.isOffline && rides.isNotEmpty)
                      one(Notice(kind: NoticeKind.offline, text: texts.ridesOffline)),
                    if (rides.isEmpty && session.hasRides)
                      one(
                        Padding(
                          padding: const EdgeInsets.only(top: 40),
                          child: Nothing(
                            picture: const CarSide(CarType.taxi, width: 150, isGrey: true),
                            title: texts.noRides,
                            text: texts.noRidesWhat,
                            button: Button(text: texts.firstRide, onPress: widget.onFirst),
                          ),
                        ),
                      )
                    else if (rides.isEmpty && session.isOffline)
                      one(
                        Notice(
                          kind: NoticeKind.offline,
                          text: texts.ridesFailed,
                          action: (text: texts.retry, onPress: () => unawaited(_again())),
                        ),
                      )
                    else if (rides.isEmpty)
                      one(const LoadingRows(count: 5, hasEnd: true)),
                  ],
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: pageEdge),
              sliver: SliverList.builder(
                itemCount: lines.length,
                itemBuilder: (context, at) {
                  final line = lines[at];
                  if (line is! RideSummary) {
                    final its = line as ({int month, int year});
                    return Padding(
                      padding: EdgeInsets.only(top: at == 0 ? 0 : LookSpace.near, bottom: LookSpace.tight),
                      child: SmallTitle('${texts.month('m${its.month}')} ${its.year}'),
                    );
                  }
                  return _RideRow(
                    key: ValueKey('ride ${line.id}'),
                    ride: line,
                    type: session.places.near(endOf(line).spot)?.place.type,
                    now: session.now,
                    isFirst: at == 0 || lines[at - 1] is! RideSummary,
                    isLast: at == lines.length - 1 || lines[at + 1] is! RideSummary,
                    onPress: () => widget.onRide(line),
                  );
                },
              ),
            ),
            SliverPadding(
              padding: EdgeInsets.fromLTRB(
                pageEdge,
                LookSpace.near,
                pageEdge,
                (widget.hasBanner ? 190 : 124) + phone.bottom,
              ),
              sliver: SliverToBoxAdapter(
                child: !hasMore
                    ? const SizedBox.shrink()
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        spacing: LookSpace.close,
                        children: [
                          if (_failure case final failure?)
                            Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
                          Button(
                            text: texts.olderRides,
                            kind: ButtonKind.secondary,
                            busy: _isAsking,
                            onPress: () => unawaited(_older()),
                          ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One of the rows of a card that may be a thousand rows long, so each draws its own part of the card.
class _RideRow extends StatelessWidget {
  const _RideRow({
    required this.ride,
    required this.type,
    required this.now,
    required this.isFirst,
    required this.isLast,
    required this.onPress,
    super.key,
  });

  final RideSummary ride;

  /// Of the place that it went to, when it is one that we know.
  final String? type;
  final DateTime now;
  final bool isFirst;
  final bool isLast;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final when = _when(texts, ride, now);
    final to = endOf(ride);
    final colours = coloursOf(context);
    return Container(
      padding: EdgeInsets.fromLTRB(
        LookSpace.near,
        isFirst ? LookSpace.tight : 0,
        LookSpace.near,
        isLast ? LookSpace.tight : 0,
      ),
      decoration: BoxDecoration(
        color: colours.card,
        borderRadius: BorderRadius.vertical(
          top: isFirst ? LookCorner.card : Radius.zero,
          bottom: isLast ? LookCorner.card : Radius.zero,
        ),
      ),
      child: DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          border: isFirst ? null : Border(top: BorderSide(color: colours.line)),
        ),
        child: ListRow(
          place: type ?? to.type,
          title: placeText(texts, to),
          text: _isOn(ride)
              ? texts.rideOnNow(when)
              : !_isPaid(ride)
              ? texts.cancelledRide(when)
              : ride.stopReason != null
              ? texts.stoppedRide(when)
              : when,
          end: _isPaid(ride) ? amount(ride.price) : null,
          onPress: onPress,
        ),
      ),
    );
  }
}

/// What was paid for one ride, or why nothing was, and the same way once more.
class RideOfBefore extends StatelessWidget {
  const RideOfBefore({
    required this.session,
    required this.ride,
    required this.onAgain,
    required this.onBack,
    super.key,
  });

  final CustomerSession session;
  final RideSummary ride;
  final VoidCallback onAgain;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final phone = session.kept.home?.supportPhone;
    final received = ride.received;
    final isPaid = _isPaid(ride);
    return PaperPage(
      top: PageTop(title: texts.rideOf(_when(texts, ride, session.now)), onBack: onBack),
      foot: [Button(text: texts.orderAgain, onPress: onAgain)],
      children: [
        if (session.isOffline && isPaid) Notice(kind: NoticeKind.offline, text: texts.receiptOffline),
        if (!isPaid) Notice(kind: NoticeKind.information, text: _whyNot(texts)),
        JourneyCard(from: placeText(texts, startOf(ride)), to: placeText(texts, endOf(ride)), moves: false),
        PaperCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              NameAndValue(texts.rideNumber, ride.number, isLtr: true),
              NameAndValue(texts.timeOfRide, _when(texts, ride, session.now)),
              NameAndValue(texts.carKind, carWord(texts, CarType.of(ride.vehicleType.toJson()))),
              if (ride.captain case final captain?) NameAndValue(texts.theCaptain, captain),
              if (ride.stopReason case final why? when isPaid)
                NameAndValue(
                  texts.why,
                  why.toJson() == 'customer_wants_out' ? texts.youWantedOut : texts.carBroke,
                ),
              if (isPaid) NameAndValue(texts.price, amount(ride.price)),
              if (received != null) NameAndValue(texts.captainReceived, amount(received)),
            ],
          ),
        ),
        if (received != null && received != ride.price)
          Notice(
            kind: NoticeKind.warning,
            text: texts.otherAmount,
            action: phone == null
                ? null
                : (text: texts.otherAmountCall, onPress: () => unawaited(dial(phone))),
          ),
      ],
    );
  }

  String _whyNot(Texts texts) => switch (RideStage.of(ride.state.toJson())) {
    RideStage.noCar => texts.nobodyAccepted,
    RideStage.noShow => texts.captainLeft,
    _ when ride.endedBy?.toJson() == 'customer' => texts.youCancelled,
    _ => texts.captainCancelled,
  };
}

/// Answers without anybody else, the last receipt, and a person when there is a number for one.
class HelpPage extends StatefulWidget {
  const HelpPage({required this.session, required this.hasBanner, required this.onRide, super.key});

  final CustomerSession session;
  final bool hasBanner;
  final ValueChanged<RideSummary> onRide;

  @override
  State<HelpPage> createState() => _HelpPageState();
}

class _HelpPageState extends State<HelpPage> {
  String? _open;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final session = widget.session;
    final last = session.rides.where((ride) => !_isOn(ride)).firstOrNull;
    final phone = session.kept.home?.supportPhone;
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        isTab: true,
        hasBanner: widget.hasBanner,
        children: [
          one(PageTitle(texts.howCanWeHelp)),
          if (phone != null)
            one(Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone)))),
          if (last != null)
            one(
              LineRow(
                icon: LookIcons.tickets,
                isAlone: true,
                isYellow: true,
                title: texts.lastRide(syrianDay(texts, last.createdAt, session.now)),
                text: _isPaid(last) ? texts.openItsReceipt : placeText(texts, endOf(last)),
                onPress: () => widget.onRide(last),
              ),
            ),
          one(
            Group(
              title: texts.questions,
              children: [
                for (final (question, answer) in [
                  (texts.howPrice, texts.howPriceAnswer),
                  (texts.whenPrice, texts.whenPriceAnswer),
                  (texts.whatCode, texts.whatCodeAnswer),
                  (texts.howPay, texts.howPayAnswer),
                ])
                  _Question(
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

/// A question whose answer opens below it.
class _Question extends StatelessWidget {
  const _Question({
    required this.question,
    required this.answer,
    required this.isOpen,
    required this.onPress,
  });

  final String question;
  final String answer;
  final bool isOpen;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final duration = MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Pressable(
          label: [question, if (isOpen) texts.shut else texts.open].join(texts.comma),
          onPress: onPress,
          isWide: true,
          child: Container(
            constraints: const BoxConstraints(minHeight: 58),
            padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.tight),
            child: Row(
              spacing: LookSpace.close,
              children: [
                Expanded(
                  child: Text(question, style: LookType.strong.copyWith(color: colours.ink)),
                ),
                AnimatedRotation(
                  turns: isOpen ? -.25 : 0,
                  duration: duration,
                  curve: spring,
                  child: const Onward(),
                ),
              ],
            ),
          ),
        ),
        ClipRect(
          child: AnimatedSize(
            duration: duration,
            curve: comes,
            alignment: Alignment.topCenter,
            child: isOpen
                ? Padding(
                    padding: const EdgeInsets.fromLTRB(LookSpace.near, 0, LookSpace.near, 14),
                    child: Semantics(liveRegion: true, child: Say(answer)),
                  )
                : const SizedBox(width: double.infinity),
          ),
        ),
      ],
    );
  }
}
