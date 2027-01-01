import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show RidePenalty;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../cases/case_keeper.dart';
import '../cases/pieces.dart';
import '../customer/pieces.dart';
import '../customer/turning.dart';
import '../field.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../noon.dart';
import '../notice.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'paper.dart';
import 'penalty_keeper.dart';
import 'words.dart';

/// One penalty: the objection of the customer and what came of it, or the word of the captain who was asked (RIDE-42).
class PenaltyPage extends StatefulWidget {
  const PenaltyPage({
    required this.who,
    required this.id,
    required this.onTeam,
    required this.onBack,
    this.onDone,
    super.key,
  });
  final WhoHasCases who;
  final String id;
  final VoidCallback onTeam;
  final VoidCallback onBack;

  /// After it was read. Without it, back.
  final VoidCallback? onDone;

  @override
  State<PenaltyPage> createState() => _PenaltyPageState();
}

class _PenaltyPageState extends State<PenaltyPage> {
  static const _asksAgain = Duration(seconds: 30);
  late final Timer _timer;
  Failed<RidePenalty>? _failure;

  WhoHasCases get _who => widget.who;
  PenaltyKeeper get _penalties => _who.cases.penalties;

  @override
  void initState() {
    super.initState();
    _who.cases
      ..forgetTrouble(PenaltyKeeper.objectionTo(widget.id))
      ..forgetTrouble(PenaltyKeeper.answerAbout(widget.id));
    _timer = Timer.periodic(_asksAgain, (_) {
      if (!_who.isOffline && _penalties.one(widget.id)?.state.toJson() == 'objected') unawaited(_ask());
    });
    unawaited(_ask());
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  Future<void> _ask() async {
    final answer = await _penalties.ask(widget.id);
    if (mounted) setState(() => _failure = answer is Failed<RidePenalty> ? answer : null);
  }

  void _done() => (widget.onDone ?? widget.onBack)();

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final one = _penalties.one(widget.id);
    if (one == null) return _notHere(texts);
    final isOpen = one.state.toJson() == 'open';
    if (one.isNews && !_who.isOffline) {
      // It was seen.
      WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_penalties.read(one.id)));
    }
    if (!_who.isCustomer) {
      return _penalties.isAsked(one)
          ? _Words(this, one, key: const ValueKey('asked'))
          : _Answered(this, one, key: const ValueKey('answered'));
    }
    return isOpen && one.objection == null
        ? _Words(this, one, key: const ValueKey('objects'))
        : _Objection(this, one, key: const ValueKey('objection'));
  }

  Widget _notHere(Texts texts) => PaperPage(
    top: PageTop(onBack: widget.onBack),
    isMiddle: true,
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
        Waiting(texts.loading),
    ],
  );
}

/// What it is about, on one card.
class PenaltyCard extends StatelessWidget {
  const PenaltyCard(this.one, {required this.now, this.note, this.action, super.key});
  final RidePenalty one;
  final DateTime now;
  final Widget? note;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          MergeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: LookSpace.close,
                  children: [
                    Text(whyOwed(texts, one), style: LookType.strong.copyWith(color: coloursOf(context).ink)),
                    Text(
                      amount(one.amount),
                      style: LookType.cardTitle.copyWith(color: coloursOf(context).ink),
                    ),
                  ],
                ),
                Text(
                  whenOwed(texts, one, now),
                  style: LookType.small.copyWith(color: coloursOf(context).soft),
                ),
              ],
            ),
          ),
          ?note,
          ?action,
        ],
      ),
    );
  }
}

/// Somebody writes: a customer who objects, or a captain who was asked about it.
class _Words extends StatefulWidget {
  const _Words(this.page, this.one, {super.key});
  final _PenaltyPageState page;
  final RidePenalty one;

  @override
  State<_Words> createState() => _WordsState();
}

class _WordsState extends State<_Words> {
  CaseKeeper get _cases => widget.page._who.cases;
  bool get _isCustomer => widget.page._who.isCustomer;
  String get _what =>
      _isCustomer ? PenaltyKeeper.objectionTo(widget.one.id) : PenaltyKeeper.answerAbout(widget.one.id);
  late final _words = TextEditingController(text: _cases.draftOf(_what))..addListener(_onWords);

