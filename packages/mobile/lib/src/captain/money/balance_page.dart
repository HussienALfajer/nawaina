import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart'
    show
        AnnouncedTerms,
        Balance,
        BalanceFree,
        BalanceLine,
        BalanceStanding,
        CapsSoFar,
        CommissionTerms,
        RidePenalty,
        Shop;

import '../../amount.dart';
import '../../api.dart';
import '../../arrive.dart';
import '../../bone.dart';
import '../../button.dart';
import '../../customer/phone.dart';
import '../../customer/pieces.dart';
import '../../customer/turning.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../notice.dart';
import '../../press_motion.dart';
import '../../pressable.dart';
import '../../sheet.dart';
import '../../syrian_time.dart';
import '../../theme.dart';
import '../session.dart';
import 'calculation.dart';
import 'opening.dart';
import 'pieces.dart';
import 'purse.dart';
import 'words.dart';

/// The balance with every line that made it (INV-4).
class BalancePage extends StatefulWidget {
  const BalancePage({
    required this.session,
    required this.onBack,
    required this.onHelp,
    required this.onCase,
    required this.onPenalty,
    super.key,
  });
  final CaptainSession session;

  /// To the complaint behind a line.
  final ValueChanged<String> onCase;

  /// To one that we ask this captain about.
  final ValueChanged<String> onPenalty;

  /// To the page where somebody can be asked.
  final VoidCallback onHelp;
  final VoidCallback onBack;

  @override
  State<BalancePage> createState() => _BalancePageState();
}

class _BalancePageState extends State<BalancePage> {
  Purse get _purse => widget.session.purse;

  @override
  void initState() {
    super.initState();
    scheduleMicrotask(_purse.openBalance);
  }

