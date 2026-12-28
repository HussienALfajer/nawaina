import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import '../look_icon.dart';
import '../l10n/texts.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../theme.dart';

/// Leads back to the ride from every other page.
class RideBanner extends StatelessWidget {
  const RideBanner({required this.picture, required this.text, required this.onPress, super.key});

  final Widget picture;
  final String text;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    return TweenAnimationBuilder(
      tween: Tween(begin: 1.0, end: 0.0),
      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
      curve: comes,
      builder: (context, below, child) => Transform.translate(
        offset: Offset(0, 60 * below),
        child: Opacity(opacity: 1 - below, child: child),
      ),
      child: Pressable(
        label: '$text${texts.comma}${texts.backToRide}',
        onPress: onPress,
        isWide: true,
        corners: const BorderRadius.all(LookCorner.card),
        child: Container(
          constraints: const BoxConstraints(minHeight: 66),
          padding: const EdgeInsets.symmetric(horizontal: LookSpace.near, vertical: 9),
          decoration: BoxDecoration(
            color: colours.card,
            borderRadius: const BorderRadius.all(LookCorner.card),
            border: Border.all(color: isNight ? LookColours.day.brand : LookColours.day.onBrand, width: 2.5),
            boxShadow: [
              BoxShadow(
                color: LookColours.day.onBrand.withValues(alpha: .27),
                offset: const Offset(0, 10),
                blurRadius: 26,
              ),
            ],
          ),
          child: Row(
            spacing: LookSpace.close,
            children: [
              picture,
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      text,
                      style: LookType.label.copyWith(color: colours.ink, fontWeight: FontWeight.w700),
                    ),
                    Text(texts.backToRide, style: LookType.small.copyWith(color: colours.soft)),
                  ],
                ),
              ),
              LookIcon(LookIcons.onward, colour: colours.ink, size: 20, line: 2.5),
            ],
          ),
        ),
      ),
    );
  }
}
