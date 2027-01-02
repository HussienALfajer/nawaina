import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../cases/cash_due.dart';
import '../cases/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../once.dart';
import '../penalties/bill.dart';
import '../penalties/end_page.dart';
import '../penalties/rules_sheet.dart' show stopRuleOf;
import '../press_motion.dart';
import '../rating/rate_box.dart';
import '../rating/rating.dart';
import '../rows.dart';
import '../ticket.dart';
import '../writing/lost_notice.dart';
import 'cars.dart';
import 'phone.dart';
import 'pieces.dart';
import 'ride.dart';
import 'ride_page.dart' show InHisCar, YellowPage;
import 'session.dart';
import 'turning.dart';

/// How a ride ended, and what the customer pays (every sentence of AC-8 of S-013).
class EndPage extends StatefulWidget {
  const EndPage({
    required this.session,
    required this.ride,
    required this.onDone,
    required this.onAgain,
    required this.onOrder,
    required this.onPenalty,
    super.key,
  });

  final CustomerSession session;
  final CustomerRide ride;
  final VoidCallback onDone;

  /// The same order once more, without another page. It answers when the order is on its way.
  final Future<void> Function() onAgain;

  /// The page of the price, from where the customer is now or from the same place.
  final void Function({CarType? type, bool isFromHere}) onOrder;

  /// To what the customer owes now, where they can object.
  final ValueChanged<RidePenalty> onPenalty;

  @override
  State<EndPage> createState() => _EndPageState();
}

class _EndPageState extends State<EndPage> {
  final _objection = Intention();
  bool _isSending = false;
  Failed<Object?>? _failure;

  /// They were not in the car. The ride stays as it ended, and we look at it (D-057).
  bool _wasNotThere = false;

  late final _rating = RatingDraft(
    (stars, words, {required key}) => widget.session.rate(widget.ride.id, stars, words, key: key),
  )..addListener(() => setState(() {}));

  /// It stays for as long as the page is open, with its thanks.
  late final _canRate = RateBox.isDue(widget.ride.rateUntil, widget.session.now);

  @override
  void dispose() {
    _rating.dispose();
    super.dispose();
  }

  List<Widget> _question(Texts texts, {ButtonKind yes = ButtonKind.secondary}) => [
    if (LostNotice.isDue(widget.session.writing.ride)) LostNotice(widget.session.writing.ride),
    if (widget.ride.asksWhetherInHisCar)
      InHisCar(
        widget.session,
        yes: yes,
        onSaid: (isIn) {
          if (mounted) setState(() => _wasNotThere = !isIn);
        },
      )
    else if (_wasNotThere)
      LineComes(
        child: Notice(kind: NoticeKind.success, text: texts.wrongRideKept),
      ),
  ];

  /// Which answer is on its way, and whether the yes has arrived while this page was open.
  bool? _saying;
  bool _hasConfirmed = false;

  /// Whether the customer wanted to get out here.
  Future<void> _say({required bool isTrue}) async {
    if (_isSending) return;
    setState(() {
      _isSending = true;
      _saying = isTrue;
      _failure = null;
    });
    final answer = await widget.session.sayWhyStopped(
      isTrue: isTrue,
      key: _objection.keyFor('${widget.ride.id} $isTrue'),
    );
    if (!mounted) return;
    setState(() {
      _isSending = false;
      _saying = null;
      if (answer is! Failed) _hasConfirmed = isTrue;
      _failure = answer is Failed<CustomerRide> ? answer : null;
    });
  }

  Future<void> _again() async {
    setState(() => _isSending = true);
    await widget.onAgain();
    if (mounted) setState(() => _isSending = false);
  }

