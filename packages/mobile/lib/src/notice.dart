import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'look_icon.dart';
import 'theme.dart';

enum NoticeKind { information, success, error }

/// Says what happened and what to do. A screen reader reads it again whenever it changes.
class Notice extends StatelessWidget {
  const Notice({required this.kind, required this.text, super.key});

  final NoticeKind kind;

  /// Of several sentences the first one is bold.
  final String text;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final (ground, colour, icon) = switch (kind) {
      NoticeKind.information => (colours.infoGround, colours.link, LookIcons.information),
      NoticeKind.success => (colours.goodGround, colours.good, LookIcons.success),
      NoticeKind.error => (colours.badGround, colours.bad, LookIcons.warning),
    };
    final style = LookType.text.copyWith(color: colours.ink);
    // Whole pixels, as the text itself is laid out, so that the edges of what is below stay sharp.
    final line = (MediaQuery.textScalerOf(context).scale(style.fontSize!) * style.height!).ceilToDouble();
    final title = RegExp(r'^[^.]+\.(?= )').stringMatch(text) ?? '';
    return Container(
      // Room for three lines, so that what is below stays in place while the text changes.
      constraints: BoxConstraints(minHeight: 3 * line + 2 * LookSpace.near),
      padding: const EdgeInsets.all(LookSpace.near),
      decoration: BoxDecoration(color: ground, borderRadius: const BorderRadius.all(LookCorner.field)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // In the middle of the first line, however large the text is.
          SizedBox(
            height: line,
            child: Center(child: LookIcon(icon, colour: colour)),
          ),
          const SizedBox(width: LookSpace.close),
          Expanded(
            // The code of an unexpected error can be copied.
            child: SelectionArea(
              child: Semantics(
                liveRegion: true,
                child: Text.rich(
                  TextSpan(
                    style: style,
                    children: [
                      TextSpan(text: title, style: style.copyWith(fontWeight: LookType.strong.fontWeight)),
                      TextSpan(text: text.substring(title.length)),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
