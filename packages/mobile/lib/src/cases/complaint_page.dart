import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show Complaint;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../bone.dart';
import '../button.dart';
import '../customer/pieces.dart';
import '../customer/turning.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
import '../syrian_time.dart';
import 'case_keeper.dart';
import 'pieces.dart';

/// One complaint, for whoever wrote it and for whoever is asked about it (RIDE-38, RIDE-40).
class ComplaintPage extends StatefulWidget {
  const ComplaintPage({
    required this.who,
    required this.id,
    required this.onTeam,
    required this.onBack,
    this.onOrder,
    this.balance,
    super.key,
  });
  final WhoHasCases who;
  final String id;
  final VoidCallback onTeam;
  final VoidCallback onBack;

  /// To the next ride, which is cheaper now. Only a customer has that.
  final VoidCallback? onOrder;

  /// What a captain has now, after something was taken.
  final String? balance;

  @override
  State<ComplaintPage> createState() => _ComplaintPageState();
}

class _ComplaintPageState extends State<ComplaintPage> {
  /// Off work nobody tells the phone that something was decided.
  static const _asksAgain = Duration(seconds: 30);
  late final Timer _timer;
  Failed<Complaint>? _failure;

  WhoHasCases get _who => widget.who;

  @override
  void initState() {
    super.initState();
    _who.cases.forgetTrouble(CaseKeeper.answerTo(widget.id));
    _timer = Timer.periodic(_asksAgain, (_) {
      if (!_who.isOffline && _who.cases.complaint(widget.id)?.state.toJson() != 'closed') {
        unawaited(_ask());
      }
    });
    unawaited(_ask());
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  Future<void> _ask() async {
    final answer = await _who.cases.ask(widget.id);
    if (mounted) setState(() => _failure = answer is Failed<Complaint> ? answer : null);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final one = _who.cases.complaint(widget.id);
    if (one == null) return _notHere(texts);
    final isClosed = one.state.toJson() == 'closed';
    if (isClosed && !_who.isOffline) {
      // It was seen.
      WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_who.cases.read(one.id)));
    }
    final page = one.isMine
        ? _Mine(this, one, key: const ValueKey('mine'))
        : isClosed
        ? _Decided(this, one, key: const ValueKey('decided'))
        : _who.cases.isAsked(one) && !one.asked!.isAnswered
        ? _Asked(this, one, key: const ValueKey('asked'))
        : _Answered(this, one, key: const ValueKey('answered'));
    return page;
  }

  Widget _notHere(Texts texts) => PaperPage(
    top: PageTop(onBack: widget.onBack),
    children: [
      if (_who.isOffline)
        Notice(kind: NoticeKind.offline, text: texts.caseNotHere)
      else if (_failure case final failure?)
        Notice(
          kind: NoticeKind.error,
          text: failureText(texts, failure),
          action: (text: texts.retry, onPress: () => unawaited(_ask())),
        )
      else
        const _Loading(),
    ],
  );
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) => const Bones(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        PaperCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              Bone(style: LookType.cardTitle, share: .7),
              Bone(style: LookType.text, share: .5),
            ],
          ),
        ),
        PaperCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.tight,
            children: [
              Bone(style: LookType.strong, share: .4),
              Bone(style: LookType.label, share: .6),
              Bone(style: LookType.strong, share: .4),
              Bone(style: LookType.label, share: .5),
            ],
          ),
        ),
      ],
    ),
  );
}

