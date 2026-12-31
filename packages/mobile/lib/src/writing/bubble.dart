import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../syrian_time.dart';
import '../theme.dart';
import 'kept_writing.dart';
import 'talk.dart';

/// One message. Whatever stands in it is only text: no link opens and nothing is worked out (AC-6 of S-024).
class Bubble extends StatelessWidget {
  const Bubble(
    this.said, {
    required this.name,
    required this.isOffline,
    required this.comes,
    required this.onAgain,
    super.key,
  });
  final Said said;

  /// Of the other one.
  final String name;
  final bool isOffline;

  /// It arrived while the page was open, and lands in its place.
  final bool comes;
  final VoidCallback onAgain;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isMine = said.isMine;
    final state = said.unsent?.state;
    final (ink, soft) = isMine ? (colours.onBrand, colours.onBrandSoft) : (colours.ink, colours.soft);
    final below = Driving.style(context, LookType.small);
    final time = switch (state) {
      null => ltr(syrianTime(said.at)),
      UnsentState.waits => isOffline ? texts.messageWaits : texts.messageSending,
      _ => null,
    };
    final problem = switch (state) {
      UnsentState.late => texts.messageLate,
      UnsentState.failed => texts.messageFailed,
      _ => null,
    };
    final from = said.from == null ? null : texts.nameOfNawaina(said.from!);
    final bubble = Semantics(
      container: true,
      excludeSemantics: true,
      // Said when it comes from somebody else.
      liveRegion: comes && !isMine,
      label: ['${isMine ? texts.you : from ?? name}: ${said.text}', ?time].join('\n'),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 17, vertical: 11),
        decoration: BoxDecoration(
          color: isMine ? colours.brand : colours.card,
          borderRadius: BorderRadiusDirectional.only(
            topStart: isMine ? LookCorner.journey : LookCorner.plate,
            topEnd: isMine ? LookCorner.plate : LookCorner.journey,
            bottomStart: LookCorner.journey,
            bottomEnd: LookCorner.journey,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(said.text, style: Driving.style(context, LookType.text).copyWith(color: ink)),
            if (from != null) Text(from, style: below.copyWith(color: soft)),
            if (time != null)
              Row(
                mainAxisSize: MainAxisSize.min,
                spacing: 5,
                children: [
                  if (state != null) LookIcon(LookIcons.time, colour: soft, size: 16),
                  Flexible(
                    child: Text(time, style: below.copyWith(color: soft)),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
    return Align(
      alignment: isMine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: FractionallySizedBox(
        widthFactor: .82,
        child: Column(
          crossAxisAlignment: isMine ? CrossAxisAlignment.end : CrossAxisAlignment.start,
          children: [
            if (comes) _Lands(isMine: isMine, child: bubble) else bubble,
            if (problem != null)
              state == UnsentState.failed
                  ? Pressable(
                      label: problem,
                      onPress: onAgain,
                      corners: const BorderRadius.all(LookCorner.tile),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: LookSize.touch),
                        child: _Problem(problem, isUnderlined: true),
                      ),
                    )
                  : Padding(
                      padding: const EdgeInsets.only(top: LookSpace.hair),
                      child: _Problem(problem),
                    ),
          ],
        ),
      ),
    );
  }

  /// Keeps an hour from left to right inside an Arabic line.
  static String ltr(String value) => '\u2066$value\u2069';
}

class _Problem extends StatelessWidget {
  const _Problem(this.text, {this.isUnderlined = false});
  final String text;
  final bool isUnderlined;

  @override
  Widget build(BuildContext context) {
    final colour = coloursOf(context).bad;
    return Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 6,
      children: [
        LookIcon(LookIcons.attention, colour: colour, size: 20),
        Flexible(
          child: Text(
            text,
            style: Driving.style(context, LookType.label).copyWith(
              color: colour,
              decoration: isUnderlined ? TextDecoration.underline : null,
              decorationColor: colour,
            ),
          ),
        ),
      ],
    );
  }
}

/// Grows out of the corner that points at whoever wrote it.
class _Lands extends StatelessWidget {
  const _Lands({required this.isMine, required this.child});
  final bool isMine;
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: 0.0, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.bubble,
    builder: (context, passed, child) => Opacity(
      opacity: (passed * 2).clamp(0, 1),
      child: Transform.scale(
        scale: .7 + .3 * spring.transform(passed),
        alignment: isMine ? Alignment.topLeft : Alignment.topRight,
        child: child,
      ),
    ),
    child: child,
  );
}
