import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'press_motion.dart';
import 'pressable.dart';
import 'theme.dart';

/// One box for each digit. All of them turn red and shake for a wrong code, and green one by one for a
/// right one, never before the answer is known.
class CodeBoxes extends StatefulWidget {
  const CodeBoxes({
    required this.length,
    required this.label,
    required this.code,
    required this.isRight,
    required this.isWrong,
    required this.wrongTimes,
    required this.height,
    super.key,
  });

  /// How many digits it has.
  final int length;

  /// What it is, and how much of it is there, for a screen reader.
  final String label;
  final String code;
  final bool isRight;
  final bool isWrong;
  final int wrongTimes;
  final double height;

  @override
  State<CodeBoxes> createState() => _CodeBoxesState();
}

class _CodeBoxesState extends State<CodeBoxes> with SingleTickerProviderStateMixin {
  late final _shake = AnimationController(vsync: this, duration: LookMotion.wrong);
  static final _places = TweenSequence([
    for (final (from, to) in [(0.0, -9.0), (-9.0, 8.0), (8.0, -6.0), (-6.0, 4.0), (4.0, 0.0)])
      TweenSequenceItem(
        tween: Tween(begin: from, end: to),
        weight: 1,
      ),
  ]).chain(CurveTween(curve: Curves.easeOut));

  @override
  void didUpdateWidget(CodeBoxes old) {
    super.didUpdateWidget(old);
    if (widget.wrongTimes != old.wrongTimes && widget.isWrong && !MediaQuery.disableAnimationsOf(context)) {
      _shake.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _shake.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.label,
    liveRegion: true,
    excludeSemantics: true,
    child: AnimatedBuilder(
      animation: _shake,
      builder: (context, child) => Transform.translate(
        offset: Offset(_shake.isAnimating ? _places.evaluate(_shake) : 0, 0),
        child: child,
      ),
      child: Row(
        key: const ValueKey('code-boxes'),
        // A code is written from the left in every language.
        textDirection: TextDirection.ltr,
        spacing: 9,
        children: [for (var i = 0; i < widget.length; i++) Expanded(child: _box(context, i))],
      ),
    ),
  );

  Widget _box(BuildContext context, int index) {
    final colours = coloursOf(context);
    final isStill = MediaQuery.disableAnimationsOf(context);
    final CodeBoxes(:code, :isRight, :isWrong) = widget;
    Widget box(Color frame, double width) => MediaQuery.withNoTextScaling(
      child: Container(
        height: widget.height,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: colours.card,
          borderRadius: const BorderRadius.all(LookCorner.digit),
          border: Border.all(color: frame, width: width),
        ),
        child: index >= code.length
            ? null
            : TweenAnimationBuilder(
                key: ValueKey((index, code[index])),
                tween: Tween(begin: 0.0, end: 1.0),
                duration: isStill ? Duration.zero : LookMotion.digitComes,
                curve: spring,
                builder: (context, passed, digit) => Opacity(
                  opacity: passed.clamp(0, 1),
                  child: Transform.scale(scale: .4 + .6 * passed, child: digit),
                ),
                child: Text(
                  code[index],
                  style: LookType.cardTitle.copyWith(color: isRight ? colours.good : colours.ink),
                ),
              ),
      ),
    );
    if (isRight) {
      final waits = LookMotion.rightApart * index;
      final whole = waits + LookMotion.rightFill;
      return TweenAnimationBuilder(
        tween: Tween(begin: 0.0, end: 1.0),
        duration: isStill ? Duration.zero : whole,
        curve: Interval(waits.inMicroseconds / whole.inMicroseconds, 1),
        builder: (context, passed, _) => box(Color.lerp(colours.edge, colours.good, passed)!, 1.5 + passed),
      );
    }
    if (isWrong) return box(colours.bad, 2.5);
    return index == code.length ? box(colours.ink, 3) : box(colours.edge, 1.5);
  }
}

/// Keys of our own, so that nothing covers the page.
class NumberKeys extends StatelessWidget {
  const NumberKeys({
    required this.height,
    required this.gap,
    required this.onDigit,
    required this.onErase,
    super.key,
  });

  final double height;
  final double gap;
  final ValueChanged<String>? onDigit;
  final VoidCallback? onErase;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    Widget key(String name, {required String label, required VoidCallback? onPress, required Widget child}) =>
        Expanded(
          child: Pressable(
            key: ValueKey('key-$name'),
            label: label,
            onPress: onPress,
            corners: const BorderRadius.all(LookCorner.field),
            child: Container(
              constraints: BoxConstraints(minHeight: height),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: colours.card,
                borderRadius: const BorderRadius.all(LookCorner.field),
              ),
              child: child,
            ),
          ),
        );
    Widget digit(String digit) => key(
      digit,
      label: digit,
      onPress: onDigit == null ? null : () => onDigit!(digit),
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.3,
        child: Text(digit, style: LookType.cardTitle.copyWith(color: colours.ink)),
      ),
    );
    return Column(
      spacing: gap,
      children: [
        for (final row in ['123', '456', '789'])
          Row(
            textDirection: TextDirection.ltr,
            spacing: gap,
            children: [for (final one in row.split('')) digit(one)],
          ),
        Row(
          textDirection: TextDirection.ltr,
          spacing: gap,
          children: [
            const Expanded(child: SizedBox()),
            digit('0'),
            key(
              'erase',
              label: Texts.of(context).eraseDigit,
              onPress: onErase,
              child: LookIcon(LookIcons.erase, colour: colours.ink, line: 2),
            ),
          ],
        ),
      ],
    );
  }
}
