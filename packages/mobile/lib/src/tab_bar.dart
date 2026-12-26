import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'look_icon.dart';
import 'pressable.dart';
import 'theme.dart';

class LookTab<T> {
  const LookTab({required this.id, required this.icon, required this.word});

  final T id;
  final LookShape icon;
  final String word;
}

class LookTabBar<T> extends StatelessWidget {
  const LookTabBar({required this.tabs, required this.chosen, required this.onChoose, super.key});

  final List<LookTab<T>> tabs;
  final T chosen;
  final ValueChanged<T> onChoose;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colours.card,
        border: Border(top: BorderSide(color: colours.line)),
      ),
      child: SafeArea(
        top: false,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final LookTab(:id, :icon, :word) in tabs)
              Expanded(
                child: Pressable(
                  label: word,
                  isSelected: id == chosen,
                  onPress: () => onChoose(id),
                  child: Container(
                    constraints: const BoxConstraints(minHeight: LookSize.button),
                    padding: const EdgeInsets.symmetric(vertical: LookSpace.hair),
                    child: Column(
                      spacing: LookSpace.hair,
                      children: [
                        ChosenIcon(icon, isChosen: id == chosen, colours: colours),
                        Text(
                          word,
                          textAlign: TextAlign.center,
                          style: LookType.small.copyWith(
                            color: colours.ink,
                            fontWeight: id == chosen ? FontWeight.w700 : FontWeight.w400,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