/// Whoever wrote it reads where it stands, step by step.
class _Mine extends StatelessWidget {
  const _Mine(this.page, this.one, {super.key});
  final _ComplaintPageState page;
  final Complaint one;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = page._who;
    final now = who.now;
    final isCustomer = who.isCustomer;
    final isClosed = one.state.toJson() == 'closed';
    final by = answerBy(texts, one, now);
    final refund = one.takenBack == null ? one.refund : null;
    final StandsNow stands;
    if (isClosed && one.takenBack != null) {
      stands = StandsNow(
        icon: LookIcons.attention,
        title: texts.discountUndone(amount(one.refund ?? 0)),
        text: one.takenBack,
      );
    } else if (isClosed && refund != null) {
      stands = StandsNow(
        icon: LookIcons.discount,
        title: texts.discountMade(amount(refund)),
        text: texts.discountMadeWhat,
        isGood: true,
      );
    } else if (isClosed) {
      stands = StandsNow(
        icon: LookIcons.check,
        title: isCustomer ? texts.weClosedIt : texts.stepAnswer,
        text: one.reason,
      );
    } else if (one.isLate) {
      stands = StandsNow(icon: LookIcons.time, title: texts.weAreLate, text: texts.weAreLateWhat(by));
    } else {
      stands = StandsNow(
        icon: LookIcons.time,
        title: isCustomer ? texts.weLookAtIt : texts.weLookAtProblem,
        text: texts.weAnswerBy(by),
      );
    }
    final onOrder = refund != null && who.cases.discount > 0 ? page.widget.onOrder : null;
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(
          title: isCustomer ? texts.complaintTitle(ltr(one.number)) : texts.problemOfYours(ltr(one.number)),
          onBack: page.widget.onBack,
        ),
        foot: [if (onOrder != null) Button(text: texts.orderWithDiscount, onPress: onOrder)],
        children: [
          if (who.isOffline) part(Notice(kind: NoticeKind.offline, text: texts.shownAsKept)),
          part(
            LineComes(
              child: KeyedSubtree(key: ValueKey(stands.title), child: stands),
            ),
          ),
          part(HappenedSoFar(_steps(texts, isCustomer, isClosed, now))),
          part(
            Group(
              children: [
                LineRow(
                  icon: LookIcons.messages,
                  title: isClosed ? texts.disagree : texts.addSomething,
                  text: texts.writeToTeam,
                  onPress: page.widget.onTeam,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  List<({String title, String text, bool isDone})> _steps(
    Texts texts,
    bool isCustomer,
    bool isClosed,
    DateTime now,
  ) {
    final asked = one.asked;
    return [
      (
        title: isCustomer ? texts.stepArrived : texts.stepProblemArrived,
        text: [
          texts.dayAndTime(syrianDay(texts, one.madeAt, now), syrianTime(one.madeAt)),
          kindWord(texts, one.kind.toJson()),
          if (one.paid case final paid?) texts.paidSoMuch(amount(paid)),
        ].join(texts.comma),
        isDone: true,
      ),
      (
        title: isCustomer ? texts.stepAsked : texts.stepAskedCustomer,
        text: asked == null
            ? (isClosed ? texts.notAsked : texts.notHappenedYet)
            : asked.isAnswered
            ? texts.theyAnswered
            : isClosed || !page._who.cases.isAsked(one)
            ? texts.noAnswerInTime
            : texts.waitForAnswer(syrianDeadline(texts, asked.until, now)),
        isDone: asked != null,
      ),
      (
        title: texts.stepAnswer,
        text: isClosed
            ? [
                one.reason,
                if (one.refund != null && one.takenBack == null) texts.weApologise,
              ].nonNulls.join(' ')
            : texts.notHappenedYet,
        isDone: isClosed,
      ),
    ];
  }
}

/// We hear whoever was there before we decide anything.
class _Asked extends StatefulWidget {
  const _Asked(this.page, this.one, {super.key});
  final _ComplaintPageState page;
  final Complaint one;

  @override
  State<_Asked> createState() => _AskedState();
}

class _AskedState extends State<_Asked> {
  CaseKeeper get _cases => widget.page._who.cases;
  String get _what => CaseKeeper.answerTo(widget.one.id);
  late final _words = TextEditingController(text: _cases.draftOf(_what))..addListener(_onWords);

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  void _onWords() {
    _cases.write(_what, _words.text);
    setState(() {});
  }

  Future<void> _send() async {
    FocusManager.instance.primaryFocus?.unfocus();
    await _cases.answer(widget.one.id, _words.text);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = widget.page._who;
    final one = widget.one;
    final ride = one.ride;
    final times = timesOf(texts, ride, who.now);
    final paid = who.isCustomer ? null : one.paid;
    final isBusy = _cases.isSending(_what);
    final kind = kindWord(texts, one.kind.toJson());
    final chips = paid == null
        ? const <String>[]
        : [ride.cashDue == 0 ? texts.gotNothing : texts.gotOnly(amount(ride.cashDue)), texts.askedForMore];
    final name = chips.isEmpty ? texts.inYourWords : texts.orInYourWords;
    final missing = _words.text.trim().characters.length < 5
        ? (chips.isEmpty ? texts.writeWhatHappened : texts.chooseOrWrite)
        : null;
    final until = texts.timeToAnswer(syrianDeadline(texts, one.asked!.until, who.now));
    // In large letters it would leave the page no room beside the keyboard.
    final isLarge = hasLargeText(context);
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(title: texts.askAboutRide, onBack: widget.page.widget.onBack),
        foot: [
          Button(
            text: texts.sendMyAnswer,
            busy: isBusy,
            missing: missing,
            offline: missing == null && who.isOffline,
            onPress: () => unawaited(_send()),
          ),
          if (!isLarge) Say(until, isCentred: true),
        ],
        children: [
          part(CaseJourney(ride)),
          part(
            PaperCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  if (times case (final day, final hours)) NameAndValue(day, hours),
                  if (!who.isCustomer) ...[
                    NameAndValue(texts.lockedPrice, amount(ride.price - (ride.waiting ?? 0))),
                    if (ride.waiting case final waiting? when waiting > 0)
                      NameAndValue(texts.waitingWord, plus(waiting)),
                  ],
                  if (!who.isCustomer && ride.cashDue != ride.price)
                    NameAndValue(texts.hadToPayCash, amount(ride.cashDue)),
                  NameAndValue(texts.rideNumber, ride.number, isLtr: true),
                ],
              ),
            ),
          ),
          part(
            SaidByOther(
              title: who.isCustomer
                  ? texts.captainWroteUs(kind)
                  : paid != null
                  ? texts.customerSaidPaid(amount(paid))
                  : texts.customerWroteUs(kind),
              text: texts.hearYouFirst,
            ),
          ),
          if (isLarge) part(Say(until)),
          if (chips.isNotEmpty)
            part(
              Wrap(
                alignment: WrapAlignment.center,
                spacing: LookSpace.tight,
                runSpacing: LookSpace.tight,
                children: [
                  for (final words in chips)
                    Pill(
                      text: words,
                      isChosen: _words.text == words,
                      onPress: () {
                        if (!isBusy) _words.text = words;
                      },
                    ),
                ],
              ),
            ),
          part(
            Named(
              name,
              child: LongField(
                label: name,
                controller: _words,
                example: '',
                longest: 500,
                least: chips.isEmpty ? 4 : 3,
                isLocked: isBusy,
              ),
            ),
          ),
          if (SendTrouble.isShown(who, _what)) SendTrouble(who, _what),
        ],
      ),
    );
  }
}

