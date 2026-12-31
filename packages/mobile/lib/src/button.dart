import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'noon.dart';
import 'press_motion.dart';
import 'pull.dart';
import 'theme.dart';

/// [main] is yellow and stands once on a screen; [onBrand] is the one for a yellow area.
enum ButtonKind { main, onBrand, secondary, danger, call, quiet }

class Button extends StatefulWidget {
  const Button({
    required this.text,
    required this.onPress,
    this.kind = ButtonKind.main,
    this.busy = false,
    this.missing,
    this.onMissing,
    this.offline = false,
    this.isCompact = false,
    this.calls = false,
    super.key,
  });

  final String text;
  final VoidCallback onPress;
  final ButtonKind kind;

  /// What has to be chosen first. The button says it in place of its own words.
  final String? missing;

  /// Leads to what has to be chosen first, where it may be out of sight.
  final VoidCallback? onMissing;

  /// The screen knows that the phone has no network.
  final bool offline;

  /// As wide as its words, for the middle of an empty place.
  final bool isCompact;

  /// It opens a call, and shows that in place of the arrow.
  final bool calls;

  /// The app is working on it: the noon fills in place of the arrow, and a press does nothing.
  final bool busy;

  @override
  State<Button> createState() => _ButtonState();
}

class _ButtonState extends State<Button> {
  final _states = WidgetStatesController();

  @override
  void dispose() {
    _states.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final Button(:busy, :kind) = widget;
    final reason = busy ? null : (widget.offline ? Texts.of(context).waitsForInternet : widget.missing);
    final stands = busy || reason != null;
    final quiet = kind == ButtonKind.quiet;
    final (ground, words) = switch (kind) {
      _ when stands => (colours.bone, busy ? colours.ink : colours.soft),
      ButtonKind.main => (colours.brand, colours.onBrand),
      ButtonKind.onBrand => (colours.onBrand, colours.onDark),
      ButtonKind.secondary => (colours.card, colours.ink),
      ButtonKind.danger => (colours.danger, colours.onDark),
      ButtonKind.call => (colours.call, colours.onDark),
      ButtonKind.quiet => (Colors.transparent, colours.ink),
    };
    final hasCircle = reason == null && (busy || !quiet);
    // It grows with the letters: the dots below the last line would otherwise lie outside of the colour.
    final above = MediaQuery.textScalerOf(context).scale(LookSpace.tight);
    final text = Text(
      reason ?? widget.text,
      textAlign: hasCircle ? TextAlign.start : TextAlign.center,
      style: quiet && !stands
          ? LookType.strong.copyWith(
              color: words,
              decoration: TextDecoration.underline,
              decorationColor: words,
              decorationThickness: 2,
            )
          : null,
    );
    return Semantics(
      enabled: !stands,
      child: PressMotion(
        colour: words,
        corners: const BorderRadius.all(LookCorner.full),
        moves: !stands,
        child: FilledButton(
          // Not disabled while it cannot be pressed: a screen reader would lose its place.
          onPressed: !stands
              ? widget.onPress
              : busy || widget.offline
              ? () {}
              : widget.onMissing ?? () {},
          statesController: _states,
          style: ButtonStyle(
            minimumSize: WidgetStatePropertyAll(
              Size(
                widget.isCompact ? 0 : double.infinity,
                quiet && !stands ? LookSize.touch : LookSize.button,
              ),
            ),
            padding: WidgetStatePropertyAll(
              EdgeInsetsDirectional.fromSTEB(
                LookSpace.edge,
                above,
                hasCircle ? LookSize.circleInset : LookSpace.edge,
                above,
              ),
            ),
            backgroundColor: WidgetStatePropertyAll(ground),
            foregroundColor: WidgetStatePropertyAll(words),
            textStyle: const WidgetStatePropertyAll(LookType.strong),
            shape: const WidgetStatePropertyAll(StadiumBorder()),
            // A ring around the button for whoever uses keys, as far away as it is wide.
            side: WidgetStateProperty.resolveWith((states) {
              if (states.contains(WidgetState.focused)) {
                final colour = kind == ButtonKind.onBrand ? colours.onBrand : colours.link;
                return BorderSide(color: colour, width: LookSize.focus, strokeAlign: 3);
              }
              return kind == ButtonKind.secondary && !stands
                  ? BorderSide(color: colours.ink, width: 2)
                  : BorderSide.none;
            }),
            // The arrow answers the finger instead.
            overlayColor: const WidgetStatePropertyAll(Colors.transparent),
            splashFactory: NoSplash.splashFactory,
            elevation: const WidgetStatePropertyAll(0),
            animationDuration: Duration.zero,
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            visualDensity: VisualDensity.standard,
          ),
          child: hasCircle
              ? Row(
                  mainAxisSize: widget.isCompact ? MainAxisSize.min : MainAxisSize.max,
                  children: [
                    Flexible(fit: widget.isCompact ? FlexFit.loose : FlexFit.tight, child: text),
                    const SizedBox(width: LookSpace.close),
                    _circle(colours),
                  ],
                )
              : text,
        ),
      ),
    );
  }

  Widget _circle(LookColours colours) {
    final Button(:busy, :kind) = widget;
    final (ground, arrow) = switch (kind) {
      ButtonKind.onBrand => (colours.brand, colours.onBrand),
      ButtonKind.secondary => (colours.ink, colours.card),
      _ => (colours.onBrand, colours.onDark),
    };
    return ValueListenableBuilder(
      valueListenable: _states,
      builder: (context, states, circle) => AnimatedSlide(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.press,
        // The arrow goes where it points.
        offset: states.contains(WidgetState.pressed) && !busy
            ? const Offset(-LookSpace.hair / LookSize.circle, 0)
            : Offset.zero,
        child: circle,
      ),
      child: busy
          ? const NoonInCircle()
          : Container(
              width: LookSize.circle,
              height: LookSize.circle,
              alignment: Alignment.center,
              decoration: BoxDecoration(shape: BoxShape.circle, color: ground),
              child: LookIcon(
                kind == ButtonKind.call || widget.calls ? LookIcons.call : LookIcons.forward,
                colour: arrow,
              ),
            ),
    );
  }
}

/// Takes the place of the pull while a captain is looked for, and is as high at every size of text.
class WaitingButton extends StatelessWidget {
  const WaitingButton(this.text, {required this.pull, super.key});

  final String text;

  /// The words of that pull. Nobody sees them here; they hold its height.
  final String pull;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return Semantics(
      container: true,
      liveRegion: true,
      child: Container(
        key: const ValueKey('waiting'),
        constraints: const BoxConstraints(minHeight: LookSize.pull),
        decoration: BoxDecoration(color: colours.bone, borderRadius: const BorderRadius.all(LookCorner.full)),
        child: Stack(
          alignment: Alignment.center,
          children: [
            Visibility(
              visible: false,
              maintainState: true,
              maintainAnimation: true,
              maintainSize: true,
              child: Padding(
                padding: besidePull,
                child: SizedBox(
                  width: double.infinity,
                  child: Text(pull, style: LookType.strong),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: LookSpace.edge, vertical: LookSpace.tight),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const OnTheRoad(),
                  const SizedBox(width: LookSpace.close),
                  Flexible(
                    child: Text(text, style: LookType.strong.copyWith(color: colours.ink)),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
