import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../press_motion.dart';
import '../rows.dart';
import '../ticket.dart';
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
    super.key,
  });

  final CustomerSession session;
  final CustomerRide ride;
  final VoidCallback onDone;

  /// The same order once more, without another page. It answers when the order is on its way.
  final Future<void> Function() onAgain;

  /// The page of the price, from where the customer is now or from the same place.
  final void Function({CarType? type, bool isFromHere}) onOrder;

  @override
  State<EndPage> createState() => _EndPageState();
}

class _EndPageState extends State<EndPage> {
  final _objection = Intention();
  bool _isSending = false;
  Failed<Object?>? _failure;

  /// They were not in the car. The ride stays as it ended, and we look at it (D-057).
  bool _wasNotThere = false;

  List<Widget> _question(Texts texts, {ButtonKind yes = ButtonKind.secondary}) => [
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

  Future<void> _object() async {
    if (_isSending) return;
    setState(() {
      _isSending = true;
      _failure = null;
    });
    final answer = await widget.session.objectToStop(_objection.keyFor(widget.ride.id));
    if (!mounted) return;
    setState(() {
      _isSending = false;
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
    return PaperPage(
      foot: [
        ?call,
        Button(text: texts.done, onPress: widget.onDone),
      ],
      children: [
        PageTitle(texts.stoppedBefore),
        ..._question(texts),
        if (stop.isDisputed)
          LineComes(
            key: const ValueKey('kept'),
            child: Notice(kind: NoticeKind.success, text: texts.objectionKept),
          )
        else if (isTheirWish)
          Notice(
            kind: NoticeKind.warning,
            text: texts.saidYouWantedOut,
            action: (text: _isSending ? texts.loading : texts.notTrue, onPress: _object),
          ),
        if (_failure case final failure?)
          LineComes(
            child: Notice(kind: NoticeKind.error, text: failureText(texts, failure)),
          ),
        JourneyCard(from: ride.from.name ?? texts.placeOnMap, to: placeText(texts, ride.to), moves: false),
        PaperCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              NameAndValue(texts.rideNumber, ride.number, isLtr: true),
              NameAndValue(texts.why, isTheirWish ? texts.youWantedOut : texts.carBroke),
              NameAndValue(texts.drivenPrice, amount(ride.price)),
              if (receipt != null) NameAndValue(texts.captainReceived, amount(receipt.received)),
            ],
          ),
        ),
        if (receipt != null && receipt.received != ride.price) _otherAmount(texts),
      ],
    );
  }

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
    final received = ride.receipt?.received ?? ride.price;
    final lines = [
      (texts.to, placeText(texts, ride.to)),
      (texts.price, amount(ride.price)),
      (texts.captainReceived, amount(received)),
      (texts.rideNumber, ltr(ride.number)),
    ];
    final words = LookType.screenTitle.copyWith(color: LookColours.day.onBrand);
    return YellowPage(
      child: PaperPage(
        foot: [Button(text: texts.done, kind: ButtonKind.onBrand, onPress: widget.onDone)],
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
            child: _Printed(
              child: BlankTicket(children: [for (final (name, value) in lines) NameAndValue(name, value)]),
            ),
          ),
          ..._question(texts, yes: ButtonKind.onBrand),
          if (received != ride.price) _otherAmount(texts),
        ],
      ),
    );
  }
}

/// Runs once from the moment it appears.
class _Once extends StatelessWidget {
  const _Once({
    required this.after,
    required this.duration,
    required this.curve,
    required this.builder,
    this.child,
  });
  final Duration after;
  final Duration duration;
  final Curve curve;
  final Widget Function(double passed, Widget? child) builder;
  final Widget? child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: 0.0, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : after + duration,
    builder: (context, passed, child) => builder(
      passed >= 1
          ? 1
          : Interval(
              after.inMicroseconds / (after + duration).inMicroseconds,
              1,
              curve: curve,
            ).transform(passed),
      child,
    ),
    child: child,
  );
}

/// The noon arrives, and the road under it comes to a stop.
class _Brakes extends StatelessWidget {
  const _Brakes();

  @override
  Widget build(BuildContext context) => Column(
    spacing: LookSpace.close,
    children: [
      _Once(
        after: waitOf(context),
        duration: LookMotion.pops,
        curve: spring,
        builder: (passed, mark) => Transform.translate(
          offset: Offset(90 * (1 - passed), 0),
          child: Transform.rotate(angle: .1 * (1 - passed), child: mark),
        ),
        child: PassengerMark(colour: LookColours.day.onBrand, width: 84),
      ),
      _Once(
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
  Widget build(BuildContext context) => _Once(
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

/// The receipt comes out of a slot.
class _Printed extends StatelessWidget {
  const _Printed({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Container(
        height: 8,
        margin: const EdgeInsets.symmetric(horizontal: 4),
        decoration: BoxDecoration(
          color: LookColours.day.onBrand,
          borderRadius: const BorderRadius.all(LookCorner.full),
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14),
        child: ClipRect(
          child: _Once(
            after: const Duration(milliseconds: 1500),
            duration: LookMotion.receiptPrints,
            curve: const Cubic(.3, .1, .3, 1),
            builder: (passed, paper) =>
                FractionalTranslation(translation: Offset(0, passed - 1), child: paper),
            child: child,
          ),
        ),
      ),
    ],
  );
}
