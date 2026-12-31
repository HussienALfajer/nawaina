import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../pressable.dart';
import '../theme.dart';

/// Opens the conversation of the ride. Beside a name only its icon has room.
class WriteButton extends StatelessWidget {
  const WriteButton({required this.onPress, this.isSmall = false, this.isOnCard = false, super.key});
  final VoidCallback onPress;
  final bool isSmall;

  /// It lies on a card or a ticket, not on the ground of the page.
  final bool isOnCard;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final icon = LookIcon(LookIcons.messages, colour: colours.ink);
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: texts.writeToThem,
      onPress: onPress,
      isWide: !isSmall,
      corners: corners,
      child: Container(
        constraints: BoxConstraints(
          minHeight: isSmall ? LookSize.touch : 52,
          minWidth: isSmall ? LookSize.touch : 0,
        ),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.tight, vertical: LookSpace.hair),
        decoration: BoxDecoration(color: isOnCard ? colours.ground : colours.card, borderRadius: corners),
        child: isSmall
            ? icon
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                spacing: LookSpace.tight,
                children: [
                  icon,
                  Flexible(
                    child: Text(
                      texts.writeToThem,
                      style: Driving.style(context, LookType.strong).copyWith(color: colours.ink),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