  @override
  void dispose() {
    _purse.closeBalance();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final statement = _purse.statement;
    final trouble = _purse.balanceTrouble;
    final isOffline = widget.session.isOffline;
    final standing = _purse.standing;
    final isFree = standing?.isFree ?? false;
    final isPoor = standing?.isPoor ?? false;
    final announced = [
      for (final (from, changes) in _announced(texts, statement))
        Notice(kind: NoticeKind.information, text: texts.announcedFrom(from, changes)),
    ];
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.myBalance, onBack: widget.onBack),
        children: [
          if (_purse.aside != null) WaitingLine(widget.session),
          if (isFree)
            one(_FreeHead(standing!, _termsAfterwards(statement)))
          else ...[
            // Whoever gets no orders reads first why.
            if (!isPoor) ...announced.map(one),
            one(
              BalanceHead(
                _purse.money!.balance,
                isPoor: isPoor,
                text: standing == null ? null : _howFar(texts, standing),
                button: Button(
                  text: texts.howToTopUp,
                  kind: isPoor ? ButtonKind.main : ButtonKind.onBrand,
                  onPress: () => unawaited(showWhereToPay(context, widget.session)),
                ),
              ),
            ),
          ],
          if (isFree || isPoor) ...announced.map(one),
          if (trouble != null && !isOffline)
            LineComes(
              child: Notice(
                kind: NoticeKind.error,
                text: texts.balanceFailed,
                action: (text: texts.retry, onPress: () => unawaited(_purse.askBalance())),
              ),
            ),
          ..._notPaid(texts).map(one),
          if (statement == null)
            trouble != null || isOffline ? const SizedBox.shrink() : const MoneyLoading()
          else ...[
            if (isFree) ...[
              if (statement.free case final would?) one(_IfItCost(would)),
              one(_WhatComes(statement, standing!)),
              if (_purse.money!.balance != 0)
                one(PaperCard(child: NameAndValue(texts.balanceIsSafe, signed(_purse.money!.balance)))),
            ] else if (statement.caps case final caps?)
              one(_Caps(caps)),
          ],
          if (statement == null)
            const SizedBox.shrink()
          else if (statement.lines.isEmpty)
            one(
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.tight,
                children: [
                  SmallTitle(texts.everyInAndOut),
                  PaperCard(child: Say(texts.nothingInBalance)),
                ],
              ),
            )
          else ...[
            for (final (day, lines) in _days(texts, statement.lines))
              one(
                KeyedSubtree(
                  key: ValueKey(day),
                  child: Group(
                    title: day,
                    children: [
                      for (final line in lines)
                        _Line(line, onPress: () => unawaited(_showLine(context, line))),
                    ],
                  ),
                ),
              ),
            if (statement.next != null && !isOffline)
              Center(
                child: _purse.isAskingOlder
                    ? const MoneyLoading()
                    : UnderlinedAction(
                        texts.olderDays,
                        colour: coloursOf(context).ink,
                        onPress: () => unawaited(_purse.askOlder()),
                      ),
              ),
          ],
          if ((statement?.refund?.most ?? 0) > 0)
            Center(
              child: UnderlinedAction(
                texts.takeBalanceHome,
                colour: coloursOf(context).ink,
                onPress: () => unawaited(_showTakeHome(context, widget.session)),
              ),
            ),
        ],
      ),
    );
  }

  /// What customers still owe this captain. None of it is in the balance (MON-21).
  List<Widget> _notPaid(Texts texts) {
    final penalties = widget.session.cases.penalties;
    final all = [...penalties.open, ...penalties.objected];
    return [
      if (all.isNotEmpty)
        Group(
          title: texts.penaltiesNotPaid,
          children: [
            for (final one in all)
              _Owed(
                one,
                isLooked: penalties.objected.contains(one),
                onPress: penalties.isAsked(one) ? () => widget.onPenalty(one.id) : null,
              ),
          ],
        ),
    ];
  }

  static String _howFar(Texts texts, BalanceStanding standing) => standing.isPaused
      ? texts.ordersStoppedTopUp
      : standing.isBelowZero
      ? standing.ordersUntil(texts)
      : standing.isPoor
      ? texts.lastsTopUpSoon(standing.lasts(texts))
      : standing.lasts(texts);

  /// What is taken when the free period is over, as far as it is announced.
  static CommissionTerms? _termsAfterwards(Balance? statement) {
    final announced = statement?.announced ?? const <AnnouncedTerms>[];
    final next = announced.where((one) => !one.isFree).firstOrNull ?? announced.lastOrNull;
    return next?.terms ?? statement?.terms;
  }

  /// What was announced, each compared with what counts before it. A change during the free period begins with its end,
  /// because until then nothing is taken.
  static List<(String, String)> _announced(Texts texts, Balance? statement) {
    final all = <(String, String)>[];
    var before = statement?.terms;
    final lines = statement?.announced ?? const <AnnouncedTerms>[];
    for (final (at, next) in lines.indexed) {
      if (next.isFree && lines.skip(at + 1).any((later) => !later.isFree)) continue;
      final changes = before == null ? '' : changesIn(texts, before, next.terms);
      if (changes.isNotEmpty) all.add((syrianDayAndMonth(texts, next.from), changes));
      before = next.terms;
    }
    return all;
  }

  List<(String, List<BalanceLine>)> _days(Texts texts, List<BalanceLine> lines) {
    final days = <(String, List<BalanceLine>)>[];
    for (final line in lines) {
      final day = syrianDay(texts, line.at, widget.session.now);
      if (days.lastOrNull?.$1 != day) days.add((day, []));
      days.last.$2.add(line);
    }
    return days;
  }

  Future<void> _showLine(BuildContext context, BalanceLine line) {
    final texts = Texts.of(context);
    final when = texts.dayAndTime(syrianDay(texts, line.at, widget.session.now), syrianTime(line.at));
    final kind = line.kind.toJson();
    final isTopUp = kind == 'topUp';
    final isGone = line.isTakenBack ?? false;
    final ride = line.ride;
    if (ride != null && line.takesBack == null) {
      return showSheet<void>(
        context,
        title: _nameOf(texts, line),
        children: (context) => [
          Say(when),
          Values([
            ...calculationOf(texts, price: ride.price, its: Commission(ride.toJson())),
            const ThinLine(),
            NameAndValue(texts.balanceAfterIt, signed(line.balanceAfter)),
          ]),
          if (isGone)
            Notice(kind: NoticeKind.information, text: texts.commissionLineGone)
          else if (line.amount < 0)
            Center(
              child: UnderlinedAction(
                texts.askAboutThis,
                colour: coloursOf(context).link,
                onPress: () {
                  Navigator.of(context).pop();
                  widget.onHelp();
                },
              ),
            ),
        ],
      );
    }
    return showSheet<void>(
      context,
      title: _nameOf(texts, line),
      children: (context) => [
        Say(when),
        Values([
          NameAndValue(
            isTopUp
                ? texts.youPaidCash
                : kind == 'payout'
                ? texts.youReceivedCash
                : texts.theAmount,
            signed(kind == 'payout' ? -line.amount : line.amount),
          ),
          if (isTopUp) ...[
            NameAndValue(texts.whoTookIt, line.shop!),
            NameAndValue(texts.youConfirmed, syrianTime(line.at)),
          ] else if (kind == 'payout') ...[
            if (line.by case final by?) NameAndValue(texts.whoGaveIt, by),
            NameAndValue(texts.youConfirmed, syrianTime(line.at)),
          ] else ...[
            if (line.about case final its?) ...[
              NameAndValue(texts.rideNumber, its.ride, isLtr: true),
              if (its.complaint case final number?) NameAndValue(texts.complaintWord, number, isLtr: true),
            ],
            if (line.reason case final reason?) NameAndValue(texts.theReason, reason),
            if (line.by case final by?) NameAndValue(texts.whoWroteIt, by),
            if (line.approvedBy case final other?) NameAndValue(texts.whoApprovedIt, other),
          ],
          const ThinLine(),
          NameAndValue(texts.balanceAfterIt, signed(line.balanceAfter)),
        ]),
        if (isGone) Notice(kind: NoticeKind.information, text: texts.lineGone),
        if (line.about?.complaintId case final id?)
          Button(
            text: texts.openTheComplaint,
            kind: ButtonKind.secondary,
            onPress: () {
              Navigator.of(context).pop();
              widget.onCase(id);
            },
          ),
      ],
    );
  }
}

