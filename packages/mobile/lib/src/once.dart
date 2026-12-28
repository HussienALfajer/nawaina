import 'package:flutter/widgets.dart';

import 'generated/look.dart';

/// Runs once from the moment it appears.
class Once extends StatelessWidget {
  const Once({
    required this.after,
    required this.duration,
    required this.curve,
    required this.builder,
    this.child,
    super.key,
  });
  final Duration after;
  final Duration duration;
  final Curve curve;
  final Widget Function(double passed, Widget? child) builder;
  final Widget? child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: 0.0, end: 1.0),
    duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : after + duration,
    builder: (context, passed, child) => builder(
      passed >= 1
          ? 1
          : Interval(
              after.inMicroseconds / (after + duration).inMicroseconds,
              1,
              curve: curve,
            ).transform(passed),
      child,
    ),
    child: child,
  );
}

/// The receipt comes out of a slot.
class Printed extends StatelessWidget {
  const Printed({required this.child, this.after = const Duration(milliseconds: 1500), super.key});

  /// How long it waits for what comes before it.
  final Duration after;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Container(
        height: 8,
        margin: const EdgeInsets.symmetric(horizontal: 4),
        decoration: BoxDecoration(
          color: LookColours.day.onBrand,
          borderRadius: const BorderRadius.all(LookCorner.full),
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14),
        child: ClipRect(
          child: Once(
            after: after,
            duration: LookMotion.receiptPrints,
            curve: const Cubic(.3, .1, .3, 1),
            builder: (passed, paper) =>
                FractionalTranslation(translation: Offset(0, passed - 1), child: paper),
            child: child,
          ),
        ),
      ),
    ],
  );
}
