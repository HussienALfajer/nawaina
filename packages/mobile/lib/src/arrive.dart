import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'press_motion.dart';

/// The contents of a new page or sheet, one after another from a little below. They can be pressed on the
/// way, and they are simply there for whoever turned movement off.
class Arriving extends StatefulWidget {
  const Arriving({required this.builder, this.after = Duration.zero, super.key});

  /// Lays the contents out; `one` wraps each of them in the order in which it is called.
  final Widget Function(BuildContext context, Widget Function(Widget child) one) builder;
  final Duration after;

  @override
  State<Arriving> createState() => _ArrivingState();
}

class _ArrivingState extends State<Arriving> with SingleTickerProviderStateMixin {
  static const _most = 22;
  late final _time = AnimationController(
    vsync: this,
    duration: widget.after + LookMotion.contents + LookMotion.contentsApart * _most,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _time.value = 1;
    } else if (_time.value == 0) {
      _time.forward();
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    var count = 0;
    final whole = _time.duration!.inMicroseconds;
    return widget.builder(context, (child) {
      final from = widget.after + LookMotion.contentsApart * (count++).clamp(0, _most);
      final passed = _time.drive(
        CurveTween(
          curve: Interval(
            from.inMicroseconds / whole,
            ((from + LookMotion.contents).inMicroseconds / whole).clamp(0, 1),
            curve: comes,
          ),
        ),
      );
      return FadeTransition(
        opacity: passed,
        child: AnimatedBuilder(
          animation: passed,
          builder: (context, child) =>
              Transform.translate(offset: Offset(0, 18 * (1 - passed.value)), child: child),
          child: child,
        ),
      );
    });
  }
}

/// A notice or a line that changes with what the person does: the new one rises into its place.
class LineComes extends StatelessWidget {
  const LineComes({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    // Another text is another line.
    key: child.key,
    tween: Tween(begin: 0.0, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.lineComes,
    curve: comes,
    builder: (context, passed, child) => Opacity(
      opacity: passed.clamp(0, 1),
      child: Transform.translate(offset: Offset(0, 12 * (1 - passed)), child: child),
    ),
    child: child,
  );
}