  /// The server takes 500, and the reason that was chosen stands before them.
  static const _longest = 460;

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  void _onWords() {
    _cases.write(_what, _words.text);
    setState(() {});
  }

  String get _reason => _cases.draftOf(PenaltyKeeper.reasonFor(widget.one.id));

  void _choose(String why) =>
      setState(() => _cases.write(PenaltyKeeper.reasonFor(widget.one.id), _reason == why ? '' : why));

  Future<void> _send() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final typed = _words.text.trim();
    if (_isCustomer) {
      final words = [_reason, typed].where((part) => part.isNotEmpty).join(Texts.of(context).comma);
      await widget.page._penalties.object(widget.one.id, words);
    } else {
      await widget.page._penalties.answer(widget.one.id, typed);
    }
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = widget.page._who;
    final one = widget.one;
    final isBusy = _cases.isSending(_what);
    final isShort = _words.text.trim().characters.length < 5;
    final missing = !_isCustomer
        ? (isShort ? texts.writeWhatHappened : null)
        : _reason.isEmpty && isShort
        ? texts.chooseWhy
        : null;
    final name = _isCustomer ? texts.writeWhatWeShouldKnow : texts.inYourWords;
    final until = switch (one.objection?.asked) {
      final asked? when !_isCustomer => texts.timeToAnswer(syrianDeadline(texts, asked.until, who.now)),
      _ => null,
    };
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(
          title: _isCustomer ? texts.objectionWord : texts.askAboutPenalty(ltr(one.ride.number)),
          onBack: widget.page.widget.onBack,
        ),
        foot: [
          Button(
            text: _isCustomer ? texts.sendObjection : texts.sendMyAnswer,
            busy: isBusy,
            missing: one.isCollecting ? texts.notNow : missing,
            offline: missing == null && !one.isCollecting && who.isOffline,
            onPress: () => unawaited(_send()),
          ),
          if (until != null && !hasLargeText(context)) Say(until, isCentred: true),
        ],
        children: [
          part(PenaltyCard(one, now: who.now)),
          if (one.isCollecting) Notice(kind: NoticeKind.information, text: texts.collectingNow),
          if (_isCustomer) ...[
            part(PageQuestion(texts.whatHappenedQuestion)),
            part(
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  for (final why in whysOf(texts, one))
                    Pill(
                      text: why,
                      isChosen: _reason == why,
                      onPress: () {
                        if (!isBusy) _choose(why);
                      },
                    ),
                ],
              ),
            ),
          ] else
            part(
              SaidByOther(
                title: isNoShow(one) ? texts.whatHappenedAtPickup : texts.whatHappenedOnWay,
                text: texts.hearYouPenalty(one.name),
              ),
            ),
          if (until != null && hasLargeText(context)) part(Say(until)),
          part(
            Named(
              name,
              child: LongField(
                label: name,
                controller: _words,
                example: '',
                longest: _longest,
                least: _isCustomer ? 2 : 4,
                isLocked: isBusy,
              ),
            ),
          ),
          if (_isCustomer) part(Say(texts.weSeeAndAsk)),
          if (SendTrouble.isShown(who, _what)) SendTrouble(who, _what),
        ],
      ),
    );
  }
}

/// A question inside a page.
class PageQuestion extends StatelessWidget {
  const PageQuestion(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(text, style: LookType.cardTitle.copyWith(color: coloursOf(context).ink)),
  );
}

