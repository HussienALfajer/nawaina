import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Complaint, RideSummary;

import '../amount.dart';
import '../arrive.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/turning.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../sheet.dart';
import 'case_keeper.dart';
import 'cash_due.dart';
import 'pieces.dart';

/// What is it about? The first question. What a captain is owed has its own report, so it leads there.
Future<void> showKinds(
  BuildContext context, {
  required bool isCustomer,
  required ValueChanged<String> onKind,
  VoidCallback? onNotPaid,
}) {
  final texts = Texts.of(context);
  return showSheet<void>(
    context,
    title: texts.whatProblem,
    children: (context) => [
      Group(
        children: [
          if (onNotPaid != null)
            LineRow(
              icon: LookIcons.cash,
              title: texts.kindNotPaid,
              text: texts.notPaidWhat,
              onPress: () {
                Navigator.of(context).pop();
                onNotPaid();
              },
            ),
          for (final kind in isCustomer ? kindsOfCustomer : kindsOfCaptain)
            LineRow(
              icon: kind == 'paid_more' ? LookIcons.cash : LookIcons.attention,
              title: kindWord(texts, kind),
              onPress: () {
                Navigator.of(context).pop();
                onKind(kind);
              },
            ),
        ],
      ),
    ],
  );
}

/// What went wrong on a ride, in the words of whoever was there (RIDE-38). What was typed stays until it arrived.
class ComplainPage extends StatefulWidget {
  const ComplainPage({
    required this.who,
    required this.ride,
    required this.kind,
    required this.onSent,
    required this.onBack,
    super.key,
  });
  final WhoHasCases who;
  final RideSummary ride;
  final String kind;
  final ValueChanged<Complaint> onSent;
  final VoidCallback onBack;

  @override
  State<ComplainPage> createState() => _ComplainPageState();
}

class _ComplainPageState extends State<ComplainPage> {
  static const _longest = 500;
  static const _leastLetters = 5;

  CaseKeeper get _cases => widget.who.cases;
  String get _wordsPage => CaseKeeper.wordsAbout(widget.ride.id, widget.kind);
  String get _amountPage => CaseKeeper.amountAbout(widget.ride.id);
  String get _what => 'complain ${widget.ride.id}';
  bool get _isAboutMoney => widget.kind == 'paid_more';

  late final _words = TextEditingController(text: _cases.draftOf(_wordsPage))..addListener(_onTyped);
  late final _paid = TextEditingController(text: _cases.draftOf(_amountPage))..addListener(_onTyped);

  @override
  void initState() {
    super.initState();
    _cases.forgetTrouble(_what);
  }

  @override
  void dispose() {
    _words.dispose();
    _paid.dispose();
    super.dispose();
  }

  void _onTyped() {
    _cases.write(_wordsPage, _words.text);
    if (_isAboutMoney) _cases.write(_amountPage, _paid.text);
    if (mounted) setState(() {});
  }

  Future<void> _send() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final made = await _cases.complain(
      widget.ride.id,
      widget.kind,
      paid: _isAboutMoney ? AmountField.read(_paid.text) : null,
      words: _words.text,
    );
    if (made != null && mounted) widget.onSent(made);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = widget.who;
    final ride = widget.ride;
    final isBusy = _cases.isSending(_what);
    final paid = AmountField.read(_paid.text);
    final due = cashDueOf(ride);
    final bill = billOfSummary(ride);
    final isAbove = paid != null && paid > due;
    final isWhole = paid != null && (paid - due) % 1000 == 0;
    final used = ride.discount?.used ?? 0;
    final missing = _isAboutMoney
        ? (paid == null
              ? texts.writeHowMuch
              : !isAbove
              ? texts.notMoreThanDue
              : !isWhole
              ? texts.endsWithZero.replaceAll('.', '')
              : null)
        : _words.text.trim().characters.length < _leastLetters
        ? texts.writeWhatHappened
        : null;
    final about = _isAboutMoney ? texts.whatDidHeSay : texts.whatHappenedThere;
    final paidWords = ride.captain == null ? texts.howMuchPaidCaptain : texts.howMuchPaidTo(ride.captain!);
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: kindWord(texts, widget.kind), onBack: widget.onBack),
        foot: [
          Button(
            text: who.isCustomer ? texts.sendComplaint : texts.sendProblem,
            busy: isBusy,
            missing: missing,
            offline: missing == null && who.isOffline,
            onPress: () => unawaited(_send()),
          ),
        ],
        children: [
          if (_isAboutMoney) ...[
            one(
              Named(
                paidWords,
                child: AmountField(
                  label: paidWords,
                  controller: _paid,
                  isWrong: paid != null && !isAbove,
                  isLocked: isBusy,
                ),
              ),
            ),
            // Right below the field: with the keyboard open nobody sees further down.
            if (paid != null && !isAbove)
              LineComes(
                child: Notice(
                  kind: NoticeKind.information,
                  text: due == 0 ? texts.nothingWasDueSoWrite : texts.notAboveDue(amount(due)),
                ),
              ),
            one(
              PaperCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: LookSpace.tight,
                  children: [
                    NameAndValue(texts.lockedPrice, amount(bill.price)),
                    if (bill.waiting > 0) NameAndValue(texts.waitingWord, plus(bill.waiting)),
                    if (used > 0) NameAndValue(texts.yourDiscount, minus(used)),
                    if (bill.penalties > 0)
                      NameAndValue(texts.penaltyForCaptains(max(1, bill.count)), plus(bill.penalties)),
                    if (due != ride.price)
                      due == 0 ? Say(texts.nothingWasDue) : NameAndValue(texts.cashDueWas, amount(due)),
                    if (isAbove)
                      LineComes(child: NameAndValue(texts.youPaidMore, amount(paid - due), isLarge: true)),
                  ],
                ),
              ),
            ),
          ],
          one(
            Named(
              about,
              child: LongField(
                label: about,
                controller: _words,
                example: '',
                longest: _longest,
                least: _isAboutMoney ? 3 : 4,
                isLocked: isBusy,
              ),
            ),
          ),
          one(Say(who.isCustomer ? texts.whoReadsComplaint : texts.whoReadsProblem)),
          if (SendTrouble.isShown(who, _what)) SendTrouble(who, _what),
        ],
      ),
    );
  }
}
