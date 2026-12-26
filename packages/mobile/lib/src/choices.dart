import 'package:flutter/widgets.dart';

import 'bone.dart';
import 'generated/look.dart';
import 'look_icon.dart';
import 'pressable.dart';
import 'theme.dart';

class Choice<T> {
  const Choice({required this.value, required this.title, this.text, this.end, this.unavailable});

  final T value;
  final String title;

  /// One line that helps to choose.
  final String? text;

  /// At the end of the card, such as the price.
  final String? end;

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
            if (choice.unavailable == null) choice.end,
          ].nonNulls.join('، '),
          isChecked: choice.value == chosen,
          onPress: choice.unavailable == null ? () => onChoose(choice.value) : null,
          corners: const BorderRadius.all(LookCorner.choice),
          child: _Card(
            isChosen: choice.value == chosen,
            isAvailable: choice.unavailable == null,
            title: Text(choice.title, style: LookType.strong.copyWith(color: coloursOf(context).ink)),
            text: Text(
              choice.unavailable ?? choice.text ?? '',
              style: LookType.small.copyWith(color: coloursOf(context).soft),
            ),
            end: choice.unavailable == null && choice.end != null
                ? Text(choice.end!, style: LookType.strong.copyWith(color: coloursOf(context).ink))
                : null,
          ),
        ),
    ],
  );
}

/// As high as the cards that will come.
class LoadingChoices extends StatelessWidget {
  const LoadingChoices({required this.count, super.key});

  final int count;

  @override
  Widget build(BuildContext context) => Bones(
    child: Column(
      spacing: LookSpace.close,
      children: [
        for (var at = 0; at < count; at += 1)
          const _Card(
            isChosen: false,
            isAvailable: true,
            title: Bone(style: LookType.strong, share: 0.58),
            text: Bone(style: LookType.small, share: 0.36),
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
  });

  final bool isChosen;
  final bool isAvailable;
  final Widget title;
  final Widget text;
  final Widget? end;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    const corners = BorderRadius.all(LookCorner.choice);
    final content = Container(
      constraints: const BoxConstraints(minHeight: LookSize.choice),
      padding: const EdgeInsets.symmetric(vertical: LookSpace.close, horizontal: LookSpace.near),
      decoration: isAvailable
          ? BoxDecoration(
              color: colours.card,
              borderRadius: corners,
              border: isChosen ? Border.all(color: colours.ink, width: 2.5) : null,
            )
          : null,
      child: Row(
        children: [
          Expanded(
            child: WordsAndEnd(title: title, text: text, end: end),
          ),
          if (isAvailable) ...[const SizedBox(width: LookSpace.close), _Tick(isChosen: isChosen)],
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

/// A title with a line below it, and at the end something short. With large text or a long name the
/// end goes below, so that nothing is cut.
class WordsAndEnd extends StatelessWidget {
  const WordsAndEnd({required this.title, required this.text, this.end, super.key});

  final Widget title;
  final Widget text;
  final Widget? end;

  @override
  Widget build(BuildContext context) {
    final words = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [title, text]);
    return end == null
        ? words
        : Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: LookSpace.close,
            runSpacing: LookSpace.hair,
            children: [
              IntrinsicWidth(child: words),
              end!,
            ],
          );
  }
}
