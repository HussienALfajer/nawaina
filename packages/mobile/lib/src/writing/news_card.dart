import 'package:material_ui/material_ui.dart';

import '../customer/pieces.dart' show hasLargeText;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../theme.dart';

/// A message that came while the ride was open: its words at once, because a captain drives (AC-8 of S-024).
class NewsCard extends StatelessWidget {
  const NewsCard({
    required this.name,
    required this.count,
    required this.text,
    required this.onOpen,
    this.isOnYellow = false,
    super.key,
  });

  final String name;
  final int count;

  /// The words of the last one.
  final String text;
  final VoidCallback onOpen;

  /// The page of the customer stays yellow at night, and paper on it white.
  final bool isOnYellow;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = isOnYellow ? LookColours.day : coloursOf(context);
    final title = count > 1 ? texts.nameAndCount(name, count) : name;
    final ground = isOnYellow ? colours.paper : colours.card;
    const corners = BorderRadius.all(LookCorner.card);
    final who = Text(title, style: Driving.style(context, LookType.strong).copyWith(color: colours.ink));
    final words = Text(
      text.replaceAll('\n', ' '),
      // All of a long one is in the conversation.
      maxLines: 3,
      overflow: TextOverflow.ellipsis,
      style: Driving.style(context, LookType.text).copyWith(color: colours.ink),
    );
    final answer = Container(
      constraints: const BoxConstraints(minHeight: 38),
      padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 5),
      decoration: BoxDecoration(
        color: colours.brandPale,
        borderRadius: const BorderRadius.all(LookCorner.full),
      ),
      child: Text(
        texts.answerIt,
        style: Driving.style(context, LookType.label).copyWith(color: colours.onBrand),
      ),
    );
    return TweenAnimationBuilder(
      // Another message is another card.
      key: ValueKey('$count $text'),
      tween: Tween(begin: 0.0, end: 1.0),
      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
      curve: comes,
      builder: (context, passed, child) => Opacity(
        opacity: passed.clamp(0, 1),
        child: Transform.translate(offset: Offset(0, 14 * (1 - passed)), child: child),
      ),
      child: Semantics(
        liveRegion: true,
        child: Pressable(
          label: ['$title: $text', texts.answerIt].join('\n'),
          onPress: onOpen,
          isWide: true,
          corners: corners,
          child: Container(
            constraints: const BoxConstraints(minHeight: LookSize.row),
            padding: const EdgeInsets.symmetric(horizontal: LookSpace.close, vertical: LookSpace.tight),
            decoration: BoxDecoration(color: ground, borderRadius: corners),
            child: hasLargeText(context)
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        spacing: LookSpace.close,
                        children: [
                          Expanded(child: who),
                          answer,
                        ],
                      ),
                      words,
                    ],
                  )
                : Row(
                    spacing: LookSpace.close,
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: LookColours.day.onBrand,
                          borderRadius: const BorderRadius.all(LookCorner.tile),
                        ),
                        child: LookIcon(LookIcons.messages, colour: LookColours.day.brand),
                      ),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [who, words]),
                      ),
                      answer,
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}
