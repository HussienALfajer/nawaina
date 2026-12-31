import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../generated/look.dart';
import '../l10n/texts.dart';
import '../pressable.dart';
import '../theme.dart';

/// Five stars, of which so many are chosen. They turn into their place one after another.
class Stars extends StatelessWidget {
  const Stars({required this.chosen, required this.isOnYellow, required this.onChoose, super.key});
  final int chosen;

  /// There they are filled with black, because yellow would not be seen.
  final bool isOnYellow;
  final ValueChanged<int> onChoose;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.center,
    spacing: 2,
    children: [
      for (var star = 1; star <= 5; star += 1)
        Flexible(
          child: _Star(
            star,
            isChosen: chosen == star,
            isFilled: star <= chosen,
            isOnYellow: isOnYellow,
            onPress: () => onChoose(star),
          ),
        ),
    ],
  );
}

class _Star extends StatefulWidget {
  const _Star(
    this.number, {
    required this.isChosen,
    required this.isFilled,
    required this.isOnYellow,
    required this.onPress,
  });
  final int number;
  final bool isChosen;
  final bool isFilled;
  final bool isOnYellow;
  final VoidCallback onPress;

  @override
  State<_Star> createState() => _StarState();
}

class _StarState extends State<_Star> with SingleTickerProviderStateMixin {
  late final _turn = AnimationController(vsync: this, duration: LookMotion.starTurns, value: 1);
  Timer? _waits;

  static final _size = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: .55), weight: 30),
    TweenSequenceItem(tween: Tween(begin: .55, end: 1.22), weight: 40),
    TweenSequenceItem(tween: Tween(begin: 1.22, end: 1.0), weight: 30),
  ]);
  static final _angle = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 0.0, end: -24.0), weight: 30),
    TweenSequenceItem(tween: Tween(begin: -24.0, end: 6.0), weight: 40),
    TweenSequenceItem(tween: Tween(begin: 6.0, end: 0.0), weight: 30),
  ]);

  @override
  void didUpdateWidget(_Star old) {
    super.didUpdateWidget(old);
    if (!widget.isFilled || old.isFilled || MediaQuery.disableAnimationsOf(context)) return;
    _waits?.cancel();
    _waits = Timer(LookMotion.starsApart * (widget.number - 1), () => unawaited(_turn.forward(from: 0)));
  }

  @override
  void dispose() {
    _waits?.cancel();
    _turn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final (fill, line) = widget.isOnYellow
        ? (LookColours.day.onBrand, LookColours.day.onBrand)
        : (colours.brand, widget.isFilled ? colours.onBrand : colours.ink);
    return Pressable(
      label: Texts.of(context).starsOfFive('${widget.number}'),
      isChecked: widget.isChosen,
      onPress: widget.onPress,
      corners: const BorderRadius.all(LookCorner.tile),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 54, minHeight: 54),
        child: Center(
          child: AnimatedBuilder(
            animation: _turn,
            builder: (context, star) => Transform.rotate(
              angle: _angle.transform(_turn.value) * pi / 180,
              child: Transform.scale(scale: _size.transform(_turn.value), child: star),
            ),
            child: CustomPaint(
              size: const Size.square(42),
              painter: _StarPainter(fill: widget.isFilled ? fill : null, line: line),
            ),
          ),
        ),
      ),
    );
  }
}

class _StarPainter extends CustomPainter {
  _StarPainter({required this.line, this.fill});
  final Color line;
  final Color? fill;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    if (fill case final fill?) canvas.drawPath(LookIcons.star.chosen!, Paint()..color = fill);
    canvas.drawPath(
      LookIcons.star.line!,
      Paint()
        ..color = line
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_StarPainter old) => old.fill != fill || old.line != line;
}

/// The average beside a name. Until there are enough ratings everybody reads the word for "new" (AC-10 of S-024).
class AverageMark extends StatelessWidget {
  const AverageMark(this.average, {super.key});
  final num? average;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final style = Driving.style(context, LookType.label).copyWith(color: colours.ink);
    final average = this.average;
    if (average == null) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.tight),
        decoration: BoxDecoration(
          color: colours.brandPale,
          borderRadius: const BorderRadius.all(LookCorner.full),
        ),
        child: Text(texts.isNew, style: style.copyWith(color: colours.onBrand)),
      );
    }
    final number = average.toStringAsFixed(1);
    return Semantics(
      excludeSemantics: true,
      label: texts.averageIs(number),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: LookSpace.hair,
        children: [
          CustomPaint(
            size: const Size.square(20),
            painter: _StarPainter(fill: colours.brand, line: colours.ink),
          ),
          Text(number, style: style.copyWith(fontWeight: LookType.strong.fontWeight)),
        ],
      ),
    );
  }
}

/// A name and what people say of it, below each other where the letters are large.
class NameAndAverage extends StatelessWidget {
  const NameAndAverage(this.name, this.average, {super.key});
  final String name;
  final num? average;

  @override
  Widget build(BuildContext context) => Wrap(
    crossAxisAlignment: WrapCrossAlignment.center,
    spacing: LookSpace.tight,
    children: [
      Text(name, style: LookType.captain.copyWith(color: coloursOf(context).ink)),
      AverageMark(average),
    ],
  );
}