  @override
  Widget build(BuildContext context) {
    final ride = widget.ride;
    final texts = Texts.of(context);
    final phone = widget.session.kept.home?.supportPhone;
    final call = phone == null
        ? null
        : Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => dial(phone));
    final attention = Nothing.icon(context, LookIcons.attention);
    return switch (ride.stage) {
      RideStage.noShow || RideStage.cancelled when ride.ending != null => CustomerEnded(
        ride: ride,
        onDone: widget.onDone,
        onObject: widget.onPenalty,
        notices: _question(texts),
      ),
      RideStage.completed when ride.stop != null => _stopped(context, texts, call),
      RideStage.completed => _done(context, texts, phone),
      RideStage.noCar => _over(
        context,
        picture: CarSide(ride.type, width: 170, isGrey: true),
        title: texts.noCar,
        text: texts.noCarWhat,
        buttons: [
          Button(text: texts.tryAgain, busy: _isSending, onPress: _again),
          if (ride.type == CarType.taxi)
            Button(
              text: texts.tryPrivate,
              kind: ButtonKind.secondary,
              onPress: () => widget.onOrder(type: CarType.private, isFromHere: false),
            ),
          if (phone != null)
            Button(text: texts.callToOrder, kind: ButtonKind.call, onPress: () => dial(phone)),
        ],
      ),
      RideStage.noShow => _over(
        context,
        picture: attention,
        title: texts.noShow,
        text: texts.noShowWhat(texts.minutes(max(1, ride.waited.inMinutes))),
        buttons: [
          Button(text: texts.orderNew, onPress: () => widget.onOrder(isFromHere: false)),
          ?call,
        ],
      ),
      _ when ride.stop?.reason == 'car_broken' => _over(
        context,
        picture: attention,
        title: texts.brokenCar,
        text: texts.brokenCarWhat,
        buttons: [
          Button(text: texts.orderFromHere, onPress: () => widget.onOrder(isFromHere: true)),
          ?call,
        ],
      ),
      _ when ride.endedBy == 'customer' => _over(
        context,
        picture: attention,
        title: texts.rideStopped,
        text: texts.rideStoppedWhat,
        buttons: [
          Button(text: texts.orderNew, onPress: () => widget.onOrder(isFromHere: true)),
          ?call,
        ],
      ),
      _ => _over(
        context,
        picture: attention,
        title: texts.rideCancelled,
        text: texts.rideCancelledWhat,
        buttons: [
          Button(text: texts.orderNew, onPress: () => widget.onOrder(isFromHere: false)),
          ?call,
        ],
      ),
    };
  }

  Widget _over(
    BuildContext context, {
    required Widget picture,
    required String title,
    required String text,
    required List<Widget> buttons,
  }) => PaperPage(
    top: PageTop(onBack: widget.onDone),
    isMiddle: true,
    foot: buttons,
    children: [
      ..._question(Texts.of(context)),
      Column(
        spacing: 14,
        children: [
          picture,
          Semantics(
            liveRegion: true,
            child: MergeSemantics(
              child: Column(
                spacing: LookSpace.tight,
                children: [
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: LookType.cardTitle.copyWith(color: _ink(context)),
                  ),
                  Text(
                    text,
                    textAlign: TextAlign.center,
                    style: LookType.text.copyWith(color: _softInk(context)),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ],
  );

  static Color _ink(BuildContext context) => _colours(context).ink;
  static Color _softInk(BuildContext context) => _colours(context).soft;
  static LookColours _colours(BuildContext context) =>
      Theme.brightnessOf(context) == Brightness.dark ? LookColours.night : LookColours.day;

  Widget _stopped(BuildContext context, Texts texts, Widget? call) {
    final ride = widget.ride;
    final receipt = ride.receipt;
    final stop = ride.stop!;
    final isTheirWish = stop.reason == 'customer_wants_out';
    final rule = stopRuleOf(texts, ride.terms, ride.way);
    final asks = isTheirWish && stop.isAsked && !stop.isDisputed;
    final journey = JourneyCard(
      from: ride.from.name ?? texts.placeOnMap,
      to: placeText(texts, ride.to),
      moves: false,
    );
    return PaperPage(
      foot: [
        // The question is the one thing to press, and whoever does not answer may still leave.
        if (!asks) ?call,
        Button(
          text: asks ? texts.skipQuestion : texts.done,
          kind: asks ? ButtonKind.quiet : ButtonKind.main,
          onPress: widget.onDone,
        ),
      ],
      children: [
        PageTitle(texts.stoppedBefore),
        ..._question(texts),
        if (stop.isDisputed)
          LineComes(
            key: const ValueKey('kept'),
            child: Notice(kind: NoticeKind.success, text: texts.objectionKept),
          )
        else if (asks)
          Notice(kind: NoticeKind.warning, text: texts.didYouWantOut)
        else if (_hasConfirmed)
          LineComes(
            key: const ValueKey('confirmed'),
            child: Notice(kind: NoticeKind.success, text: texts.wantedOutKept),
          )
        else if (isTheirWish && rule == null)
          Notice(
            kind: NoticeKind.warning,
            text: texts.saidYouWantedOut,
            action: (text: _isSending ? texts.loading : texts.notTrue, onPress: () => _say(isTrue: false)),
          ),
        if (_failure case final failure?)
          LineComes(
            child: Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
          ),
        if (asks) ...[
          Button(
            text: texts.yesWantedOut,
            kind: ButtonKind.secondary,
            busy: _saying ?? false,
            onPress: () => unawaited(_say(isTrue: true)),
          ),
          Button(
            text: texts.noNotWantedOut,
            kind: ButtonKind.secondary,
            busy: _saying == false,
            onPress: () => unawaited(_say(isTrue: false)),
          ),
        ],
        // Whoever is asked sees with the question what they paid.
        if (!asks) journey,
        PaperCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              NameAndValue(texts.rideNumber, ride.number, isLtr: true),
              if (!asks) NameAndValue(texts.why, isTheirWish ? texts.youWantedOut : texts.carBroke),
              if (rule != null && isTheirWish)
                if (stop.agreedPrice case final agreed?) NameAndValue(texts.agreedPrice, amount(agreed)),
              NameAndValue(
                rule == null
                    ? texts.drivenPrice
                    : isTheirWish
                    ? texts.priceAfterStop
                    : texts.price,
                amount(ride.bill.price),
              ),
              ..._besidePrice(texts, ride.bill).map((line) => NameAndValue(line.$1, line.$2)),
              if (receipt != null) NameAndValue(texts.captainReceived, amount(receipt.received)),
            ],
          ),
        ),
        if (rule != null && isTheirWish) Say(rule.lines),
        if (asks) journey,
        if (receipt != null && receipt.received != ride.cash) _otherAmount(texts),
        if (ride.discount case final its?) Say(leftWords(texts, its)),
      ],
    );
  }

  /// Nothing waits beside what this ride collected.
  bool get _isQuits {
    final penalties = widget.session.cases.penalties;
    return penalties.objected.isEmpty && penalties.open.every((one) => one.isCollecting);
  }

  /// What changes the cash beside the price, as on every page before.
  static List<(String, String)> _besidePrice(Texts texts, Bill bill) => [
    if (bill.waiting > 0) (texts.waitingWord, plus(bill.waiting)),
    if (bill.discount > 0) (texts.discountFromTeam, minus(bill.discount)),
    if (bill.penalties > 0) (texts.penaltyForCaptains(max(1, bill.count)), plus(bill.penalties)),
  ];

  Widget _otherAmount(Texts texts) {
    final phone = widget.session.kept.home?.supportPhone;
    return Notice(
      kind: NoticeKind.warning,
      text: texts.otherAmount,
      action: phone == null ? null : (text: texts.otherAmountCall, onPress: () => dial(phone)),
    );
  }

  Widget _done(BuildContext context, Texts texts, String? phone) {
    final ride = widget.ride;
    final received = ride.receipt?.received ?? ride.cash;
    final lines = [
      (texts.to, placeText(texts, ride.to)),
      (texts.price, amount(ride.bill.price)),
      ..._besidePrice(texts, ride.bill),
      (texts.captainReceived, amount(received)),
      (texts.rideNumber, ltr(ride.number)),
    ];
    final words = LookType.screenTitle.copyWith(color: LookColours.day.onBrand);
    return YellowPage(
      child: PaperPage(
        colour: LookColours.day.brand,
        foot: [
          if (_canRate && _rating.stars > 0 && !ride.isRated)
            Button(
              text: texts.sendRating,
              kind: ButtonKind.onBrand,
              busy: _rating.isSending,
              offline: widget.session.isOffline,
              onPress: _rating.send,
            )
          else
            Button(
              text: _canRate && !ride.isRated ? texts.later : texts.done,
              kind: ButtonKind.onBrand,
              onPress: widget.onDone,
            ),
        ],
        children: [
          const Center(child: _Brakes()),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 9,
            children: [
              _Word(texts.sloganStart, words, after: const Duration(milliseconds: 950)),
              _Word(texts.sloganEnd, words, after: const Duration(milliseconds: 1250)),
            ],
          ),
          Semantics(
            // Said at once, not when the paper has come out.
            container: true,
            excludeSemantics: true,
            label: [for (final (name, value) in lines) '$name: $value'].join('\n'),
            child: Printed(
              child: BlankTicket(children: [for (final (name, value) in lines) NameAndValue(name, value)]),
            ),
          ),
          ..._question(texts, yes: ButtonKind.onBrand),
          if (received != ride.cash) _otherAmount(texts),
          if (ride.bill.penalties > 0 && received >= ride.cash)
            Text(
              [
                texts.penaltyReaches(max(1, ride.bill.count), amount(ride.bill.penalties)),
                if (_isQuits) texts.nothingLeftOnYou,
              ].join(' '),
              textAlign: TextAlign.center,
              style: LookType.strong.copyWith(color: LookColours.day.onBrand),
            ),
          if (ride.discount case final its?)
            Text(
              leftWords(texts, its),
              textAlign: TextAlign.center,
              style: LookType.strong.copyWith(color: LookColours.day.onBrand),
            ),
          if (_canRate)
            RateBoxComes(
              after: LookMotion.rateComesLate,
              child: RateBox(
                draft: _rating,
                question: ride.captain == null
                    ? texts.howWas(texts.theCaptain)
                    : texts.howWasRideWith(ride.captain!.firstName),
                isOfCaptain: true,
                isGiven: ride.isRated,
                thanks: texts.ratingReachesCaptain,
                isOnYellow: true,
              ),
            ),
        ],
      ),
    );
  }
}

/// The noon arrives, and the road under it comes to a stop.
class _Brakes extends StatelessWidget {
  const _Brakes();

  @override
  Widget build(BuildContext context) => Column(
    spacing: LookSpace.close,
    children: [
      Once(
        after: waitOf(context),
        duration: LookMotion.pops,
        curve: spring,
        builder: (passed, mark) => Transform.translate(
          offset: Offset(90 * (1 - passed), 0),
          child: Transform.rotate(angle: .1 * (1 - passed), child: mark),
        ),
        child: PassengerMark(colour: LookColours.day.onBrand, width: 84),
      ),
      Once(
        after: const Duration(milliseconds: 200),
        duration: LookMotion.roadBrakes,
        curve: const Cubic(.15, .7, .25, 1),
        builder: (passed, _) => CustomPaint(size: const Size(210, 5), painter: _Road(-660 * (1 - passed))),
      ),
    ],
  );
}

class _Road extends CustomPainter {
  _Road(this.from);
  final double from;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.clipRect(Offset.zero & size);
    for (var x = from % 44 - 44; x < size.width; x += 44) {
      canvas.drawRect(Rect.fromLTWH(x, 0, 24, size.height), Paint()..color = LookColours.day.onBrand);
    }
  }

  @override
  bool shouldRepaint(_Road old) => old.from != from;
}

class _Word extends StatelessWidget {
  const _Word(this.text, this.style, {required this.after});
  final String text;
  final TextStyle style;
  final Duration after;

  @override
  Widget build(BuildContext context) => Once(
    after: after,
    duration: LookMotion.wordComes,
    curve: spring,
    builder: (passed, word) => Opacity(
      opacity: passed.clamp(0, 1),
      child: Transform.translate(offset: Offset(0, 26 * (1 - passed)), child: word),
    ),
    child: Text(text, style: style),
  );
}
