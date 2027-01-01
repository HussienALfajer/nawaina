import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../cases/case_keeper.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../pressable.dart';
import '../syrian_time.dart';
import '../theme.dart';

/// What is owed, for whoever opens the app. [onAll] leads a customer to all of them, and a captain to the balance.
List<Widget> penaltiesOnHome(
  BuildContext context,
  WhoHasCases who, {
  required ValueChanged<String> onOne,
  required VoidCallback onAll,
}) => who.isCustomer ? _ofCustomer(context, who, onOne, onAll) : _ofCaptain(context, who, onOne, onAll);

Widget _line(
  String key,
  LookShape icon,
  String title,
  String text,
  VoidCallback onPress, {
  bool isGood = false,
}) => LineComes(
  key: ValueKey(key),
  child: LineRow(icon: icon, title: title, text: text, isAlone: true, isGood: isGood, onPress: onPress),
);

List<Widget> _ofCustomer(
  BuildContext context,
  WhoHasCases who,
  ValueChanged<String> onOne,
  VoidCallback onAll,
) {
  final texts = Texts.of(context);
  final penalties = who.cases.penalties;
  final open = penalties.open;
  final unpaid = open.length + penalties.objected.length;
  return [
    if (penalties.mustTalk)
      _line('owed', LookIcons.cash, texts.talkBeforeOrder, texts.unpaidPenalties(unpaid), onAll)
    else if (open.isNotEmpty)
      _line(
        'owed',
        LookIcons.cash,
        open.length == 1
            ? texts.onePenaltyOnYou(amount(penalties.owed))
            : texts.somePenaltiesOnYou(amount(penalties.owed)),
        texts.cashWithNext,
        onAll,
      ),
    for (final one in penalties.objected)
      _line(
        'objected ${one.id}',
        LookIcons.time,
        texts.lookAtObjection,
        texts.doNotPaySoMuch(amount(one.amount)),
        () => onOne(one.id),
      ),
    for (final one in penalties.news)
      if (one.state.toJson() == 'waived')
        _line(
          'waived ${one.id}',
          LookIcons.check,
          one.objection == null ? texts.penaltyWaivedByUs : texts.objectionTaken,
          texts.payNothingOf(amount(one.amount)),
          () => onOne(one.id),
          isGood: true,
        )
      else if (one.objection?.decision?.toJson() == 'kept')
        _line(
          'kept ${one.id}',
          LookIcons.information,
          texts.penaltyStays,
          texts.readReason,
          () => onOne(one.id),
        ),
  ];
}

List<Widget> _ofCaptain(
  BuildContext context,
  WhoHasCases who,
  ValueChanged<String> onOne,
  VoidCallback onAll,
) {
  final texts = Texts.of(context);
  final penalties = who.cases.penalties;
  final now = who.now;
  final news = penalties.news;
  final paid = [
    for (final one in news)
      if (one.state.toJson() == 'paid') one,
  ];
  final open = penalties.open;
  final asked = [
    for (final one in penalties.objected)
      if (penalties.isAsked(one)) one,
  ];
  return [
    for (final one in asked)
      LineComes(
        key: ValueKey('asked penalty ${one.id}'),
        child: YellowTile(
          icon: LookIcons.messages,
          title: texts.askAboutPenalty(ltr(one.ride.number)),
          text: texts.answerBefore(syrianDeadline(texts, one.objection!.asked!.until, now)),
          onPress: () => onOne(one.id),
        ),
      ),
    for (final one in paid)
      _line(
        'paid ${one.id}',
        LookIcons.cash,
        texts.penaltyCame(amount(one.amount)),
        texts.penaltyCameWhat(ltr(one.ride.number)),
        () {
          unawaited(penalties.read(one.id));
          onAll();
        },
        isGood: true,
      ),
    for (final one in news)
      if (one.state.toJson() == 'waived' || one.objection?.decision?.toJson() == 'kept')
        LineComes(
          key: ValueKey('decided ${one.id}'),
          child: _Decided(one, onRead: () => unawaited(penalties.read(one.id))),
        ),
    for (final one in penalties.objected)
      if (!asked.contains(one))
        _line(
          'objected ${one.id}',
          LookIcons.time,
          texts.nameObjects(one.name),
          one.objection!.isLate
              ? texts.nameObjectsLate
              : texts.nameObjectsWhat(syrianDeadline(texts, one.objection!.answerBy, now)),
          onAll,
        ),
    if (open.isNotEmpty)
      _line(
        'open',
        LookIcons.time,
        open.length == 1
            ? texts.penaltyIsRecorded(amount(penalties.owed))
            : texts.penaltiesRecorded(amount(penalties.owed)),
        texts.comesWhenItIsPaid,
        onAll,
      ),
  ];
}

/// A captain reads how we decided, in our own words, and puts it away.
class _Decided extends StatelessWidget {
  const _Decided(this.one, {required this.onRead});
  final RidePenalty one;
  final VoidCallback onRead;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isWaived = one.state.toJson() == 'waived';
    final reason = one.objection?.reason ?? one.reason ?? '';
    final number = ltr(one.ride.number);
    return PaperCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: LookSpace.close,
        children: [
          if (!hasLargeText(context))
            Padding(
              padding: const EdgeInsets.only(top: 9),
              child: LookIcon(LookIcons.information, colour: colours.ink),
            ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                MergeSemantics(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isWaived ? texts.penaltyDoesNotCome(number) : texts.penaltyStaysYours(number),
                        style: LookType.strong.copyWith(color: colours.ink),
                      ),
                      Text(
                        !isWaived
                            ? reason
                            : one.objection == null
                            ? texts.weWaivedIt(reason)
                            : texts.weTookObjection(one.name, reason),
                        style: LookType.small.copyWith(color: colours.soft),
                      ),
                    ],
                  ),
                ),
                UnderlinedAction(texts.understood, colour: colours.ink, onPress: onRead),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
