import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'pressable.dart';
import 'theme.dart';

/// Rises from below with one question. Closed by its button, by what is behind it, by Escape and by
/// the back button; then the focus is where it was.
Future<T?> showSheet<T>(
  BuildContext context, {
  required String title,
  required List<Widget> Function(BuildContext context) children,
}) {
  final colours = coloursOf(context);
  return showModalBottomSheet<T>(
    context: context,
    // As high as it needs. One that is higher than the screen scrolls.
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: colours.sheet,
    barrierColor: colours.veil,
    // Pressing what is behind it closes it. Flutter's own word for it says something else in Arabic.
    barrierLabel: Texts.of(context).close,
    elevation: 0,
    constraints: const BoxConstraints(maxWidth: 430),
    clipBehavior: Clip.antiAlias,
    shape: const RoundedRectangleBorder(borderRadius: _corners),
    sheetAnimationStyle: MediaQuery.disableAnimationsOf(context)
        ? AnimationStyle.noAnimation
        : const AnimationStyle(duration: LookMotion.sheet, reverseDuration: LookMotion.sheet),
    builder: (context) => SingleChildScrollView(
      // Above the bar of the phone and above the keyboard.
      padding: EdgeInsets.only(
        bottom: max(MediaQuery.viewPaddingOf(context).bottom, MediaQuery.viewInsetsOf(context).bottom),
      ),
      child: SheetPaper(
        title: title,
        onClose: () => Navigator.of(context).pop(),
        children: children(context),
      ),
    ),
  );
}

const _corners = BorderRadius.vertical(top: LookCorner.sheet);

/// What the sheet looks like, without rising. The page of pieces shows its states with it.
class SheetPaper extends StatelessWidget {
  const SheetPaper({required this.title, required this.onClose, required this.children, super.key});

  final String title;
  final VoidCallback onClose;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Container(
      decoration: BoxDecoration(color: colours.sheet, borderRadius: _corners),
      padding: const EdgeInsets.fromLTRB(LookSpace.edge, LookSpace.near, LookSpace.edge, LookSpace.edge),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.close,
        children: [
          Center(
            child: Container(
              width: 44,
              height: 5,
              decoration: BoxDecoration(
                color: colours.edge,
                borderRadius: const BorderRadius.all(LookCorner.full),
              ),
            ),
          ),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: LookSpace.tight),
                  child: Semantics(
                    header: true,
                    namesRoute: true,
                    child: Text(title, style: LookType.cardTitle.copyWith(color: colours.ink)),
                  ),
                ),
              ),
              IconPress(
                label: Texts.of(context).close,
                onPress: onClose,
                child: LookIcon(LookIcons.close, colour: colours.ink),
              ),
            ],
          ),
          ...children,
        ],
      ),
    );
  }
}
