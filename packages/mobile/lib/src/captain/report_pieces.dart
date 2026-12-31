import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../customer/phone.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../pressable.dart';
import '../sheet.dart';
import '../theme.dart';
import 'money/words.dart';
import 'reports.dart';
import 'session.dart';
import 'written_amount.dart';

/// Who has no answer yet reads that it arrived, also when the commission came back before.
String titleOfReport(Texts texts, Report report, Commission? its) => !report.isRefused && !report.isAccepted
    ? texts.reportSent
    : givenBack(its, report) > 0
    ? texts.reportYes
    : report.isRefused
    ? texts.reportNo
    : texts.reportTrue;

/// Beside our commission, once it came back.
String commissionAfter(Texts texts, Commission its, Report? report) =>
    givenBack(its, report) > 0 ? texts.nothingGivenBack : commissionWords(texts, its);

/// Where the report of a ride stands, and the whole answer of the team.
class ReportCard extends StatelessWidget {
  const ReportCard({required this.session, required this.report, required this.its, super.key});
  final CaptainSession session;
  final Report report;
  final Commission? its;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final back = givenBack(its, report);
    final phone = session.kept.home?.supportPhone;
    final title = titleOfReport(texts, report, its);
    final cut = its == null ? 0 : cutOf(its!, report);
    return LineComes(
      key: ValueKey(title),
      child: PaperCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.tight,
          children: [
            Semantics(
              liveRegion: true,
              child: Text(title, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
            ),
            Say(
              report.isRefused
                  ? report.words ?? ''
                  : report.isAccepted
                  ? back > 0
                        ? texts.reportYesWhat(amount(back))
                        : texts.reportTrueWhat
                  : cut > 0
                  ? texts.reportSentWhat(amount(cut))
                  : texts.reportSentFree,
            ),
            // Given back for another reason, which stands with the line of the balance.
            if (report.isRefused && back > 0) Say(texts.commissionBackAfterAll(amount(back))),
            if (hasStayed(its, report) && phone != null)
              Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
          ],
        ),
      ),
    );
  }
}

/// The receipt says that less was received than the price, and one press tells us.
class PaidLessCard extends StatelessWidget {
  const PaidLessCard({
    required this.session,
    required this.rideId,
    required this.price,
    this.isWhole = true,
    required this.received,
    required this.its,
    super.key,
  });
  final CaptainSession session;
  final String rideId;

  /// What the captain had to get in cash, and whether that is the whole price.
  final int price;
  final bool isWhole;
  final int received;
  final Commission? its;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final reports = session.reports;
    final rest = isWhole
        ? texts.restOfPrice(amount(price - received))
        : texts.restOfCash(amount(price - received));
    return LineComes(
      child: PaperCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.tight,
          children: [
            Text(texts.notPaidInFull, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
            Say(its != null && cutOf(its!, null) > 0 ? '$rest ${texts.weAskCustomer}' : rest),
            if (reports.troubleWith(rideId) case final trouble? when !session.isOffline) _Trouble(trouble),
            Button(
              text: texts.tellNawaina,
              kind: ButtonKind.onBrand,
              busy: reports.isSending(rideId),
              offline: session.isOffline,
              onPress: () => unawaited(reports.send(rideId, received)),
            ),
            if (!reports.isSending(rideId))
              Center(
                child: UnderlinedAction(
                  texts.correctReceived,
                  colour: coloursOf(context).ink,
                  onPress: () => unawaited(
                    showPaidLess(context, session, rideId: rideId, price: price, isWhole: isWhole),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Trouble extends StatelessWidget {
  const _Trouble(this.trouble);
  final Failed<Object?> trouble;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final isTooLate = Reports.isTooLate(trouble);
    return LineComes(
      key: ValueKey(trouble),
      child: Notice(
        kind: isTooLate ? NoticeKind.information : NoticeKind.error,
        text: isTooLate ? texts.reportTooLate : failureText(texts, trouble),
      ),
    );
  }
}

/// How much the customer paid. It stays open until we have it, so that nothing that was typed is lost.
Future<void> showPaidLess(
  BuildContext context,
  CaptainSession session, {
  required String rideId,
  required int price,

  /// Whether what had to be paid in cash is the whole price.
  bool isWhole = true,
}) {
  final texts = Texts.of(context);
  final reports = session.reports..forgetTrouble();
  return showSheet<void>(
    context,
    title: texts.howMuchPaid,
    follows: (by: session, title: () => texts.howMuchPaid),
    children: (context) {
      final trouble = reports.troubleWith(rideId);
      final isTooLate = Reports.isTooLate(trouble);
      return [
        WrittenAmount(
          about: (_) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              Say(
                isWhole ? texts.lockedPriceIs(amount(price)) : texts.cashShouldBe(amount(price)),
                isCentred: true,
              ),
              if (trouble != null && !session.isOffline) _Trouble(trouble),
            ],
          ),
          button: (minor) => isTooLate
              ? Button(
                  text: texts.done,
                  kind: ButtonKind.secondary,
                  onPress: () => Navigator.of(context).pop(),
                )
              : Button(
                  text: texts.tellNawaina,
                  busy: reports.isSending(rideId),
                  offline: session.isOffline,
                  missing: minor == null
                      ? texts.amountFirst
                      : minor >= price
                      ? texts.lessThanPrice
                      : null,
                  onPress: () => unawaited(_send(context, session, rideId, minor!)),
                ),
        ),
      ];
    },
  );
}

Future<void> _send(BuildContext context, CaptainSession session, String rideId, int minor) async {
  final route = ModalRoute.of(context);
  final isKnown = await session.reports.send(rideId, minor);
  // It may have been closed meanwhile, and then another page would go.
  if (isKnown && context.mounted && (route?.isCurrent ?? false)) Navigator.of(context).pop();
}
