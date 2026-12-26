import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'look_icon.dart';
import 'noon.dart';
import 'theme.dart';

/// The main button, one per screen.
class MainButton extends StatefulWidget {
  const MainButton({required this.text, required this.onPress, this.busy = false, super.key});

  final String text;
  final VoidCallback onPress;

  /// The app is working on it: the noon fills in place of the arrow, and a press does nothing.
  final bool busy;

  @override
  State<MainButton> createState() => _MainButtonState();
}

class _MainButtonState extends State<MainButton> {
  final _states = WidgetStatesController();

  @override
  void dispose() {
    _states.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final busy = widget.busy;
    return FilledButton(
      // Not disabled while it is busy: a screen reader would lose its place.
      onPressed: busy ? () {} : widget.onPress,
      statesController: _states,
      style: ButtonStyle(
        minimumSize: const WidgetStatePropertyAll(Size.fromHeight(LookSize.button)),
        padding: const WidgetStatePropertyAll(
          EdgeInsetsDirectional.fromSTEB(
            LookSpace.edge,
            LookSpace.tight,
            LookSize.circleInset,
            LookSpace.tight,
          ),
        ),
        backgroundColor: WidgetStatePropertyAll(busy ? colours.bone : colours.brand),
        foregroundColor: WidgetStatePropertyAll(busy ? colours.ink : colours.onBrand),
        textStyle: const WidgetStatePropertyAll(LookType.strong),
        shape: const WidgetStatePropertyAll(StadiumBorder()),
        // A ring around the button for whoever uses keys, as far away as it is wide.
        side: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.focused)
              ? BorderSide(color: colours.link, width: LookSize.focus, strokeAlign: 3)
              : BorderSide.none,
        ),
        // The arrow answers the finger instead.
        overlayColor: const WidgetStatePropertyAll(Colors.transparent),
        splashFactory: NoSplash.splashFactory,
        elevation: const WidgetStatePropertyAll(0),
        animationDuration: Duration.zero,
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        visualDensity: VisualDensity.standard,
      ),
      child: Row(
        children: [
          Expanded(child: Text(widget.text)),
          const SizedBox(width: LookSpace.close),
          ValueListenableBuilder(
            valueListenable: _states,
            builder: (context, states, circle) => AnimatedSlide(
              duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.press,
              // The arrow goes where it points.
              offset: states.contains(WidgetState.pressed) && !busy
                  ? const Offset(-LookSpace.hair / LookSize.circle, 0)
                  : Offset.zero,
              child: circle,
            ),
            child: Container(
              width: LookSize.circle,
              height: LookSize.circle,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: busy ? colours.disc : colours.onBrand,
                border: busy
                    ? Border.all(
                        color: colours.discEdge,
                        width: 1.5,
                        strokeAlign: BorderSide.strokeAlignOutside,
                      )
                    : null,
              ),
              child: busy ? const FillingNoon() : LookIcon(LookIcons.forward, colour: colours.onDark),
            ),
          ),
        ],
      ),
    );
  }
}
