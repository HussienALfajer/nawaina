import 'package:flutter/widgets.dart';

import '../../generated/look.dart';
import '../../look_icon.dart';
import '../../theme.dart';

/// The way of an application: four steps below each other, joined by a line.
class StepPath extends StatelessWidget {
  const StepPath(this.steps, {this.at, this.isLeft, super.key});

  final List<(String title, String? text)> steps;

  /// How many are done. Without it nothing has begun, and all look alike.
  final int? at;

  /// One among those that is not done after all, and that everything waits for.
  final int? isLeft;

  static const _circle = 32.0;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final at = this.at;
    final scale = MediaQuery.textScalerOf(context).scale(1);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (index, (title, text)) in steps.indexed)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 14,
              children: [
                Column(
                  children: [
                    _Circle(
                      index: index,
                      isDone: at != null && index < at && index != isLeft,
                      isOn: index == (isLeft ?? at),
                      isQuiet: at != null,
                    ),
                    if (index < steps.length - 1)
                      Expanded(
                        child: Container(
                          width: 2,
                          constraints: const BoxConstraints(minHeight: LookSpace.tight),
                          margin: const EdgeInsets.symmetric(vertical: 2),
                          color: colours.edge,
                        ),
                      ),
                  ],
                ),
                Expanded(
                  child: Padding(
                    // The first line stands beside the middle of its circle, also when it is large.
                    padding: EdgeInsets.only(
                      top: (4 - (scale - 1) * 4).clamp(0, 4),
                      bottom: index < steps.length - 1 ? LookSpace.close : 0,
                    ),
                    child: MergeSemantics(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            title,
                            style: LookType.strong.copyWith(
                              color: at != null && index > at ? colours.soft : colours.ink,
                            ),
                          ),
                          if (text != null) Text(text, style: LookType.small.copyWith(color: colours.soft)),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _Circle extends StatelessWidget {
  const _Circle({required this.index, required this.isDone, required this.isOn, required this.isQuiet});
  final int index;
  final bool isDone;
  final bool isOn;
  final bool isQuiet;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final (ground, words) = isDone
        ? (colours.ink, colours.card)
        : isOn
        ? (colours.brand, colours.onBrand)
        : (colours.bone, isQuiet ? colours.soft : colours.ink);
    return ExcludeSemantics(
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
        width: StepPath._circle,
        height: StepPath._circle,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: ground),
        child: isDone
            ? LookIcon(LookIcons.check, colour: words, size: 18, line: 2.5)
            : MediaQuery.withNoTextScaling(
                child: Text('${index + 1}', style: LookType.strong.copyWith(color: words, height: 1.2)),
              ),
      ),
    );
  }
}
