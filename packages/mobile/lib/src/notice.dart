import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'pressable.dart';
import 'theme.dart';

enum NoticeKind { information, success, warning, error, offline }

/// Says what happened and what to do. A screen reader reads it again whenever it changes.
class Notice extends StatelessWidget {
  const Notice({required this.kind, required this.text, this.action, this.other, super.key});

  final NoticeKind kind;

  /// Of several sentences the first one is bold. Without internet the title is there already.
  final String text;

  /// What the person can do about it, underlined below the text.
  final ({String text, VoidCallback onPress})? action;

  /// Beside [action]: what else they can do, such as putting it away.
  final ({String text, VoidCallback onPress})? other;

  /// The height of one line, in whole pixels, as the text itself is laid out. So the edges of what is
  /// below stay sharp.
  static double lineOf(BuildContext context) =>
      (MediaQuery.textScalerOf(context).scale(Driving.style(context, LookType.text).fontSize!) *
              LookType.text.height!)
          .ceilToDouble();

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final (ground, colour, icon) = switch (kind) {
      NoticeKind.information => (colours.infoGround, colours.link, LookIcons.information),
      NoticeKind.success => (colours.goodGround, colours.good, LookIcons.success),
      // Another shape than an error, because the colour alone would not tell them apart.
      NoticeKind.warning => (colours.warnGround, colours.warn, LookIcons.attention),
      NoticeKind.error => (colours.badGround, colours.bad, LookIcons.warning),
      NoticeKind.offline => (colours.offline, colours.onOffline, LookIcons.offline),
    };
    final words = kind == NoticeKind.offline ? colours.onOffline : colours.ink;
    final style = Driving.style(context, LookType.text).copyWith(color: words);
    final line = lineOf(context);
    final text = kind == NoticeKind.offline ? '${Texts.of(context).offline}. ${this.text}' : this.text;
    final title = RegExp(r'^[^.]+\.(?= )').stringMatch(text) ?? '';
    return Container(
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
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // The code of an unexpected error can be copied.
                SelectionArea(
                  child: Semantics(
                    liveRegion: true,
                    child: Text.rich(
                      style: style,
                      TextSpan(
                        children: [
                          TextSpan(
                            text: title,
                            style: style.copyWith(fontWeight: LookType.strong.fontWeight),
                          ),
                          TextSpan(text: text.substring(title.length)),
                        ],
                      ),
                    ),
                  ),
                ),
                Wrap(
                  spacing: LookSpace.edge,
                  children: [
                    for (final (text: words, :onPress) in [?action, ?other])
                      UnderlinedAction(words, onPress: onPress, colour: style.color!),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
