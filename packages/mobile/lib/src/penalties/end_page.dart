import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;

import '../arrive.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/ride.dart';
import '../customer/ride_page.dart' show Lands;
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../ticket.dart';
import 'paper.dart';

/// Nobody drove: what happened, minute by minute, and what it costs (RIDE-30, RIDE-31). For both sides.
class EndedPage extends StatelessWidget {
  const EndedPage({
    required this.title,
    required this.text,
    required this.rows,
    required this.stubTitle,
    required this.stubText,
    required this.sum,
    required this.foot,
    this.say,
    this.notices = const [],
    super.key,
  });
  final String title;
  final String text;
  final List<Minute> rows;

  /// Null as long as nobody knows what it costs. Then the paper has no stub.
  final String? stubTitle;
  final String stubText;
  final int sum;
  final String? say;

  /// What the other side wrote that did not arrive, and the like.
  final List<Widget> notices;
  final List<Widget> foot;

  @override
  Widget build(BuildContext context) => Arriving(
    after: waitOf(context),
    builder: (context, part) => PaperPage(
      foot: foot,
      children: [
        part(
          Semantics(
            liveRegion: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                PageTitle(title),
                Text(text, style: LookType.text.copyWith(color: coloursOf(context).soft)),
              ],
            ),
          ),
        ),
        ...notices,
        if (stubTitle case final stubTitle?)
          StubPaper(title: stubTitle, text: stubText, sum: sum, children: [Minutes(rows)])
        else
          Lands(child: BlankTicket(children: [Minutes(rows)])),
        // Below the paper, so it comes when that lies there and not through it.
        if (say case final say?)
          Arriving(
            after: waitOf(context) + LookMotion.ticketLands ~/ 2,
            builder: (context, part) => part(Say(say)),
          ),
      ],
    ),
  );
}

/// The same for the customer.
class CustomerEnded extends StatelessWidget {
  const CustomerEnded({
    required this.ride,
    required this.onDone,
    required this.onObject,
    this.notices = const [],
    super.key,
  });
  final CustomerRide ride;
  final VoidCallback onDone;

  /// To the page of the penalty, where they can object.
  final ValueChanged<RidePenalty> onObject;
  final List<Widget> notices;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ending = ride.ending!;
    final penalty = ending.penalty;
    final name = ride.captain?.firstName ?? texts.theCaptain;
    final isNoShow = ride.stage == RideStage.noShow;
    final why = ending.why?.toJson();
    return EndedPage(
      title: isNoShow ? texts.nameLeftWithoutYou(name) : texts.rideWasCancelled,
      text: penalty != null
          ? texts.minuteByMinute
          : ending.byTeam
          ? texts.cancelledByTeam
          : switch (why) {
              'late' => texts.cancelLateWhat(name),
              'just_accepted' => texts.cancelledInTime,
              'not_nearer' => texts.cancelledFar,
              _ => texts.youPayNothing,
            },
      rows: _rows(texts, name, isNoShow: isNoShow, isLate: why == 'late', isPaid: penalty != null),
      stubTitle: penalty == null ? texts.youPayWord : texts.penaltyFor(name),
      stubText: penalty == null ? texts.nothingOnYou : texts.cashWithNext,
      sum: penalty?.amount ?? 0,
      say: penalty == null ? null : texts.heGetsItWhole,
      notices: notices,
      foot: [
        Button(text: texts.done, onPress: onDone),
        if (penalty != null)
          Button(
            text: penalty.objection == null ? texts.notTrueObject : texts.openObjection,
            kind: ButtonKind.quiet,
            onPress: () => onObject(RidePenalty.fromJson(penalty.toJson())),
          ),
      ],
    );
  }

  List<Minute> _rows(
    Texts texts,
    String name, {
    required bool isNoShow,
    required bool isLate,
    required bool isPaid,
  }) {
    final (accepted, arrived) = (ride.cameTo(RideStage.accepted), ride.cameTo(RideStage.arrived));
    final ended = ride.cameTo(ride.stage);
    final promised = ride.promisedAt;
    final decides = isPaid ? MinuteKind.decides : MinuteKind.past;
    final after = accepted == null || ended == null ? null : ended.difference(accepted).inMinutes;
    return [
      if (accepted != null) minute(syrianTime(accepted), texts.stepAccepted(name)),
      if (isLate && promised != null) minute(syrianTime(promised), texts.stepLateFor, MinuteKind.decides),
      if (arrived != null)
        minute(
          syrianTime(arrived),
          ride.from.name == null ? texts.stepCame : texts.stepCameTo(ride.from.name!),
        ),
      if (ended != null)
        minute(
          syrianTime(ended),
          isNoShow
              ? texts.stepWaitedLeft(texts.minutes(ride.waited.inMinutes.clamp(1, 600)))
              : ride.ending!.byTeam
              ? texts.stepTeamCancelled
              : isLate || after == null
              ? texts.stepCancelled
              : after < 1
              ? texts.stepCancelledSoon
              // Whole minutes alone would say that it was still free.
              : after == ride.terms?.freeCancelMinutes
              ? texts.stepCancelledJustAfter(texts.minutes(after))
              : texts.stepCancelledAfter(texts.minutes(after)),
          decides,
        ),
    ];
  }
}