/// Where the objection stands, and how it was decided, in the words of whoever decided.
class _Objection extends StatelessWidget {
  const _Objection(this.page, this.one, {super.key});
  final _PenaltyPageState page;
  final RidePenalty one;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final who = page._who;
    final now = who.now;
    final its = one.objection;
    final state = one.state.toJson();
    final reason = its?.reason ?? one.reason;
    final isKept = its?.decision?.toJson() == 'kept';
    final stands = switch (state) {
      'objected' => StandsNow(
        icon: LookIcons.time,
        title: (its?.isLate ?? false) ? texts.weAreLate : texts.lookAtObjection,
        text: texts.payNothingUntil,
      ),
      'waived' => StandsNow(
        icon: LookIcons.check,
        title: its?.decision == null ? texts.penaltyWaivedByUs : texts.youAreRight,
        text: texts.andPayNothing(reason ?? '').trim(),
        isGood: true,
      ),
      'open' => StandsNow(
        icon: LookIcons.information,
        title: texts.penaltyStays,
        text: texts.andPayWithNext(reason ?? '').trim(),
      ),
      'paid' => StandsNow(
        icon: LookIcons.check,
        title: isKept ? texts.penaltyStays : texts.penaltyPaidTitle,
        text: [if (isKept) ?reason, texts.nothingLeftOfIt].join(' '),
      ),
      _ => StandsNow(icon: LookIcons.check, title: texts.nothingOnYou, text: texts.penaltyIsOver),
    };
    final isObjected = state == 'objected';
    final rows = its == null
        ? const <Minute>[]
        : [
            if (its.words case final words?)
              minute(momentOf(texts, its.madeAt, now), texts.youWroteThat(words)),
            if (isObjected) ...[
              minute(texts.nowWord, texts.weLookAndAsk(one.name), MinuteKind.now),
              if (!its.isLate)
                minute(momentToCome(texts, its.answerBy, now), texts.answerBeforeThen, MinuteKind.comes),
            ] else if (its.closedAt case final closed?)
              minute(momentOf(texts, closed, now), texts.answerCame),
          ];
    return Arriving(
      after: waitOf(context),
      builder: (context, part) => PaperPage(
        top: PageTop(title: its == null ? null : texts.yourObjection, onBack: page.widget.onBack),
        foot: [Button(text: texts.done, onPress: page._done)],
        children: [
          if (who.isOffline) part(Notice(kind: NoticeKind.offline, text: texts.shownAsKept)),
          part(
            LineComes(
              child: KeyedSubtree(key: ValueKey(stands.title), child: stands),
            ),
          ),
          StubPaper(
            title: whyOwed(texts, one),
            text: texts.rideWithNumber(ltr(one.ride.number)),
            sum: one.amount,
            isStruck: state == 'waived',
            children: [if (rows.isNotEmpty) Minutes(rows)],
          ),
          if (!isObjected && its?.decision?.toJson() == 'kept')
            part(
              Group(
                children: [
                  LineRow(
                    icon: LookIcons.messages,
                    title: texts.disagree,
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

/// The answer of the captain is with us, or its time is over.
class _Answered extends StatelessWidget {
  const _Answered(this.page, this.one, {super.key});
  final _PenaltyPageState page;
  final RidePenalty one;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final isAnswered = one.objection?.asked?.isAnswered ?? false;
    final reason = one.objection?.reason ?? one.reason ?? '';
    final number = ltr(one.ride.number);
    return PaperPage(
      top: PageTop(onBack: page.widget.onBack),
      isMiddle: true,
      foot: [
        Button(text: texts.done, onPress: page._done),
        Button(text: texts.writeToTeam, kind: ButtonKind.secondary, onPress: page.widget.onTeam),
      ],
      children: [
        LineComes(
          child: switch (one.state.toJson()) {
            'objected' => StandsNow(
              icon: isAnswered ? LookIcons.check : LookIcons.time,
              title: isAnswered ? texts.answerArrived : texts.timeIsOver,
              text: isAnswered ? texts.answerOfCaptainWhat : texts.answerTooLate,
            ),
            'waived' => StandsNow(
              icon: LookIcons.information,
              title: texts.penaltyDoesNotCome(number),
              text: texts.weWaivedIt(reason).trim(),
            ),
            _ => StandsNow(
              icon: LookIcons.check,
              title: texts.penaltyStaysYours(number),
              text: [if (reason.isNotEmpty) reason, texts.comesWhenItIsPaid].join(' '),
            ),
          },
        ),
      ],
    );
  }
}
