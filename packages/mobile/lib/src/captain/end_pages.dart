import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../arrive.dart';
import '../api.dart' show ltr;
import '../button.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart' show RideStage;
import '../customer/ride_page.dart' show YellowPage;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../once.dart';
import '../theme.dart';
import '../ticket.dart';
import 'pieces.dart';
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

  @override
  void initState() {
    super.initState();
    _timer = Timer(_counts, () => setState(() => _isCounted = true));
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final FinishedPage(:session, :ride) = widget;
    final received = ride.received ?? ride.price;
    final before = session.today(without: ride.id);
    final isDone = _isCounted || MediaQuery.disableAnimationsOf(context);
    final lines = [
      (texts.to, placeText(texts, ride.to)),
      (texts.received, amount(received)),
      if (received != ride.price) (texts.lockedPrice, amount(ride.price)),
      (texts.rideNumber, ltr(ride.number)),
    ];
    return YellowPage(
      child: Theme(
        data: themeOf(Brightness.light),
        child: PaperPage(
          foot: [
            Button(text: texts.goOnWorking, kind: ButtonKind.onBrand, onPress: widget.onGoOn),
            Button(text: texts.stopWork, kind: ButtonKind.secondary, onPress: widget.onStop),
          ],
          children: [
            Column(
              spacing: LookSpace.tight,
              children: [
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
            Printed(
              after: const Duration(milliseconds: 250),
              child: BlankTicket(
                children: [
                  for (final (name, value) in lines) NameAndValue(name, value),
                  Container(height: 1, color: LookColours.day.line),
                  Today(
                    isPlain: true,
                    received: before.received + (isDone ? received : 0),
                    count: before.count + (isDone ? 1 : 0),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// It ended before the destination. Every one of them says that it does not count against the captain.
class EndedPage extends StatelessWidget {
  const EndedPage({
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
        : ride.stage == RideStage.noShow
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
        if (wordOf(texts, session.said) case final said?)
          LineComes(
            key: ValueKey(said),
            child: Notice(kind: NoticeKind.information, text: said),
          ),
      ],
    );
  }
}
