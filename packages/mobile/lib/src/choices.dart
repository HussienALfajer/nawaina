import 'dart:math';

import 'package:flutter/widgets.dart';

import 'amount.dart';
import 'bone.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'pressable.dart';
import 'theme.dart';

class Choice<T> {
  const Choice({required this.value, required this.title, this.text, this.price, this.unavailable});

  final T value;
  final String title;

  /// One line that helps to choose.
  final String? text;

  /// In minor units. The number is the strongest thing on the card.
  final int? price;

  /// Why it cannot be chosen now.
  final String? unavailable;
}

/// Cards of which one is chosen: by a frame and a tick, never by colour alone.
class Choices<T> extends StatelessWidget {
  const Choices({required this.choices, required this.chosen, required this.onChoose, super.key});

  final List<Choice<T>> choices;
  final T? chosen;
  final ValueChanged<T> onChoose;

  @override
  Widget build(BuildContext context) => Column(
    spacing: LookSpace.close,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (final choice in choices)
        Pressable(
          label: [
            choice.title,
            choice.unavailable ?? choice.text,
            if (choice.price case final price? when choice.unavailable == null) amount(price),
          ].nonNulls.join(Texts.of(context).comma),
          isChecked: choice.value == chosen,
          onPress: choice.unavailable == null ? () => onChoose(choice.value) : null,
          corners: const BorderRadius.all(LookCorner.choice),
          child: _Card(
            isChosen: choice.value == chosen,
            isAvailable: choice.unavailable == null,
            // Nobody knows while it loads which card is not available.
            holdsPrice: choices.any((other) => other.price != null),
            title: Text(choice.title, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
            text: Text(
              choice.unavailable ?? choice.text ?? '',
              style: LookType.small.copyWith(color: coloursOf(context).soft),
            ),
            end: switch (choice.price) {
              final price? when choice.unavailable == null => _Price(price),
              _ => null,
            },
          ),
        ),
    ],
  );
}

/// As high as the cards that will come, which have a price or not.
class LoadingChoices extends StatelessWidget {
  const LoadingChoices({required this.count, required this.hasPrice, super.key});

  final int count;
  final bool hasPrice;

  @override
  Widget build(BuildContext context) => Bones(
    child: Column(
      spacing: LookSpace.close,
      children: [
        for (var at = 0; at < count; at += 1)
          _Card(
            isChosen: false,
            isAvailable: true,
            title: const Bone(style: LookType.strong, share: 0.58),
            text: const Bone(style: LookType.small, share: 0.36),
            end: hasPrice ? const BoneOfEnd(LookType.cardTitle) : null,
            hasTick: false,
          ),
      ],
    ),
  );
}

class _Card extends StatelessWidget {
  const _Card({
    required this.isChosen,
    required this.isAvailable,
    required this.title,
    required this.text,
    this.end,
    this.hasTick = true,
    this.holdsPrice = false,
  });

  final bool isChosen;
  final bool isAvailable;
  final Widget title;
  final Widget text;
  final Widget? end;
  final bool hasTick;
  final bool holdsPrice;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.choice);
    final content = Container(
      constraints: const BoxConstraints(minHeight: LookSize.choice),
      padding: const EdgeInsets.symmetric(vertical: LookSpace.close, horizontal: LookSpace.near),
      decoration: isAvailable ? BoxDecoration(color: colours.card, borderRadius: corners) : null,
      // In front, so that the chosen card is as high as the one that loads.
      foregroundDecoration: isChosen
          ? BoxDecoration(
              borderRadius: corners,
              border: Border.all(color: colours.ink, width: 2.5),
            )
          : null,
      child: Row(
        children: [
          Expanded(
            child: WordsAndEnd(
              title: title,
              text: text,
              end: end,
              endStyle: LookType.cardTitle,
              holdsEnd: holdsPrice,
            ),
          ),
          const SizedBox(width: LookSpace.close),
          // What loads or is not available keeps its place, and does not look like something to press.
          Visibility.maintain(
            visible: isAvailable && hasTick,
            child: _Tick(isChosen: isChosen),
          ),
        ],
      ),
    );
    if (isAvailable) return content;
    return CustomPaint(
      painter: DashedFrame(colour: colours.edge, corners: corners, width: 2),
      child: content,
    );
  }
}

class _Price extends StatelessWidget {
  const _Price(this.minor);

  final int minor;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Text.rich(
      TextSpan(
        text: '${digits(minor)}\u00a0',
        children: [
          TextSpan(
            text: currency,
            style: LookType.small.copyWith(color: colours.soft),
          ),
        ],
      ),
      style: LookType.cardTitle.copyWith(color: colours.ink),
    );
  }
}

class _Tick extends StatelessWidget {
  const _Tick({required this.isChosen});

  final bool isChosen;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      width: LookSize.tick,
      height: LookSize.tick,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: isChosen ? colours.ink : null,
        border: Border.all(color: isChosen ? colours.ink : colours.edge, width: 2),
      ),
      child: isChosen ? LookIcon(LookIcons.check, colour: colours.card, size: 17, line: 2.5) : null,
    );
  }
}

/// A title with a line below it, and at the end something short. With large text the end goes below, so
/// that nothing is cut. That depends on the size of the text only, not on the words, so what loads is as
/// high as what comes.
class WordsAndEnd extends StatelessWidget {
  const WordsAndEnd({
    required this.title,
    required this.text,
    this.end,
    this.endStyle = LookType.small,
    this.holdsEnd = false,
    super.key,
  });

  final Widget title;
  final Widget text;
  final Widget? end;
  final TextStyle endStyle;

  /// Keeps the line of the end free where it would stand below, although there is none here.
  final bool holdsEnd;

  /// Where the words have less, what is beside them goes to a line of its own.
  static double leastWordsOf(BuildContext context) =>
      7 * MediaQuery.textScalerOf(context).scale(LookType.text.fontSize!);

  @override
  Widget build(BuildContext context) {
    final words = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [title, text]);
    final end = this.end;
    if (end == null && !holdsEnd) return words;
    final scaler = MediaQuery.textScalerOf(context);
    final leastEnd = 4.25 * scaler.scale(endStyle.fontSize!);
    final leastWords = leastWordsOf(context);
    return LayoutBuilder(
      builder: (context, space) {
        final forEnd = space.maxWidth - LookSpace.close - leastWords;
        if (forEnd < leastEnd) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LookSpace.hair,
            children: [
              words,
              end ?? Text('\u00a0', style: endStyle),
            ],
          );
        }
        if (end == null) return words;
        return Row(
          spacing: LookSpace.close,
          children: [
            Expanded(child: words),
            // Longer than usual, it takes from the words and stays on its line.
            ConstrainedBox(
              constraints: BoxConstraints(minWidth: leastEnd, maxWidth: max(forEnd, space.maxWidth * 0.6)),
              child: end,
            ),
          ],
        );
      },
    );
  }
}

/// The place of an end that is not there yet.
class BoneOfEnd extends StatelessWidget {
  const BoneOfEnd(this.style, {super.key});

  final TextStyle style;

  @override
  Widget build(BuildContext context) => Align(
    alignment: AlignmentDirectional.centerStart,
    widthFactor: 1,
    heightFactor: 1,
    child: SizedBox(
      width: 4 * MediaQuery.textScalerOf(context).scale(style.fontSize!),
      child: Bone(style: style, share: 1),
    ),
  );
}
