import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show CaseRide, Complaint;

import '../amount.dart';
import '../api.dart';
import '../arrive.dart';
import '../customer/pieces.dart';
import '../customer/places.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../penalties/words.dart' show penaltyClosed;
import '../syrian_time.dart';
import '../theme.dart';
import 'case_keeper.dart';

/// What a customer and a captain can complain about, as they read it.
const kindsOfCustomer = ['paid_more', 'captain_rude', 'driving', 'other'];
const kindsOfCaptain = ['customer_behaviour', 'car_damage', 'other'];
String kindWord(Texts texts, String kind) => switch (kind) {
  'paid_more' => texts.kindPaidMore,
  'captain_rude' => texts.kindCaptainRude,
  'driving' => texts.kindDriving,
  'customer_behaviour' => texts.kindBehaviour,
  'car_damage' => texts.kindDamage,
  _ => texts.kindOther,
};

/// Why something did not arrive, and what to do now.
String caseFailure(Texts texts, Failed<Object?> failed) => switch (failed) {
  Refused(:final problem) when problem.code == 'complaint_closed' => switch (problem.reason) {
    'late' => texts.complaintTooLate,
    _ => texts.complaintNotNow,
  },
  Refused(:final problem) when problem.code == 'amount_not_allowed' && problem.reason == 'whole_tens' =>
    texts.endsWithZero,
  Refused(:final problem) when problem.code == 'penalty_closed' => penaltyClosed(texts, problem.reason),
  _ => failureText(texts, failed),
};

/// What the network or the server says about something that is typed here. The words stay in any case.
class SendTrouble extends StatelessWidget {
  const SendTrouble(this.who, this.what, {super.key});
  final WhoHasCases who;
  final String what;

  static bool isShown(WhoHasCases who, String what) => who.isOffline || who.cases.troubleWith(what) != null;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final trouble = who.cases.troubleWith(what);
    return LineComes(
      child: who.isOffline
          ? Notice(key: const ValueKey('offline'), kind: NoticeKind.offline, text: texts.wordsStayHere)
          : Notice(key: ObjectKey(trouble), kind: NoticeKind.error, text: caseFailure(texts, trouble!)),
    );
  }
}

/// From where to where, for a ride that somebody is asked about.
class CaseJourney extends StatelessWidget {
  const CaseJourney(this.ride, {super.key});
  final CaseRide ride;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    return JourneyCard(
      from: placeText(texts, Place.fromJson(ride.from.toJson())),
      to: placeText(texts, Place.fromJson(ride.to.toJson())),
      moves: false,
    );
  }
}

/// When a ride was: its day, and from which hour to which.
(String day, String hours)? timesOf(Texts texts, CaseRide ride, DateTime now) =>
    switch ((ride.startedAt, ride.endedAt)) {
      (final from?, final to?) => (
        syrianDay(texts, from, now),
        '${syrianTime(from)} ${texts.untilHour} ${syrianTime(to)}',
      ),
      (_, final to?) => (syrianDay(texts, to, now), syrianTime(to)),
      _ => null,
    };

/// Where something stands, in the middle of a card: a mark, one sentence and what follows from it.
class StandsNow extends StatelessWidget {
  const StandsNow({required this.icon, required this.title, this.text, this.isGood = false, super.key});
  final LookShape icon;
  final String title;
  final String? text;

