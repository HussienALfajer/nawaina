import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;

import '../amount.dart';
import '../arrive.dart';
import '../button.dart';
import '../cases/case_keeper.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../customer/rolling.dart';
import '../customer/turning.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../pressable.dart';
import '../rows.dart';
import '../theme.dart';
import 'paper.dart';
import 'penalty_page.dart';
import 'words.dart';

/// What a customer owes captains: every one of them, why, and the way to object.
class OwedPage extends StatelessWidget {
  const OwedPage({required this.who, required this.onOne, required this.onBack, super.key});
  final WhoHasCases who;
  final ValueChanged<String> onOne;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final penalties = who.cases.penalties;
    final all = penalties.all;
    final owed = penalties.owed;
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(title: texts.penaltiesOnYou, onBack: onBack),
        isMiddle: all.isEmpty,
        children: [
          if (who.isOffline) part(Notice(kind: NoticeKind.offline, text: texts.shownAsKept)),
          if (all.isEmpty)
            part(
              Nothing(
                picture: Nothing.icon(context, LookIcons.success),
                title: texts.nothingOnYou,
                text: texts.nothingOwedWhat,
              ),
            )
          else if (owed > 0)
            part(
              MergeSemantics(
                child: Column(
                  children: [
                    Say(penalties.mustTalk ? texts.talkBeforeOrder : texts.youPayWithNext, isCentred: true),
                    Rolling(
                      owed,
                      from: owed,
                      style: LookType.price.copyWith(color: colours.ink),
                      end: currency,
                      endStyle: LookType.strong.copyWith(color: colours.ink),
                    ),
                  ],
                ),
              ),
            ),
          for (final one in all) part(_card(context, texts, one)),
        ],
      ),
    );
  }

  Widget _card(BuildContext context, Texts texts, RidePenalty one) {
    final state = one.state.toJson();
    final canObject = state == 'open' && one.objection == null;
    return PenaltyCard(
      one,
      now: who.now,
      note: switch (state) {
        'objected' => Notice(
          kind: NoticeKind.information,
          text: '${texts.lookAtObjection}. ${texts.doNotPayYet}',
        ),
        'waived' => Notice(
          kind: NoticeKind.success,
          text:
              '${one.objection == null ? texts.penaltyWaivedByUs : texts.objectionTaken}. ${texts.youPayNothing}',
        ),
        _ when one.isCollecting => Notice(kind: NoticeKind.information, text: texts.collectingNow),
        _ => null,
      },
      action: one.isCollecting
          ? null
          : Align(
              alignment: AlignmentDirectional.centerStart,
              child: UnderlinedAction(
                canObject ? texts.notCorrect : texts.openObjection,
                colour: coloursOf(context).ink,
                onPress: () => onOne(one.id),
              ),
            ),
    );
  }
}

/// Too many were not paid: they talk to us before the next order (RIDE-42). No blame, one call, and the way to object.
class TalkFirstPage extends StatelessWidget {
  const TalkFirstPage({
    required this.who,
    required this.phone,
    required this.onOne,
    required this.onTeam,
    required this.onBack,
    super.key,
  });
  final WhoHasCases who;

  /// Of our team.
  final String? phone;
  final ValueChanged<String> onOne;
  final VoidCallback onTeam;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final penalties = who.cases.penalties;
    final unpaid = [
      for (final one in penalties.all)
        if (const {'open', 'objected'}.contains(one.state.toJson())) one,
    ];
    final phone = this.phone;
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(onBack: onBack),
        foot: [
          if (phone != null)
            Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
          Button(
            text: texts.writeToUsShort,
            kind: phone == null ? ButtonKind.main : ButtonKind.quiet,
            onPress: onTeam,
          ),
        ],
        children: [
          part(
            Semantics(
              liveRegion: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [PageTitle(texts.talkFirst), Say(texts.talkFirstWhat(unpaid.length))],
              ),
            ),
          ),
          if (who.isOffline) part(Notice(kind: NoticeKind.offline, text: texts.shownAsKept)),
          StubPaper(
            title: texts.theSum,
            text: texts.cashForCaptains,
            sum: penalties.owed,
            children: [for (final one in unpaid) _Row(one, now: who.now, onPress: () => onOne(one.id))],
          ),
          part(Say(texts.oneIsWrong)),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.one, {required this.now, required this.onPress});
  final RidePenalty one;
  final DateTime now;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final why = whyOwed(texts, one);
    final text = one.state.toJson() == 'objected' ? texts.objectedNotCounted : whenOwed(texts, one, now);
    final sum = Text(amount(one.amount), style: LookType.strong.copyWith(color: colours.ink));
    return Pressable(
      label: [why, text, amount(one.amount)].join(texts.comma),
      onPress: onPress,
      isWide: true,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        child: Row(
          spacing: LookSpace.tight,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(why, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(text, style: LookType.small.copyWith(color: colours.soft)),
                  if (hasLargeText(context)) sum,
                ],
              ),
            ),
            if (!hasLargeText(context)) sum,
            const Onward(),
          ],
        ),
      ),
    );
  }
}
