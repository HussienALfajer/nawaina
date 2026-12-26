import 'package:flutter/widgets.dart';

import '../generated/look.dart';
import '../press_motion.dart';

/// Shows one page after another on the same paper: the old one leaves by a fifth of its width and fades,
/// the new one comes from the other side. In Arabic, forward comes from the left.
class Pages extends StatefulWidget {
  const Pages({required this.at, required this.child, super.key});

  /// Which page it is. A higher one comes after a lower one.
  final int at;
  final Widget child;

  @override
  State<Pages> createState() => _PagesState();
}

class _PagesState extends State<Pages> with SingleTickerProviderStateMixin {
  late final _time =
      AnimationController(vsync: this, duration: LookMotion.pageWaits + LookMotion.pageComes, value: 1)
        ..addStatusListener((status) {
          if (status.isCompleted && _old != null) setState(() => _old = null);
        });
  final _key = GlobalKey();

  /// The page that leaves, as high as it was.
  ({int at, Widget child, double height})? _old;

  @override
  void didUpdateWidget(Pages before) {
    super.didUpdateWidget(before);
    if (before.at == widget.at) return;
    if (MediaQuery.disableAnimationsOf(context)) {
      _old = null;
      _time.value = 1;
      return;
    }
    final height = (_key.currentContext?.findRenderObject() as RenderBox?)?.size.height ?? 0;
    _old = (at: before.at, child: before.child, height: height);
    _time.forward(from: 0);
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final whole = _time.duration!.inMilliseconds;
    final (waits, out) = (LookMotion.pageWaits.inMilliseconds, LookMotion.pageLeaves.inMilliseconds);
    final old = _old;
    // Forward the world passes to the right, as everywhere with us.
    final side = old != null && old.at > widget.at ? -1.0 : 1.0;
    final leaving = _time.drive(CurveTween(curve: Interval(0, out / whole, curve: leaves)));
    final coming = _time.drive(CurveTween(curve: Interval(waits / whole, 1, curve: comes)));

    Widget page(int at, Widget child, {double? height}) => Positioned(
      // The same page keeps its state while it leaves. Without a place it takes the room it needs.
      key: ValueKey(at),
      top: height == null ? null : 0,
      left: height == null ? null : 0,
      right: height == null ? null : 0,
      height: height,
      child: IgnorePointer(
        ignoring: height != null,
        child: ExcludeSemantics(
          excluding: height != null,
          child: AnimatedBuilder(
            animation: _time,
            builder: (context, child) => Opacity(
              opacity: height == null ? coming.value : 1 - leaving.value,
              child: FractionalTranslation(
                translation: Offset(
                  height == null ? -.3 * side * (1 - coming.value) : .22 * side * leaving.value,
                  0,
                ),
                child: child,
              ),
            ),
            child: child,
          ),
        ),
      ),
    );

    return Stack(
      key: _key,
      fit: StackFit.passthrough,
      clipBehavior: Clip.none,
      children: [
        if (old != null) page(old.at, old.child, height: old.height),
        page(widget.at, widget.child),
      ],
    );
  }
}