String _nameOf(Texts texts, BalanceLine line) => switch (line.kind.toJson()) {
  'topUp' => texts.topUpFrom(line.shop!),
  'commission' => line.ride?.to ?? texts.commissionOfRide,
  'payout' => texts.balanceGivenBack,
  'discount' => texts.lineOfDiscount,
  'penalty' => line.amount > 0 ? texts.linePenaltyIn : texts.linePenaltyOut,
  'refund' => line.amount > 0 ? texts.lineOfRefundBack : texts.lineOfRefund,
  // A kind that a newer server sends.
  final kind when kind != 'correction' => texts.correctionOfBalance,
  _ => switch (line.takesBack?.toJson()) {
    'topUp' => texts.topUpTakenBack(line.shop ?? ''),
    'commission' => texts.reportYes,
    'payout' => texts.payoutTakenBack,
    'refund' => texts.lineOfRefundBack,
    _ => line.amount > 0 ? texts.weAdded : texts.weDeducted,
  },
};

/// While nothing is taken: until when, in the place of the balance.
class _FreeHead extends StatelessWidget {
  const _FreeHead(this.standing, this.terms);
  final BalanceStanding standing;
  final CommissionTerms? terms;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final end = standing.freeUntil;
    return MoneyHead(
      title: texts.weTakeNothingFromYou,
      number: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          end == null ? texts.freeNow : texts.untilDate(lastFreeDay(texts, end)),
          style: LookType.panelTitle.copyWith(color: LookColours.day.onBrand),
        ),
      ),
      text: end != null
          ? texts.allPaidIsYours
          : switch (terms) {
              final terms? => texts.thenWeTake(percent(terms.rate)),
              _ => null,
            },
    );
  }
}

/// A title and what stands below it, on a card.
class _Card extends StatelessWidget {
  const _Card({required this.title, required this.values, required this.text});
  final String title;
  final List<Widget> values;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return PaperCard(
      child: Values([
        Semantics(
          header: true,
          child: Text(title, style: LookType.strong.copyWith(color: colours.ink)),
        ),
        ...values,
        Text(text, style: LookType.small.copyWith(color: colours.soft)),
      ]),
    );
  }
}

