import 'dart:async';

import 'package:flutter/widgets.dart';

import '../amount.dart';
import '../generated/look.dart';
import '../press_motion.dart';

/// Digits that turn like a meter when the number changes, the last one first. A screen reader hears one
/// number.
class Rolling extends StatefulWidget {
  const Rolling(
    this.minor, {
    required this.style,
    this.from,
    this.end,
    this.endStyle,
    this.isEndBelow = false,
    this.apart = LookSpace.hair,
    super.key,
  });

  /// An amount in minor units.
  final int minor;

  /// What it shows first. Without it the digits begin at zero.
  final int? from;
  final TextStyle style;

  /// What stands after it, such as the currency.
  final String? end;
  final TextStyle? endStyle;

  /// Where the width is needed for something else.
  final bool isEndBelow;

  /// Between the number and what stands after it.
  final double apart;

  @override
  State<Rolling> createState() => _RollingState();
}

class _RollingState extends State<Rolling> {
  bool _isThere = false;
  Timer? _begins;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_isThere || _begins != null) return;
    if (MediaQuery.disableAnimationsOf(context)) {
      _isThere = true;
    } else {
      _begins = Timer(const Duration(milliseconds: 90), () => setState(() => _isThere = true));
    }
  }

  @override
  void dispose() {
    _begins?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = digits(_isThere ? widget.minor : widget.from ?? widget.minor);
    final isStill = MediaQuery.disableAnimationsOf(context);
    final height = MediaQuery.textScalerOf(context).scale(widget.style.fontSize!) * widget.style.height!;
    return Semantics(
      container: true,
      label: [digits(widget.minor), ?widget.end].join('\u00a0'),
      excludeSemantics: true,
      child: Flex(
        direction: widget.isEndBelow ? Axis.vertical : Axis.horizontal,
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: widget.isEndBelow ? CrossAxisAlignment.center : CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        spacing: widget.isEndBelow ? 0 : widget.apart,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            textDirection: TextDirection.ltr,
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              for (final (index, letter) in text.split('').indexed)
                _letter(letter, text.length - index, height, isStill),
            ],
          ),
          if (widget.end case final end?) Text(end, style: widget.endStyle ?? widget.style),
        ],
      ),
    );
  }

  Widget _letter(String letter, int place, double height, bool isStill) {
    final value = int.tryParse(letter);
    // The word itself holds the width and the line. The others pass over it in a window.
    if (value == null) return Text(letter, key: ValueKey((place, letter)), style: widget.style);
    return _Digit(
      key: ValueKey(place),
      value: _isThere || widget.from != null ? value : 0,
      style: widget.style,
      height: height,
      duration: isStill ? Duration.zero : LookMotion.digits + LookMotion.digitsApart * (place - 1),
      waits: isStill ? Duration.zero : LookMotion.digitsApart * (place - 1),
    );
  }
}

class _Digit extends StatelessWidget {
  const _Digit({
    required this.value,
    required this.style,
    required this.height,
    required this.duration,
    required this.waits,
    super.key,
  });

  final int value;
  final TextStyle style;
  final double height;
  final Duration duration;
  final Duration waits;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(end: value.toDouble()),
    duration: duration,
    curve: duration == Duration.zero
        ? Curves.linear
        : Interval(waits.inMicroseconds / duration.inMicroseconds, 1, curve: comes),
    builder: (context, at, _) {
      final low = at.floor().clamp(0, 9);
      final rest = at - low;
      if (rest < .001) return Text('$low', style: style);
      return ClipRect(
        child: Stack(
          children: [
            // Only two of them can be seen at once.
            Transform.translate(
              offset: Offset(0, -rest * height),
              child: Text('$low', style: style),
            ),
            Transform.translate(
              offset: Offset(0, (1 - rest) * height),
              child: Text('${(low + 1).clamp(0, 9)}', style: style),
            ),
          ],
        ),
      );
    },
  );
}
