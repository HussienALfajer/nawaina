import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// For cheap phones: what moves by itself stands still while it is scrolled off the screen.
class WhileSeen extends StatefulWidget {
  const WhileSeen({required this.child, super.key});

  final Widget child;

  @override
  State<WhileSeen> createState() => _WhileSeenState();
}

class _WhileSeenState extends State<WhileSeen> {
  ScrollPosition? _scrolled;
  bool _isSeen = true;
  bool _willLook = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _scrolled?.removeListener(_lookSoon);
    _scrolled = Scrollable.maybeOf(context)?.position?..addListener(_lookSoon);
    _lookSoon();
  }

  @override
  void didUpdateWidget(WhileSeen old) {
    super.didUpdateWidget(old);
    _lookSoon();
  }

  @override
  void dispose() {
    _scrolled?.removeListener(_lookSoon);
    super.dispose();
  }

  /// After the frame, when everything has its place.
  void _lookSoon() {
    if (_scrolled == null || _willLook) return;
    _willLook = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _willLook = false;
      if (mounted) _look();
    });
  }

  void _look() {
    final box = context.findRenderObject();
    final viewport = RenderAbstractViewport.maybeOf(box);
    if (box is! RenderBox || !box.hasSize || viewport == null) return;
    final place = MatrixUtils.transformRect(box.getTransformTo(viewport), Offset.zero & box.size);
    final isSeen = place.overlaps(viewport.paintBounds);
    if (isSeen != _isSeen) setState(() => _isSeen = isSeen);
  }

  @override
  Widget build(BuildContext context) => TickerMode(enabled: _isSeen, child: widget.child);
}