/// So that nobody is surprised by the first deduction (MON-10).
class _IfItCost extends StatelessWidget {
  const _IfItCost(this.would);
  final BalanceFree would;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return _Card(
      title: texts.ifItCost,
      values: [
        NameAndValue(texts.ridesThisMonth, texts.countOfRides(would.rides)),
        NameAndValue(texts.weWouldHaveTaken, amount(would.wouldBe)),
      ],
      text: texts.ifItCostWhat,
    );
  }
}

class _WhatComes extends StatelessWidget {
  const _WhatComes(this.statement, this.standing);
  final Balance statement;
  final BalanceStanding standing;

  /// The invented fare of the example.
  static const _fare = 150_00;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final next = (statement.announced ?? const []).where((one) => !one.isFree).firstOrNull;
    final terms = _BalancePageState._termsAfterwards(statement);
    if (terms == null) return const SizedBox.shrink();
    return _Card(
      title: next == null ? texts.whatChangesThen : texts.whatChangesOn(syrianDayAndMonth(texts, next.from)),
      values: [
        NameAndValue(texts.commissionOfEach, percent(terms.rate)),
        NameAndValue(
          texts.rideFor(amount(_fare)),
          texts.weTake(digits(min(_fare * terms.rate ~/ 10000, terms.capRide))),
        ),
        NameAndValue(texts.mostOfDay, amount(terms.capDay)),
      ],
      text: texts.noTopUpNow(signed(-terms.margin)),
    );
  }
}

/// How near the day and the month are to the most that is ever taken (CAP-11).
class _Caps extends StatelessWidget {
  const _Caps(this.caps);
  final CapsSoFar caps;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final CapsSoFar(:day, :month) = caps;
    return PaperCard(
      child: Values([
        for (final (name, one) in [(texts.commissionToday, day), (texts.commissionThisMonth, month)]) ...[
          NameAndValue(name, texts.takenOf(digits(one.taken), amount(one.cap))),
          _Bar(one.cap == 0 ? 1 : (one.taken / one.cap).clamp(0, 1).toDouble()),
        ],
        Text(
          month.taken >= month.cap
              ? texts.monthIsFullWhat
              : day.taken >= day.cap
              ? texts.dayIsFullWhat
              : texts.capsWhat,
          style: LookType.small.copyWith(color: coloursOf(context).soft),
        ),
      ]),
    );
  }
}

