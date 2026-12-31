import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'pressable.dart';

typedef BarTab = ({String word, LookShape icon});

/// The bar that floats over the pages: the way home alone in a circle, and the other three beside it.
class FloatingBar extends StatefulWidget {
  const FloatingBar({
    required this.tabs,
    required this.chosen,
    required this.onChoose,
    required this.isShown,
    this.newsAt,
    super.key,
  });

  /// The tab behind which something waits to be read.
  final int? newsAt;

  /// The way home first.
  final List<BarTab> tabs;

  final int chosen;
  final ValueChanged<int> onChoose;
  final bool isShown;

  @override
  State<FloatingBar> createState() => _FloatingBarState();
}

class _FloatingBarState extends State<FloatingBar> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.tabIcon, value: 1);
  late int _before = widget.chosen;

  static const _circle = 82.0;
  static const _gap = 9.0;
  static const _height = 74.0;

  @override
  void didUpdateWidget(FloatingBar old) {
    super.didUpdateWidget(old);
    if (old.chosen == widget.chosen) return;
    _before = old.chosen;
    if (MediaQuery.disableAnimationsOf(context)) {
      _time.value = 1;
    } else {
      _time.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  /// The middle of a tab from the start of the bar.
  static double _middle(int tab, double width) {
    if (tab == 0) return _circle / 2;
    final one = (width - _circle - _gap) / 3;
    return _circle + _gap + one * (tab - .5);
  }

  @override
  Widget build(BuildContext context) {
    final isNight = Theme.brightnessOf(context) == Brightness.dark;
    Widget ground(Widget child) => DecoratedBox(
      decoration: BoxDecoration(
        // Black by day and by night, as the drawing has it.
        color: isNight ? LookColours.night.card : LookColours.day.onBrand,
        borderRadius: const BorderRadius.all(LookCorner.full),
        border: isNight ? Border.all(color: LookColours.night.edge) : null,
        boxShadow: [
          BoxShadow(
            color: LookColours.day.onBrand.withValues(alpha: .27),
            offset: const Offset(0, 10),
            blurRadius: 28,
          ),
        ],
      ),
      child: child,
    );
    Widget tab(int id) => _Tab(
      word: widget.tabs[id].word,
      icon: widget.tabs[id].icon,
      isChosen: id == widget.chosen,
      hasNews: id == widget.newsAt,
      time: _time,
      onPress: () => widget.onChoose(id),
    );
    final bar = MediaQuery.withClampedTextScaling(
      // Four words must stay beside each other. What they lead to grows with the setting of the phone.
      maxScaleFactor: 1.15,
      child: SizedBox(
        height: _height,
        child: LayoutBuilder(
          builder: (context, space) => Stack(
            children: [
              Row(
                spacing: _gap,
                children: [
                  SizedBox(width: _circle, height: _height, child: ground(tab(0))),
                  Expanded(
                    child: SizedBox(
                      height: _height,
                      child: ground(
                        Row(
                          children: [
                            for (var id = 1; id < widget.tabs.length; id += 1) Expanded(child: tab(id)),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              PositionedDirectional(
                bottom: 9,
                start: _middle(widget.chosen, space.maxWidth) - 7,
                child: IgnorePointer(
                  child: AnimatedBuilder(
                    animation: _time,
                    builder: (context, mark) => _drop(
                      _middle(_before, space.maxWidth) - _middle(widget.chosen, space.maxWidth),
                      mark!,
                    ),
                    child: Container(
                      width: 14,
                      height: 14,
                      decoration: BoxDecoration(color: LookColours.day.brand, shape: BoxShape.circle),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
    final isStill = MediaQuery.disableAnimationsOf(context);
    return IgnorePointer(
      ignoring: !widget.isShown,
      child: ExcludeSemantics(
        excluding: !widget.isShown,
        child: ExcludeFocus(
          excluding: !widget.isShown,
          child: AnimatedSlide(
            // Also from behind the three buttons of a phone, through which it could be seen.
            offset: Offset(0, widget.isShown ? 0 : 1.6 + MediaQuery.viewPaddingOf(context).bottom / _height),
            duration: isStill ? Duration.zero : LookMotion.tabBarGoes,
            curve: const Cubic(.2, .9, .25, 1),
            child: bar,
          ),
        ),
      ),
    );
  }

  /// The yellow runs out of one icon, along the floor of the bar, and into the next.
  Widget _drop(double from, Widget mark) {
    final passed = _time.value * LookMotion.tabIcon.inMilliseconds / LookMotion.tabMark.inMilliseconds;
    if (passed >= 1) return const SizedBox.square(dimension: 14);
    const steps = [
      // when, how much of the way is left, how high, how wide, how tall, how much of it is seen
      (.0, 1.0, -26.0, .5, .5, .0),
      (.12, 1.0, -20.0, .8, 1.3, 1.0),
      (.3, 1.0, .0, 1.5, .6, 1.0),
      (.5, .5, .0, 0.0, .5, 1.0),
      (.68, .0, .0, 1.5, .6, 1.0),
      (.86, .0, -20.0, .8, 1.4, 1.0),
      (1.0, .0, -28.0, .4, .4, .0),
    ];
    final next = steps.indexWhere((step) => step.$1 > passed);
    final (a, b) = (steps[next - 1], steps[next]);
    final part = (passed - a.$1) / (b.$1 - a.$1);
    double mix(double from, double to) => from + (to - from) * part;
    // In the middle of a long way it is long.
    double wide(double given) => given == 0 ? 1.5 + from.abs() / 40 : given;
    // «start» is on the right.
    return Opacity(
      opacity: mix(a.$6, b.$6).clamp(0, 1),
      child: Transform.translate(
        offset: Offset(-from * mix(a.$2, b.$2), mix(a.$3, b.$3)),
        child: Transform.scale(scaleX: mix(wide(a.$4), wide(b.$4)), scaleY: mix(a.$5, b.$5), child: mark),
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({
    required this.word,
    required this.icon,
    required this.isChosen,
    required this.hasNews,
    required this.time,
    required this.onPress,
  });

  final String word;
  final LookShape icon;
  final bool isChosen;
  final bool hasNews;
  final Animation<double> time;
  final VoidCallback onPress;

  static final _lands = TweenSequence([
    TweenSequenceItem(tween: ConstantTween(Offset.zero), weight: 60),
    TweenSequenceItem(
      tween: Tween(begin: Offset.zero, end: const Offset(.16, -.08)),
      weight: 18,
    ),
    TweenSequenceItem(
      tween: Tween(begin: const Offset(.16, -.08), end: Offset.zero),
      weight: 22,
    ),
  ]);

  @override
  Widget build(BuildContext context) => Pressable(
    label: hasNews ? [word, Texts.of(context).teamAnswered].join(Texts.of(context).comma) : word,
    isSelected: isChosen,
    onPress: onPress,
    corners: const BorderRadius.all(LookCorner.full),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      spacing: 2,
      children: [
        AnimatedBuilder(
          animation: time,
          builder: (context, icon) {
            final by = isChosen ? _lands.evaluate(time) : Offset.zero;
            return Transform.scale(scaleX: 1 + by.dx, scaleY: 1 + by.dy, child: icon);
          },
          child: NewsDot(
            isShown: hasNews,
            child: ChosenIcon(icon, isChosen: isChosen, colours: LookColours.night),
          ),
        ),
        Padding(
          padding: EdgeInsets.zero,
          child: Text(
            word,
            softWrap: false,
            style: LookType.office.copyWith(
              color: isChosen ? LookColours.day.onDark : LookColours.day.onDarkSoft,
              fontWeight: isChosen ? FontWeight.w700 : FontWeight.w400,
            ),
          ),
        ),
      ],
    ),
  );
}

/// A dot at the corner of an icon: behind it is something to read.
class NewsDot extends StatelessWidget {
  const NewsDot({required this.isShown, required this.child, super.key});
  final bool isShown;
  final Widget child;

  @override
  Widget build(BuildContext context) => !isShown
      ? child
      : Stack(
          clipBehavior: Clip.none,
          children: [
            child,
            PositionedDirectional(
              top: -2,
              end: -3,
              child: Container(
                width: 11,
                height: 11,
                decoration: BoxDecoration(color: LookColours.day.danger, shape: BoxShape.circle),
              ),
            ),
          ],
        );
}
