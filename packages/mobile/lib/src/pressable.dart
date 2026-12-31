import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'press_motion.dart';
import 'theme.dart';

/// Whatever is pressed as a whole and is not a button of its own look: a card, a row, a seat, a tab.
/// A finger, a key and a screen reader all press the same thing.
class Pressable extends StatefulWidget {
  const Pressable({
    required this.label,
    required this.child,
    this.onPress,
    this.corners = BorderRadius.zero,
    this.isChecked,
    this.isSelected,
    this.isTicked,
    this.isOn,
    this.isWide = false,
    this.focusNode,
    super.key,
  });

  /// All that a screen reader says about it.
  final String label;

  /// Without it, it cannot be pressed now.
  final VoidCallback? onPress;

  /// Of the frame that shows where the keyboard is.
  final BorderRadius corners;

  /// For one of several choices.
  final bool? isChecked;

  /// For one of several places in the app.
  final bool? isSelected;

  /// For a box that is ticked or not.
  final bool? isTicked;

  /// For something that stays pressed in, and goes with the next press.
  final bool? isOn;

  /// Over the whole width of the screen: it gives way less to the finger.
  final bool isWide;
  final FocusNode? focusNode;
  final Widget child;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _hasRing = false;

  @override
  Widget build(BuildContext context) {
    final onPress = widget.onPress;
    return Semantics(
      container: true,
      excludeSemantics: true,
      label: widget.label,
      button: widget.isChecked == null && widget.isTicked == null,
      enabled: onPress != null,
      checked: widget.isChecked ?? widget.isTicked,
      inMutuallyExclusiveGroup: widget.isChecked == null ? null : true,
      selected: widget.isSelected,
      toggled: widget.isOn,
      onTap: onPress,
      child: FocusableActionDetector(
        enabled: onPress != null,
        focusNode: widget.focusNode,
        onShowFocusHighlight: (hasRing) => setState(() => _hasRing = hasRing),
        actions: {
          ActivateIntent: CallbackAction<ActivateIntent>(
            onInvoke: (_) {
              onPress?.call();
              return null;
            },
          ),
        },
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onPress,
          child: PressMotion(
            colour: coloursOf(context).ink,
            corners: widget.corners,
            isWide: widget.isWide,
            moves: onPress != null,
            child: FocusRing(isShown: _hasRing, corners: widget.corners, child: widget.child),
          ),
        ),
      ),
    );
  }
}

/// The frame around whatever the keyboard is on, as far away as it is wide.
class FocusRing extends StatelessWidget {
  const FocusRing({required this.isShown, required this.corners, required this.child, super.key});

  final bool isShown;
  final BorderRadius corners;
  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    position: DecorationPosition.foreground,
    decoration: BoxDecoration(
      borderRadius: corners,
      border: isShown
          ? Border.all(color: coloursOf(context).link, width: LookSize.focus, strokeAlign: 3)
          : null,
    ),
    child: child,
  );
}

/// The quiet way on: underlined words, as high as a finger needs.
class UnderlinedAction extends StatelessWidget {
  const UnderlinedAction(this.text, {required this.onPress, required this.colour, super.key});

  final String text;
  final VoidCallback onPress;
  final Color colour;

  @override
  Widget build(BuildContext context) => Pressable(
    label: text,
    onPress: onPress,
    child: ConstrainedBox(
      constraints: const BoxConstraints(minWidth: LookSize.touch, minHeight: LookSize.touch),
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: Text(
          text,
          style: LookType.strong.copyWith(
            color: colour,
            decoration: TextDecoration.underline,
            decorationColor: colour,
            decorationThickness: 2,
          ),
        ),
      ),
    ),
  );
}

/// A cross without a word, in a place as large as a finger needs.
class IconPress extends StatelessWidget {
  const IconPress({required this.label, required this.onPress, required this.child, super.key});

  /// What it does, for a screen reader.
  final String label;
  final VoidCallback onPress;
  final Widget child;

  @override
  Widget build(BuildContext context) => Pressable(
    label: label,
    onPress: onPress,
    corners: const BorderRadius.all(LookCorner.tile),
    child: SizedBox.square(
      dimension: LookSize.touch,
      child: Center(child: child),
    ),
  );
}
