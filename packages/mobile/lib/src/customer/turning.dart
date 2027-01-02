import 'dart:async';
import 'dart:math';

import 'package:flutter/rendering.dart' show RenderStack;
import 'package:flutter/widgets.dart';

import '../generated/look.dart';
import '../press_motion.dart';
import '../theme.dart';

/// The ways from one page to the next (the `motion` skill). In Arabic, forward comes from the left.
enum Turn { push, pop, fade, rise, drop, circle }

/// How a page stands while it comes or leaves.
typedef _Shape = ({Offset offset, double scale, double opacity, _Circle? circle});

/// Shows one page of the customer app after another.
class Turning extends StatefulWidget {
  const Turning({required this.at, required this.turn, required this.child, super.key});

  /// Which page it is.
  final String at;
  final Turn Function(String from, String to) turn;
  final Widget child;

  @override
  State<Turning> createState() => _TurningState();
}

class _TurningState extends State<Turning> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this)
    ..addStatusListener((status) {
      if (status.isCompleted && _old != null) setState(() => _old = null);
    });

  /// The page that leaves.
  ({String at, Widget child, int round})? _old;
  Turn _turn = Turn.push;
  Offset? _finger;
  int _round = 0;
  final _travellers = <String, GlobalKey>{};
  Map<String, Rect> _before = const {};

  @override
  void didUpdateWidget(Turning before) {
    super.didUpdateWidget(before);
    if (before.at == widget.at) return;
    _round += 1;
    _turn = widget.turn(before.at, widget.at);
    if (MediaQuery.disableAnimationsOf(context)) {
      _old = null;
      _before = const {};
      return;
    }
    _before = {
      for (final MapEntry(key: name, value: key) in _travellers.entries)
        if (key.currentContext?.findRenderObject() case final RenderBox box when box.hasSize)
          // One that a long list keeps alive while it is scrolled away stands nowhere, and travels from nowhere.
          if (box.localToGlobal(Offset.zero) case final at when at.isFinite) name: at & box.size,
    };
    _travellers.clear();
    _old = (at: before.at, child: before.child, round: _round - 1);
    _time
      ..duration = switch (_turn) {
        Turn.push || Turn.pop => LookMotion.pageWaits + LookMotion.pageComes,
        Turn.fade => LookMotion.pageWaits + LookMotion.pageFades,
        Turn.rise => LookMotion.pageRises,
        Turn.drop => LookMotion.endReveals,
        Turn.circle => LookMotion.pageCircle,
      }
      ..forward(from: 0);
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  /// How long the contents of the new page wait.
  Duration get _wait => switch (_turn) {
    _ when _old == null => const Duration(milliseconds: 40),
    Turn.push || Turn.pop => const Duration(milliseconds: 110),
    Turn.fade => const Duration(milliseconds: 40),
    Turn.rise => const Duration(milliseconds: 160),
    Turn.drop => const Duration(milliseconds: 200),
    Turn.circle => const Duration(milliseconds: 240),
  };

  /// A part of the whole movement, by its own length and curve.
  double _part(double value, Duration length, Curve curve, [Duration waits = Duration.zero]) {
    final passed = value * _time.duration!.inMicroseconds - waits.inMicroseconds;
    return curve.transform((passed / length.inMicroseconds).clamp(0.0, 1.0));
  }

  _Shape _leaving(double value, Size size) {
    final side = _turn == Turn.pop ? -1.0 : 1.0;
    switch (_turn) {
      case Turn.push || Turn.pop:
        final out = _part(value, LookMotion.pageLeaves, leaves);
        return (offset: Offset(side * .22 * size.width * out, 0), scale: 1, opacity: 1 - out, circle: null);
      case Turn.fade:
        final out = _part(value, LookMotion.pageLeaves, Curves.easeOut);
        return (offset: Offset.zero, scale: 1, opacity: 1 - out, circle: null);
      case Turn.rise:
        final out = _part(value, LookMotion.pageRises, comes);
        return (offset: Offset.zero, scale: 1 - .08 * out, opacity: 1 - .75 * out, circle: null);
      case Turn.drop:
        final out = _part(value, LookMotion.endFalls, leaves);
        return (offset: Offset(0, 1.04 * size.height * out), scale: 1, opacity: 1, circle: null);
      case Turn.circle:
        final out = _part(value, LookMotion.pageCircle, comes);
        return (offset: Offset.zero, scale: 1 - .04 * out, opacity: 1, circle: null);
    }
  }

  _Shape _coming(double value, Size size) {
    final side = _turn == Turn.pop ? 1.0 : -1.0;
    switch (_turn) {
      case Turn.push || Turn.pop:
        final come = _part(value, LookMotion.pageComes, comes, LookMotion.pageWaits);
        return (
          offset: Offset(side * .3 * size.width * (1 - come), 0),
          scale: 1,
          opacity: come,
          circle: null,
        );
      case Turn.fade:
        final come = _part(value, LookMotion.pageFades, comes, LookMotion.pageWaits);
        return (offset: Offset.zero, scale: 1, opacity: come, circle: null);
      case Turn.rise:
        final come = _part(value, LookMotion.pageRises, const Cubic(.2, 1.12, .3, 1));
        return (offset: Offset(0, size.height * (1 - come)), scale: 1, opacity: 1, circle: null);
      case Turn.drop:
        final come = _part(value, LookMotion.endReveals, comes);
        return (offset: Offset.zero, scale: .93 + .07 * come, opacity: .4 + .6 * come, circle: null);
      case Turn.circle:
        final centre = _finger ?? Offset(size.width / 2, size.height * .75);
        final come = _part(value, LookMotion.pageCircle, const Cubic(.45, .05, .2, 1));
        return (offset: Offset.zero, scale: 1, opacity: 1, circle: _Circle(centre, come));
    }
  }

  static const _Shape _still = (offset: Offset.zero, scale: 1, opacity: 1, circle: null);

  /// Always the same widgets, also around a page that stands still. Otherwise the page would be built anew when
  /// the movement ends: its contents would come a second time, and what it had asked for would be asked again.
  static Widget _shaped(_Shape shape, Widget page) => Transform(
    alignment: Alignment.center,
    transform: Matrix4.identity()
      ..translateByDouble(shape.offset.dx, shape.offset.dy, 0, 1)
      ..scaleByDouble(shape.scale, shape.scale, 1, 1),
    child: Opacity(
      opacity: shape.opacity.clamp(0, 1),
      child: ClipPath(
        clipper: shape.circle,
        clipBehavior: shape.circle == null ? Clip.none : Clip.antiAlias,
        child: page,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: (event) => _finger = event.localPosition,
    child: LayoutBuilder(
      builder: (context, space) {
        final size = space.biggest;
        final ground = coloursOf(context).ground;
        final old = _old;
        Widget page(int round, Widget child, {required bool isLeaving}) => Positioned.fill(
          // The same page keeps its state while it leaves.
          key: ValueKey(round),
          child: IgnorePointer(
            ignoring: isLeaving,
            child: ExcludeSemantics(
              excluding: isLeaving,
              child: AnimatedBuilder(
                animation: _time,
                builder: (context, page) => _shaped(
                  _old == null
                      ? _still
                      : isLeaving
                      ? _leaving(_time.value, size)
                      : _coming(_time.value, size),
                  page!,
                ),
                child: ColoredBox(color: ground, child: child),
              ),
            ),
          ),
        );
        final leaving = old == null
            ? null
            : page(old.round, _Page(turning: this, isLeaving: true, child: old.child), isLeaving: true);
        final coming = page(
          _round,
          _Page(turning: this, isLeaving: false, child: widget.child),
          isLeaving: false,
        );
        return ColoredBox(
          color: ground,
          child: Stack(
            clipBehavior: Clip.hardEdge,
            // What falls away lies above the page that it uncovers.
            children: _turn == Turn.drop ? [coming, ?leaving] : [?leaving, coming],
          ),
        );
      },
    ),
  );
}

class _Circle extends CustomClipper<Path> {
  _Circle(this.centre, this.part);
  final Offset centre;
  final double part;

  @override
  Path getClip(Size size) {
    final furthest = Offset(max(centre.dx, size.width - centre.dx), max(centre.dy, size.height - centre.dy));
    return Path()..addOval(Rect.fromCircle(center: centre, radius: furthest.distance * part));
  }

  @override
  bool shouldReclip(_Circle old) => old.part != part || old.centre != centre;
}

class _Page extends InheritedWidget {
  const _Page({required this.turning, required this.isLeaving, required super.child});
  final _TurningState turning;
  final bool isLeaving;

  @override
  bool updateShouldNotify(_Page old) => false;
}

/// How long the contents of a page wait while it comes.
Duration waitOf(BuildContext context) =>
    context.getInheritedWidgetOfExactType<_Page>()?.turning._wait ?? Duration.zero;

/// The same thing on both pages goes from its old place to its new one.
class Travels extends StatefulWidget {
  const Travels({required this.name, required this.child, super.key});

  final String name;
  final Widget child;

  @override
  State<Travels> createState() => _TravelsState();
}

class _TravelsState extends State<Travels> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: LookMotion.travels, value: 1);
  final _key = GlobalKey();
  Rect? _from;
  Rect? _to;
  bool _hasLooked = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_hasLooked) return;
    _hasLooked = true;
    final page = context.getInheritedWidgetOfExactType<_Page>();
    if (page == null || page.isLeaving) return;
    _from = page.turning._before[widget.name];
    page.turning._travellers[widget.name] = _key;
    if (_from == null || MediaQuery.disableAnimationsOf(context)) return;
    _time.value = 0;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final box = context.findRenderObject()! as RenderBox;
      final page = context.findAncestorRenderObjectOfType<RenderStack>();
      // Where it will stand once its page is there, not where the page has just carried it.
      _to = box.localToGlobal(Offset.zero, ancestor: page) & box.size;
      if (page != null) _to = _to!.shift(page.localToGlobal(Offset.zero));
      unawaited(_time.forward());
    });
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _time,
    builder: (context, child) {
      final (from, to) = (_from, _to);
      final left = 1 - comes.transform(_time.value);
      return Transform(
        transform: from == null || to == null || left == 0 || to.isEmpty
            ? Matrix4.identity()
            : (Matrix4.identity()
                ..translateByDouble((from.left - to.left) * left, (from.top - to.top) * left, 0, 1)
                ..scaleByDouble(
                  1 + (from.width / to.width - 1) * left,
                  1 + (from.height / to.height - 1) * left,
                  1,
                  1,
                )),
        child: child,
      );
    },
    child: KeyedSubtree(key: _key, child: widget.child),
  );
}
