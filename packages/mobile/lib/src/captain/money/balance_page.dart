import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show BalanceLine, Shop;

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
import '../../pressable.dart';
import '../../sheet.dart';
import '../../syrian_time.dart';
import '../../theme.dart';
import '../session.dart';
import 'opening.dart';
import 'pieces.dart';
import 'purse.dart';

/// The balance with every line that made it (INV-4).
class BalancePage extends StatefulWidget {
  const BalancePage({required this.session, required this.onBack, super.key});
  final CaptainSession session;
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
    return Arriving(
      after: waitOf(context),
      builder: (context, one) => PaperPage(
        top: PageTop(title: texts.myBalance, onBack: widget.onBack),
        children: [
          if (_purse.waiting != null) WaitingLine(widget.session),
          one(
            BalanceHead(
              _purse.money!.balance,
              button: Button(
                text: texts.howToTopUp,
                kind: ButtonKind.onBrand,
                onPress: () => unawaited(_showShops(context, widget.session)),
              ),
            ),
          ),
          if (trouble != null && !isOffline)
            LineComes(
              child: Notice(
                kind: NoticeKind.error,
                text: texts.balanceFailed,
                action: (text: texts.retry, onPress: () => unawaited(_purse.askBalance())),
              ),
            ),
          if (statement == null)
            trouble != null || isOffline ? const SizedBox.shrink() : const _Loading()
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
                    ? const _Loading()
                    : UnderlinedAction(
                        texts.olderDays,
                        colour: coloursOf(context).ink,
                        onPress: () => unawaited(_purse.askOlder()),
                      ),
              ),
          ],
        ],
      ),
    );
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
    final isTopUp = line.kind.toJson() == 'topUp';
    return showSheet<void>(
      context,
      title: _nameOf(texts, line),
      children: (context) => [
        Say(when),
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.tight,
          children: [
            NameAndValue(isTopUp ? texts.youPaidCash : texts.theAmount, amount(line.amount)),
            if (isTopUp) ...[
              NameAndValue(texts.whoTookIt, line.shop!),
              NameAndValue(texts.whoConfirmed, texts.youYourself),
            ],
            Container(height: 1, color: coloursOf(context).line),
            NameAndValue(texts.balanceAfterIt, amount(line.balanceAfter)),
          ],
        ),
      ],
    );
  }
}

String _nameOf(Texts texts, BalanceLine line) => switch (line.kind.toJson()) {
  'topUp' => texts.topUpFrom(line.shop!),
  'commission' => texts.commissionOfRide,
  _ => texts.correctionOfBalance,
};

class _Loading extends StatelessWidget {
  const _Loading();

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
    final colours = coloursOf(context);
    final name = _nameOf(texts, line);
    final time = syrianTime(line.at);
    final sum = ltr('${line.amount > 0 ? '+' : ''}${digits(line.amount)}');
    return Pressable(
      label: [name, sum, time].join(texts.comma),
      onPress: onPress,
      isWide: true,
      child: Container(
        constraints: const BoxConstraints(minHeight: LookSize.row),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
        child: Row(
          spacing: LookSpace.close,
          children: [
            Expanded(
              child: Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: LookSpace.close,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(name, style: LookType.strong.copyWith(color: colours.ink)),
                      Text(time, style: LookType.small.copyWith(color: colours.soft)),
                    ],
                  ),
                  Text(
                    sum,
                    style: LookType.strong.copyWith(color: line.amount > 0 ? colours.good : colours.ink),
                  ),
                ],
              ),
            ),
            const Onward(),
          ],
        ),
      ),
    );
  }
}

// --- where to pay

Future<void> _showShops(BuildContext context, CaptainSession session) {
  final texts = Texts.of(context);
  unawaited(session.purse.askShops());
  return showSheet<void>(
    context,
    title: texts.howToTopUp,
    follows: (by: session, title: () => texts.howToTopUp),
    children: (context) => _shops(context, session),
  );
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
          : const _Loading()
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
        child: Notice(kind: NoticeKind.offline, text: texts.shopsOfLastTime),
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
  const _Shop(this.shop, {required this.now, required this.isFirst});
  final Shop shop;
  final DateTime now;
  final bool isFirst;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final (:isOpen, :words) = openingOf(texts, shop, now);
    const corners = BorderRadius.all(LookCorner.full);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: LookSpace.close),
      decoration: BoxDecoration(
        border: isFirst ? null : Border(top: BorderSide(color: colours.line)),
      ),
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: LookSpace.close,
        runSpacing: LookSpace.tight,
        children: [
          MergeSemantics(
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
          ),
          Pressable(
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
          ),
        ],
      ),
    );
  }
}