/// It grows from the start to where it is. The words above it say the same.
class _Bar extends StatelessWidget {
  const _Bar(this.share);
  final double share;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return ExcludeSemantics(
      child: ClipRRect(
        borderRadius: const BorderRadius.all(LookCorner.full),
        child: Container(
          height: LookSpace.tight,
          color: colours.line,
          child: TweenAnimationBuilder(
            tween: Tween(begin: 0.0, end: share),
            duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.digits,
            curve: comes,
            builder: (context, share, child) => Transform(
              alignment: AlignmentDirectional.centerStart.resolve(Directionality.of(context)),
              transform: Matrix4.diagonal3Values(share, 1, 1),
              child: child,
            ),
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: colours.ink,
                borderRadius: const BorderRadius.all(LookCorner.full),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class MoneyLoading extends StatelessWidget {
  const MoneyLoading({super.key});

  @override
  Widget build(BuildContext context) => Bones(
    child: PaperCard(
      child: Column(
        spacing: LookSpace.close,
        children: [
          for (var at = 0; at < 3; at += 1)
            const Column(
              children: [
                Bone(style: LookType.strong, share: .62),
                Bone(style: LookType.small, share: .24),
              ],
            ),
        ],
      ),
    ),
  );
}

class _Line extends StatelessWidget {
  const _Line(this.line, {required this.onPress});
  final BalanceLine line;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final name = _nameOf(texts, line);
    final time = [
      syrianTime(line.at),
      if (line.ride case final ride? when line.takesBack == null)
        texts.commissionFrom(percent(ride.rate), digits(ride.price)),
      if (line.about case final its?)
        its.complaint == null
            ? texts.lineAboutRide(ltr(its.ride))
            : texts.lineAboutComplaint(ltr(its.complaint!), ltr(its.ride)),
    ].join(texts.comma);
    final isGone = line.isTakenBack ?? false;
    return _Row(
      name,
      time,
      line.amount,
      isGone: isGone,
      more: isGone ? (line.ride == null ? texts.lineGone : texts.commissionLineGone) : null,
      onPress: onPress,
    );
  }
}

/// Something with its amount, which opens when there is more to read.
class _Row extends StatelessWidget {
  const _Row(this.name, this.text, this.amount, {required this.onPress, this.isGone = false, this.more});
  final String name;
  final String text;
  final int amount;
  final bool isGone;

  /// What only the look of it says.
  final String? more;
  final VoidCallback? onPress;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final sum = ltr('${amount > 0 ? '+' : ''}${digits(amount)}');
    final row = Container(
      constraints: const BoxConstraints(minHeight: LookSize.row),
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
      child: Row(
        spacing: LookSpace.close,
        children: [
          Expanded(
            child: BesideOrBelow(
              first: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(text, style: LookType.small.copyWith(color: colours.soft)),
                ],
              ),
              second: Text(
                sum,
                style: isGone
                    ? LookType.strong.copyWith(
                        color: colours.soft,
                        decoration: TextDecoration.lineThrough,
                        decorationColor: colours.soft,
                      )
                    : LookType.strong.copyWith(color: amount > 0 ? colours.good : colours.ink),
              ),
            ),
          ),
          if (onPress != null) const Onward(),
        ],
      ),
    );
    return switch (onPress) {
      null => MergeSemantics(child: row),
      final press => Pressable(
        label: [name, sum, text, ?more].join(Texts.of(context).comma),
        onPress: press,
        isWide: true,
        child: row,
      ),
    };
  }
}

/// A penalty that a customer has not paid yet.
class _Owed extends StatelessWidget {
  const _Owed(this.one, {required this.isLooked, required this.onPress});
  final RidePenalty one;
  final bool isLooked;
  final VoidCallback? onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return _Row(
      texts.nameAndRide(one.name, ltr(one.ride.number)),
      isLooked ? texts.weLookAtHis(one.name) : texts.comesWhenHePays,
      one.amount,
      onPress: onPress,
    );
  }
}

// --- home with what is left (CAP-25)

Future<void> _showTakeHome(BuildContext context, CaptainSession session) async {
  final texts = Texts.of(context);
  session.purse.openShops();
  await showSheet<void>(
    context,
    title: texts.takeHome,
    follows: (by: session, title: () => texts.takeHome),
    children: (context) {
      final purse = session.purse;
      final most = purse.statement?.refund?.most ?? 0;
      final balance = purse.statement?.balance ?? 0;
      final rest = balance - most;
      final offices = purse.shops?.where((one) => one.isOffice ?? false) ?? const <Shop>[];
      final phone = session.kept.home?.supportPhone;
      return [
        CashOnPaper(
          most,
          title: texts.youCanTake,
          text: rest >= _smallestNote
              ? texts.restIsGift(signed(balance))
              : rest > 0
              ? texts.restIsSmall(digits(rest))
              : texts.allWasPaidIn,
        ),
        Say(texts.comeToOffice),
        if (offices.isNotEmpty)
          Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: coloursOf(context).ground,
              borderRadius: const BorderRadius.all(LookCorner.card),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (at, one) in offices.indexed)
                  _Shop(one, now: session.now, isFirst: at == 0, isCalled: false),
              ],
            ),
          )
        else if (purse.isAskingShops)
          const MoneyLoading(),
        if (phone != null)
          Button(text: texts.callUs, kind: ButtonKind.call, onPress: () => unawaited(dial(phone))),
      ];
    },
  );
  session.purse.closeShops();
}

/// Cash is given back in notes.
const _smallestNote = 10_00;

// --- where to pay

Future<void> showWhereToPay(BuildContext context, CaptainSession session) async {
  final texts = Texts.of(context);
  session.purse.openShops();
  await showSheet<void>(
    context,
    title: texts.howToTopUp,
    follows: (by: session, title: () => texts.howToTopUp),
    children: (context) => _shops(context, session),
  );
  session.purse.closeShops();
}

