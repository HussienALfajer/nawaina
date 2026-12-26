import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'theme.dart';

/// A grey shape in the line of a word that is not there yet, so that the line is as high as it will be.
class Bone extends StatelessWidget {
  const Bone({required this.style, required this.share, super.key});

  /// Of the word that will come.
  final TextStyle style;

  /// Of the width, from 0 to 1.
  final double share;

  @override
  Widget build(BuildContext context) => Stack(
    alignment: AlignmentDirectional.centerStart,
    children: [
      SizedBox(
        width: double.infinity,
        // Not empty: Flutter rounds the height of a line only where a letter stands.
        child: Text('\u00a0', style: style),
      ),
      Positioned.fill(
        child: FractionallySizedBox(
          alignment: AlignmentDirectional.centerStart,
          widthFactor: share,
          heightFactor: 0.55,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: coloursOf(context).bone,
              borderRadius: const BorderRadius.all(LookCorner.bone),
            ),
          ),
        ),
      ),
    ],
  );
}

/// The places of what is loading. A screen reader hears one word.
class Bones extends StatelessWidget {
  const Bones({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) =>
      Semantics(container: true, label: Texts.of(context).loading, excludeSemantics: true, child: child);
}
