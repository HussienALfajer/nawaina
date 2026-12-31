import 'package:material_ui/material_ui.dart';

import '../customer/pieces.dart' show hasLargeText;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../arrive.dart';
import '../pressable.dart';
import '../syrian_time.dart';
import '../theme.dart';
import '../writing/write_button.dart';
import 'call_keeper.dart';

/// Calls the other one of a ride inside the app. At the head of the conversation only its icon has room.
class CallButton extends StatelessWidget {
  const CallButton({required this.onPress, this.isSmall = false, super.key});
  final VoidCallback onPress;
  final bool isSmall;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final icon = LookIcon(LookIcons.call, colour: colours.onDark);
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: texts.callThem,
      onPress: onPress,
      isWide: !isSmall,
      corners: corners,
      child: Container(
        constraints: BoxConstraints(
          minHeight: isSmall ? LookSize.touch : 52,
          minWidth: isSmall ? LookSize.touch : 0,
        ),
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.tight, vertical: LookSpace.hair),
        decoration: BoxDecoration(color: colours.call, borderRadius: corners),
        child: isSmall
            ? icon
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                spacing: LookSpace.tight,
                children: [
                  icon,
                  Flexible(
                    child: Text(
                      texts.callThem,
                      style: Driving.style(context, LookType.strong).copyWith(color: colours.onDark),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

/// The two ways to reach the other one, side by side.
class CallOrWrite extends StatelessWidget {
  const CallOrWrite({required this.onCall, required this.onWrite, this.isOnCard = false, super.key});
  final VoidCallback onCall;
  final VoidCallback onWrite;
  final bool isOnCard;

  @override
  Widget build(BuildContext context) {
    final call = CallButton(onPress: onCall);
    final write = WriteButton(isOnCard: isOnCard, onPress: onWrite);
    // Half of a small phone is too narrow for a large word.
    if (hasLargeText(context)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [call, write],
      );
    }
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Expanded(child: call),
          Expanded(child: write),
        ],
      ),
    );
  }
}

/// Somebody called on this ride, and nobody answered here. Nothing, when nobody did.
class MissedCall extends StatelessWidget {
  const MissedCall(this.calls, {required this.onCall, super.key});
  final CallKeeper calls;
  final VoidCallback onCall;

  @override
  Widget build(BuildContext context) {
    final at = calls.missedAt;
    if (at == null) return const SizedBox.shrink();
    final texts = Texts.of(context);
    return LineComes(
      key: ValueKey(at),
      child: Notice(
        kind: NoticeKind.information,
        text: texts.missedCall(calls.name, syrianTime(at)),
        action: (text: texts.callAgain, onPress: onCall),
      ),
    );
  }
}
