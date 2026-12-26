import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'noon.dart';
import 'pressable.dart';
import 'theme.dart';

/// From the words of the pull to its edge: the destination on the left, the circle on the right.
const besidePull = EdgeInsets.fromLTRB(
  LookSpace.near + LookSize.iconInTile + LookSpace.tight,
  LookSpace.tight,
  LookSize.pull + LookSpace.tight,
  LookSpace.tight,
);

/// Orders a taxi, and nothing else: it makes a real captain drive, so a press alone is not enough. A
/// keyboard and a screen reader press it.
class Pull extends StatefulWidget {
  const Pull({
    required this.text,
    required this.sending,
    required this.onOrder,
    this.missing,
    this.offline = false,
    super.key,
  });

  final String text;

  /// What it says while the order is under way.
  final String sending;

  /// Sends the order. Until it has been answered, nobody can order again (INV-11).
  final Future<void> Function() onOrder;

  /// What has to be chosen first.
  final String? missing;
  final bool offline;

  @override
  State<Pull> createState() => _PullState();
}

class _PullState extends State<Pull> with SingleTickerProviderStateMixin {
  /// A press moves the circle this far, so that people see what to do.
  static const _hint = 44.0;

  /// The words are gone when the circle has come this far.
  static const _wordsGone = 90.0;

  /// How far the circle has gone, in logical pixels.
  late final _pulled = AnimationController.unbounded(vsync: this, value: 0);
  Timer? _hintEnds;
  bool _isSending = false;
  bool _hasRing = false;
  double _way = 0;

  bool get _stands => widget.offline || widget.missing != null;

  @override
  void didUpdateWidget(Pull old) {
    super.didUpdateWidget(old);
    // The connection can go while a finger holds the circle.
    if (_stands && !_isSending) {
      _hintEnds?.cancel();
      _pulled.value = 0;
    }
  }

  @override
  void dispose() {
    _hintEnds?.cancel();
    _pulled.dispose();
    super.dispose();
  }

  void _go(double place) {
    if (MediaQuery.disableAnimationsOf(context)) {
      _pulled.value = place;
    } else {
      unawaited(
        _pulled.animateTo(place, duration: LookMotion.pullBack, curve: const Cubic(0.3, 0.9, 0.4, 1)),
      );
    }
  }

  Future<void> _order() async {
    if (_isSending || _stands) return;
    _hintEnds?.cancel();
    setState(() => _isSending = true);
    _go(_way);
    try {
      await widget.onOrder();
    } on Object catch (error) {
      // The screen says what went wrong. The pull only becomes usable again.
      debugPrint('The order failed: $error');
    }
    if (!mounted) return;
    setState(() => _isSending = false);
    _go(0);
  }

  void _showHow() {
    _go(_hint);
    _hintEnds?.cancel();
    _hintEnds = Timer(LookMotion.pullHint, () {
      if (mounted && !_isSending) _go(0);
    });
  }

  void _moveBy(DragUpdateDetails details) {
    if (_isSending || _stands) return;
    _pulled.value = (_pulled.value - details.delta.dx).clamp(0, _way);
  }

  void _letGo() {
    if (_isSending || _stands) return;
    if (_way > 0 && _pulled.value >= _way * lookPullOrdersAt) {
      unawaited(_order());
    } else {
      _go(0);
    }
  }

  @override
  Widget build(BuildContext context) {
    final reason = widget.offline ? Texts.of(context).waitsForInternet : widget.missing;
    final canMove = !_isSending && !_stands;
    return Semantics(
      container: true,
      excludeSemantics: true,
      button: true,
      enabled: canMove,
      // Its name stays while it sends, so that a screen reader does not lose it.
      label: reason ?? widget.text,
      value: _isSending ? widget.sending : null,
      liveRegion: _isSending,
      onTap: canMove ? _order : null,
      child: FocusableActionDetector(
        enabled: !_stands,
        onShowFocusHighlight: (hasRing) => setState(() => _hasRing = hasRing),
        actions: {ActivateIntent: CallbackAction<ActivateIntent>(onInvoke: (_) => _order())},
        child: GestureDetector(
          // The circle stays under the finger from where it touched.
          dragStartBehavior: DragStartBehavior.down,
          onTap: canMove ? _showHow : null,
          onHorizontalDragStart: canMove ? (_) => _hintEnds?.cancel() : null,
          onHorizontalDragUpdate: canMove ? _moveBy : null,
          onHorizontalDragEnd: canMove ? (_) => _letGo() : null,
          // Something else took the finger: that is not an order.
          onHorizontalDragCancel: canMove && _hintEnds?.isActive != true ? () => _go(0) : null,
          child: FocusRing(
            isShown: _hasRing,
            corners: const BorderRadius.all(LookCorner.full),
            child: LayoutBuilder(
              builder: (context, space) {
                _way = space.maxWidth - LookSize.pull;
                return _face(context, reason);
              },
            ),
          ),
        ),
      ),
    );
  }

  Widget _face(BuildContext context, String? reason) {
    final colours = coloursOf(context);
    final colour = _stands ? colours.soft : colours.onBrand;
    return ClipRRect(
      key: const ValueKey('pull'),
      borderRadius: const BorderRadius.all(LookCorner.full),
      child: ColoredBox(
        color: _stands ? colours.bone : colours.brand,
        child: AnimatedBuilder(
          animation: _pulled,
          builder: (context, words) => Stack(
            alignment: Alignment.center,
            children: [
              if (!_stands)
                // The way that the circle has gone.
                Positioned(
                  top: 0,
                  bottom: 0,
                  right: 0,
                  width: LookSize.pull + _pulled.value,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: colours.pulled,
                      borderRadius: const BorderRadius.all(LookCorner.full),
                    ),
                  ),
                ),
              if (!_isSending)
                Positioned(
                  left: LookSpace.near,
                  child: LookIcon(LookIcons.place, colour: colour, size: LookSize.iconInTile),
                ),
              Opacity(opacity: _isSending ? 1 : (1 - _pulled.value / _wordsGone).clamp(0, 1), child: words),
              Positioned(
                right: LookSize.pullInset + _pulled.value,
                child: _isSending
                    ? const NoonInCircle(size: LookSize.pullCircle)
                    : Container(
                        width: LookSize.pullCircle,
                        height: LookSize.pullCircle,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: _stands ? colours.soft : colours.onBrand,
                        ),
                        child: LookIcon(LookIcons.forward, colour: _stands ? colours.card : colours.onDark),
                      ),
              ),
            ],
          ),
          child: Container(
            constraints: const BoxConstraints(minHeight: LookSize.pull),
            // While it sends, the circle stands at the other end.
            padding: _isSending
                ? besidePull.copyWith(left: besidePull.right, right: LookSpace.edge)
                : besidePull,
            alignment: Alignment.center,
            child: Text(
              reason ?? (_isSending ? widget.sending : widget.text),
              textAlign: TextAlign.center,
              style: LookType.strong.copyWith(color: colour),
            ),
          ),
        ),
      ),
    );
  }
}