  /// Something came back to whoever reads it.
  final bool isGood;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 22),
      decoration: BoxDecoration(
        color: isGood ? colours.goodGround : colours.card,
        borderRadius: const BorderRadius.all(LookCorner.card),
      ),
      child: Column(
        spacing: LookSpace.tight,
        children: [
          ExcludeSemantics(
            child: Pops(
              child: Container(
                width: LookSize.touch,
                height: LookSize.touch,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, color: LookColours.day.brand),
                child: LookIcon(icon, colour: LookColours.day.onBrand),
              ),
            ),
          ),
          Semantics(
            liveRegion: true,
            child: MergeSemantics(
              child: Column(
                spacing: LookSpace.tight,
                children: [
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: LookType.cardTitle.copyWith(color: colours.ink),
                  ),
                  if (text case final text?)
                    Text(
                      text,
                      textAlign: TextAlign.center,
                      style: LookType.text.copyWith(color: colours.ink),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// What happened one after the other, and what has not happened yet.
class HappenedSoFar extends StatelessWidget {
  const HappenedSoFar(this.steps, {super.key});
  final List<({String title, String text, bool isDone})> steps;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return PaperCard(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (at, step) in steps.indexed)
            Stack(
              children: [
                if (at < steps.length - 1)
                  PositionedDirectional(
                    start: 5,
                    top: 24,
                    bottom: 0,
                    width: 2,
                    child: ColoredBox(color: colours.line),
                  ),
                PositionedDirectional(
                  start: 0,
                  top: 8,
                  child: Container(
                    width: 12,
                    height: 12,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: step.isDone ? colours.brand : colours.card,
                      border: Border.all(color: step.isDone ? colours.ink : colours.edge, width: 2),
                    ),
                  ),
                ),
                Padding(
                  padding: EdgeInsetsDirectional.only(start: 24, bottom: at < steps.length - 1 ? 18 : 0),
                  child: MergeSemantics(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 2,
                      children: [
                        Text(
                          step.title,
                          style: LookType.strong.copyWith(color: step.isDone ? colours.ink : colours.soft),
                        ),
                        Text(step.text, style: LookType.label.copyWith(color: colours.soft)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

/// Words that somebody else wrote or that a question begins with.
class SaidByOther extends StatelessWidget {
  const SaidByOther({required this.title, required this.text, super.key});
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      padding: const EdgeInsets.all(LookSpace.near),
      decoration: BoxDecoration(
        color: colours.infoGround,
        borderRadius: const BorderRadius.all(LookCorner.field),
      ),
      child: MergeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 2,
          children: [
            Text(title, style: LookType.strong.copyWith(color: colours.ink)),
            Text(text, style: LookType.text.copyWith(color: colours.ink)),
          ],
        ),
      ),
    );
  }
}

/// The name of a field that stands above it. The field says it itself to a screen reader.
class Named extends StatelessWidget {
  const Named(this.name, {required this.child, super.key});
  final String name;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: LookSpace.tight,
    children: [
      ExcludeSemantics(
        child: Text(name, style: LookType.label.copyWith(color: coloursOf(context).ink)),
      ),
      child,
    ],
  );
}

/// An amount of whole pounds among other fields of a page, typed on the keyboard of the phone.
class AmountField extends StatefulWidget {
  const AmountField({
    required this.label,
    required this.controller,
    required this.isWrong,
    required this.isLocked,
    super.key,
  });
  final String label;
  final TextEditingController controller;
  final bool isWrong;
  final bool isLocked;

  /// What is typed, in minor units.
  static int? read(String text) => text.isEmpty ? null : int.tryParse(text)! * 100;

  @override
  State<AmountField> createState() => _AmountFieldState();
}

class _AmountFieldState extends State<AmountField> {
  static const _most = 5;
  final _focus = FocusNode();

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  /// A keyboard may write the digits of Arabic or of Persian.
  static String _digitsOf(String text) => [
    for (final sign in text.runes)
      if (sign >= 0x30 && sign <= 0x39)
        String.fromCharCode(sign)
      else if (sign >= 0x660 && sign <= 0x669)
        '${sign - 0x660}'
      else if (sign >= 0x6f0 && sign <= 0x6f9)
        '${sign - 0x6f0}',
  ].join();

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return ListenableBuilder(
      listenable: _focus,
      builder: (context, _) => Container(
        constraints: const BoxConstraints(minHeight: 72),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near),
        decoration: BoxDecoration(
          color: colours.card,
          borderRadius: const BorderRadius.all(LookCorner.field),
          border: Border.all(
            color: widget.isWrong
                ? colours.bad
                : _focus.hasFocus
                ? colours.ink
                : colours.edge,
            width: widget.isWrong || _focus.hasFocus ? 2.5 : 1.5,
          ),
        ),
        child: Row(
          spacing: LookSpace.close,
          children: [
            Expanded(
              child: MergeSemantics(
                child: Semantics(
                  label: widget.label,
                  child: TextField(
                    controller: widget.controller,
                    focusNode: _focus,
                    readOnly: widget.isLocked,
                    keyboardType: TextInputType.number,
                    textInputAction: TextInputAction.next,
                    inputFormatters: [
                      TextInputFormatter.withFunction((old, now) {
                        final typed = _digitsOf(now.text).replaceFirst(RegExp(r'^0+(?=\d)'), '');
                        if (typed.length > _most) return old;
                        return typed == now.text
                            ? now
                            : TextEditingValue(
                                text: typed,
                                selection: TextSelection.collapsed(offset: typed.length),
                              );
                      }),
                    ],
                    style: LookType.screenTitle.copyWith(color: colours.ink),
                    cursorColor: colours.ink,
                    decoration: InputDecoration(
                      isCollapsed: true,
                      border: InputBorder.none,
                      contentPadding: const EdgeInsets.symmetric(vertical: LookSpace.close),
                      hintText: '0',
                      hintStyle: LookType.screenTitle.copyWith(color: colours.soft),
                    ),
                  ),
                ),
              ),
            ),
            ExcludeSemantics(
              child: Text(currency, style: LookType.strong.copyWith(color: colours.ink)),
            ),
          ],
        ),
      ),
    );
  }
}

/// A discount that waits, or what it does to a price.
class DiscountCard extends StatelessWidget {
  const DiscountCard({required this.title, required this.text, super.key});
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return MergeSemantics(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        decoration: BoxDecoration(
          color: colours.goodGround,
          borderRadius: const BorderRadius.all(LookCorner.card),
        ),
        child: Row(
          spacing: 14,
          children: [
            if (!hasLargeText(context)) LookIcon(LookIcons.discount, colour: colours.good, size: 28),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: colours.ink)),
                  Text(text, style: LookType.small.copyWith(color: colours.ink)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// An amount that is taken off or comes on top, with its sign before the digits.
String minus(int minor) => '${ltr(digits(-minor))}\u00a0$currency';
String plus(int minor) => '${ltr('+${digits(minor)}')}\u00a0$currency';

/// Until when we answer this one, for a sentence.
String answerBy(Texts texts, Complaint one, DateTime now) => syrianDeadline(texts, one.answerBy, now);