/// The answer is with us, or its time is over.
class _Answered extends StatelessWidget {
  const _Answered(this.page, this.one, {super.key});
  final _ComplaintPageState page;
  final Complaint one;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final isAnswered = one.asked?.isAnswered ?? false;
    return PaperPage(
      top: PageTop(onBack: page.widget.onBack),
      isMiddle: true,
      foot: [
        Button(text: texts.done, onPress: page.widget.onBack),
        if (!isAnswered)
          Button(text: texts.writeToTeam, kind: ButtonKind.secondary, onPress: page.widget.onTeam),
      ],
      children: [
        LineComes(
          child: StandsNow(
            icon: isAnswered ? LookIcons.check : LookIcons.time,
            title: isAnswered ? texts.answerArrived : texts.timeIsOver,
            text: !isAnswered
                ? texts.answerTooLate
                : page._who.isCustomer
                ? texts.answerOfCustomerWhat
                : texts.answerOfCaptainWhat,
          ),
        ),
      ],
    );
  }
}

/// What came of what somebody else wrote. Every pound that was taken stands there with its reason (INV-4).
class _Decided extends StatelessWidget {
  const _Decided(this.page, this.one, {super.key});
  final _ComplaintPageState page;
  final Complaint one;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = page._who;
    final refund = one.refund;
    final back = one.takenBack;
    final ride = one.ride;
    final answer = one.asked?.answer;
    final StandsNow stands;
    if (who.isCustomer) {
      stands = StandsNow(icon: LookIcons.check, title: texts.weClosedIt, text: texts.answerOfCustomerWhat);
    } else if (refund == null) {
      stands = StandsNow(
        icon: LookIcons.check,
        title: texts.closedNothing,
        text: [one.reason, texts.nothingChanged].nonNulls.join(' '),
      );
    } else if (back != null) {
      stands = StandsNow(
        icon: LookIcons.success,
        title: texts.backToYou(amount(refund)),
        text: back,
        isGood: true,
      );
    } else {
      stands = StandsNow(
        icon: LookIcons.attention,
        title: texts.deductedFromYou(amount(refund)),
        text: [one.reason, texts.returnedAsDiscount].nonNulls.join(' '),
      );
    }
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(title: texts.complaintTitle(ltr(one.number)), onBack: page.widget.onBack),
        children: [
          if (who.isOffline) part(Notice(kind: NoticeKind.offline, text: texts.shownAsKept)),
          part(stands),
          part(
            PaperCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  NameAndValue(texts.rideNumber, ride.number, isLtr: true),
                  if (!who.isCustomer) ...[
                    if (ride.cashDue == ride.price && (ride.waiting ?? 0) == 0)
                      NameAndValue(texts.lockedPrice, amount(ride.price))
                    else
                      NameAndValue(texts.hadToPayCash, amount(ride.cashDue)),
                    if (refund != null) ...[
                      if (one.paid case final paid?) NameAndValue(texts.customerSaidHePaid, amount(paid)),
                      // Not after it was taken back: that was the mistake.
                      if (one.confirmed case final confirmed? when back == null)
                        NameAndValue(texts.weConfirmed, amount(confirmed)),
                    ],
                  ],
                  if (answer != null) NameAndValue(texts.yourAnswer, answer),
                  if (refund != null)
                    if (page.widget.balance case final balance?) NameAndValue(texts.balanceNow, balance),
                ],
              ),
            ),
          ),
          part(
            Group(
              children: [
                LineRow(
                  icon: LookIcons.messages,
                  title: texts.disagreeShort,
                  text: texts.writeToTeam,
                  onPress: page.widget.onTeam,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