List<Widget> _shops(BuildContext context, CaptainSession session) {
  final texts = Texts.of(context);
  final purse = session.purse;
  if (!purse.money!.topUpsOpen) {
    return [
      Notice(
        kind: NoticeKind.information,
        text: purse.money!.hasBegun ? texts.topUpsStopped : texts.topUpsNotBegun,
      ),
    ];
  }
  final now = session.now;
  final shops = purse.shops;
  final open = [...?shops?.where((one) => openingOf(texts, one, now).isOpen)];
  return [
    for (final (at, step) in [texts.payStep1, texts.payStep2, texts.payStep3].indexed)
      _Step('${at + 1}', step),
    if (shops == null)
      purse.shopsTrouble != null || session.isOffline
          ? LineComes(
              child: Notice(
                kind: session.isOffline ? NoticeKind.offline : NoticeKind.error,
                text: session.isOffline ? texts.retriesAlone : texts.shopsFailed,
                action: session.isOffline
                    ? null
                    : (text: texts.retry, onPress: () => unawaited(purse.askShops())),
              ),
            )
          : const MoneyLoading()
    else if (shops.isEmpty)
      Notice(kind: NoticeKind.information, text: texts.noShops)
    else
      Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: coloursOf(context).ground,
          borderRadius: const BorderRadius.all(LookCorner.card),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final (at, shop) in [...open, ...shops.where((one) => !open.contains(one))].indexed)
              _Shop(shop, now: now, isFirst: at == 0),
          ],
        ),
      ),
    if (shops != null && session.isOffline)
      LineComes(
        key: const ValueKey('offline'),
        child: Notice(kind: NoticeKind.offline, text: texts.shopsOfLastTime),
      )
    else if (shops != null && purse.shopsTrouble != null)
      LineComes(
        key: const ValueKey('trouble'),
        child: Notice(
          kind: NoticeKind.warning,
          text: texts.shopsNotRenewed,
          action: (text: texts.retry, onPress: () => unawaited(purse.askShops())),
        ),
      ),
  ];
}

class _Step extends StatelessWidget {
  const _Step(this.number, this.text);
  final String number;
  final String text;

  @override
  Widget build(BuildContext context) {
    final ink = coloursOf(context).ink;
    return MergeSemantics(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: LookSpace.tight,
        children: [
          Text(
            '$number.',
            style: LookType.text.copyWith(color: ink, fontWeight: LookType.strong.fontWeight),
          ),
          Expanded(
            child: Text(text, style: LookType.text.copyWith(color: ink)),
          ),
        ],
      ),
    );
  }
}

/// A shop with its hours, and a call before somebody drives there.
class _Shop extends StatelessWidget {
  const _Shop(this.shop, {required this.now, required this.isFirst, this.isCalled = true});
  final Shop shop;
  final DateTime now;
  final bool isFirst;

  /// Whether a call to it stands beside it.
  final bool isCalled;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final (:isOpen, :words) = openingOf(texts, shop, now);
    const corners = BorderRadius.all(LookCorner.full);
    final about = MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(shop.shop, style: LookType.strong.copyWith(color: colours.ink)),
          Text(shop.address, style: LookType.small.copyWith(color: colours.soft)),
          Row(
            mainAxisSize: MainAxisSize.min,
            spacing: LookSpace.tight,
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: isOpen ? colours.good : colours.edge,
                ),
              ),
              Flexible(
                child: Text(words, style: LookType.label.copyWith(color: colours.ink)),
              ),
            ],
          ),
        ],
      ),
    );
    final call = Pressable(
      label: texts.callShop(shop.shop),
      onPress: () => unawaited(dial(shop.phone)),
      corners: corners,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.touch),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.hair),
        decoration: BoxDecoration(
          borderRadius: corners,
          border: Border.all(color: colours.edge, width: 1.5),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: LookSpace.tight,
          children: [
            LookIcon(LookIcons.call, colour: colours.ink, size: 21),
            Text(texts.callIt, style: LookType.label.copyWith(color: colours.ink)),
          ],
        ),
      ),
    );
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
      decoration: BoxDecoration(
        border: isFirst ? null : Border(top: BorderSide(color: colours.line)),
      ),
      child: isCalled ? BesideOrBelow(first: about, second: call) : about,
    );
  }
}
