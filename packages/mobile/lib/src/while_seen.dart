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
  bool _isSeen = true;

  @override
  void initState() {
    super.initState();
    _lookAfterEachFrame();
  }

  /// Not only when somebody scrolls: what stands above can become shorter as well. It asks for no
  /// frame of its own, so a still screen stays still.
  void _lookAfterEachFrame() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!mounted) return;
    _look();
    _lookAfterEachFrame();
  });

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
