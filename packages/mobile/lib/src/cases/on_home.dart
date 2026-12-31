import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CasesWarning, Complaint;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../sheet.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'case_keeper.dart';
import 'lost_item.dart';
import 'pieces.dart';

/// What waits for whoever opens the app: a question first, then what was decided, then what somebody forgot.
List<Widget> casesOnHome(BuildContext context, WhoHasCases who, {required ValueChanged<String> onCase}) {
  final texts = Texts.of(context);
  final cases = who.cases;
  return [
    // On top until it was read (AC-11 of S-026).
    if (cases.warning case final warning?)
      LineComes(
        key: ValueKey('warning ${warning.id}'),
        child: YellowTile(
          icon: LookIcons.attention,
          title: texts.warningFromTeam,
          text: texts.readBeforeNext,
          onPress: () => unawaited(showWarning(context, who, warning)),
        ),
      ),
    for (final one in cases.asked)
      LineComes(
        key: ValueKey('asked ${one.id}'),
        child: YellowTile(
          icon: LookIcons.messages,
          title: texts.askAboutRideNumber(ltr(one.ride.number)),
          text: texts.answerBefore(syrianDeadline(texts, one.asked!.until, who.now)),
          onPress: () => onCase(one.id),
        ),
      ),
    for (final one in cases.closed)
      LineComes(
        key: ValueKey('closed ${one.id}'),
        child: Group(
          children: [
            LineRow(
              icon: _icon(one),
              title: _decision(texts, one, isCustomer: who.isCustomer),
              text: texts.readReason,
              isWarning: !one.isMine && one.refund != null && one.takenBack == null,
              onPress: () => onCase(one.id),
            ),
          ],
        ),
      ),
    if (!who.isCustomer)
      for (final one in cases.lostItems)
        LineComes(key: ValueKey('lost ${one.id}'), child: LostItemQuestion(who, one)),
  ];
}

LookShape _icon(Complaint one) => one.isMine
    ? (one.refund == null
          ? LookIcons.check
          : one.takenBack == null
          ? LookIcons.discount
          : LookIcons.attention)
    : one.refund == null
    ? LookIcons.check
    : LookIcons.attention;

String _decision(Texts texts, Complaint one, {required bool isCustomer}) => switch (one.refund) {
  final refund? when !one.isMine && one.takenBack != null => texts.backToYou(amount(refund)),
  final refund? when !one.isMine => texts.deductedNotice(amount(refund)),
  final refund? when one.isMine && isCustomer =>
    one.takenBack == null ? texts.discountMade(amount(refund)) : texts.discountUndone(amount(refund)),
  _ when one.isMine =>
    isCustomer ? texts.complaintAnsweredNotice(ltr(one.number)) : texts.problemAnswered(ltr(one.number)),
  _ => texts.closedNothingNotice(ltr(one.ride.number)),
};

/// A warning in the words that were sent (RIDE-40).
Future<void> showWarning(BuildContext context, WhoHasCases who, CasesWarning warning) {
  final texts = Texts.of(context);
  return showSheet<void>(
    context,
    title: texts.warningFromTeam,
    children: (context) => [
      Container(
        padding: const EdgeInsets.all(LookSpace.near),
        decoration: BoxDecoration(
          color: coloursOf(context).warnGround,
          borderRadius: const BorderRadius.all(LookCorner.field),
        ),
        child: Text(warning.words, style: LookType.cardTitle.copyWith(color: coloursOf(context).ink)),
      ),
      Text(switch ((
        texts.dayAndTime(syrianDay(texts, warning.at, who.now), syrianTime(warning.at)),
        warning.ride,
      )) {
        (final at, final ride?) => texts.warningBy(warning.by, at, ltr(ride)),
        // The team saw something by itself, and no complaint led to it.
        (final at, null) => texts.warningByAlone(warning.by, at),
      }, style: LookType.label.copyWith(color: coloursOf(context).soft)),
      ListenableBuilder(
        listenable: who,
        builder: (context, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: [
            if (SendTrouble.isShown(who, 'warning')) SendTrouble(who, 'warning'),
            Button(
              text: texts.iReadIt,
              busy: who.cases.isSending('warning'),
              offline: who.isOffline,
              onPress: () => unawaited(
                who.cases.readWarning(warning.id).then((isRead) {
                  if (isRead && context.mounted) Navigator.of(context).pop();
                }),
              ),
            ),
          ],
        ),
      ),
    ],
  );
}

/// The complaint that stands on a past ride.
class ComplaintLine extends StatelessWidget {
  const ComplaintLine(this.who, this.one, {required this.onPress, super.key});
  final WhoHasCases who;
  final Complaint one;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final by = answerBy(texts, one, who.now);
    final isClosed = one.state.toJson() == 'closed';
    return LineRow(
      icon: LookIcons.messages,
      title: who.isCustomer
          ? texts.yourComplaint(ltr(one.number))
          : isClosed
          ? texts.problemAnswered(ltr(one.number))
          : texts.problemArrived(ltr(one.number)),
      text: switch (one) {
        _ when isClosed && one.refund != null && one.takenBack == null => texts.discountMade(
          amount(one.refund!),
        ),
        _ when isClosed => who.isCustomer ? texts.complaintAnswered : texts.readReason,
        _ when one.isLate => texts.complaintIsLate,
        _ => who.isCustomer ? texts.complaintIsLooked(by) : texts.problemAnswerBy(by),
      },
      onPress: onPress,
    );
  }
}
