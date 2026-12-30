import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../arrive.dart' show LineComes;
import '../../button.dart';
import '../../customer/pieces.dart' show Say;
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../look_icon.dart';
import '../../noon.dart';
import '../../notice.dart';
import '../../press_motion.dart';
import '../../pressable.dart';
import '../../rows.dart' show Nothing;
import '../../theme.dart';
import 'paper_phone.dart';
import 'papers.dart';
import 'small_picture.dart';

/// Photographs one paper, side by side. Always dark, by day too: the paper is what shines.
class ShootPage extends StatelessWidget {
  const ShootPage({
    required this.kind,
    required this.parts,
    required this.onPicture,
    required this.onDone,
    required this.onClose,
    super.key,
  });

  /// Null for a picture that shows something, and is no paper.
  final PaperKind? kind;

  /// Which sides are still missing, from 1.
  final List<int> parts;

  /// Keeps one of them. Throws where the phone has no room.
  final Future<void> Function(int part, Uint8List picture) onPicture;
  final VoidCallback onDone;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) => Theme(
    data: themeOf(Brightness.dark),
    child: AnnotatedRegion(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: LookColours.day.onBrand,
        systemNavigationBarIconBrightness: Brightness.light,
      ),
      child: ColoredBox(
        color: LookColours.day.onBrand,
        child: _Shooting(page: this),
      ),
    ),
  );
}

enum _Camera { opens, isOpen, locked, broken }

class _Shooting extends StatefulWidget {
  const _Shooting({required this.page});
  final ShootPage page;

  @override
  State<_Shooting> createState() => _ShootingState();
}

class _ShootingState extends State<_Shooting> with WidgetsBindingObserver {
  /// Which of the missing sides.
  int _at = 0;

  _Camera _state = _Camera.opens;
  PaperCamera? _camera;

  /// Counts the openings: one that comes too late is closed again.
  int _opening = 0;

  /// The picture as it was taken, and as it will be sent.
  Uint8List? _seen;
  Uint8List? _small;

  /// A picture is being taken or chosen.
  bool _isBusy = false;

  /// Counts the pictures: what was still being made of one that was thrown away is thrown away too.
  int _picture = 0;

  /// The person said that it is clear before the small picture was ready.
  bool _isWanted = false;
  bool _isKeeping = false;
  String? _trouble;

  ShootPage get _page => widget.page;
  PaperShape get _shape => _page.kind?.shape ?? PaperShape.paper;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_open());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _shut();
    super.dispose();
  }

  /// The app was out of sight. The question about the camera only stands before it.
  bool _wasAway = false;

  /// The person went to the settings of the phone, and may have allowed the camera there.
  bool _wasInSettings = false;

  /// The camera belongs to whoever is in front. Whoever said no is not asked again by itself.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _wasAway = true;
      _shut();
      if (_state == _Camera.isOpen) setState(() => _state = _Camera.opens);
    } else if (state == AppLifecycleState.resumed && _wasAway) {
      _wasAway = false;
      if (_state == _Camera.locked && !_wasInSettings) return;
      _wasInSettings = false;
      unawaited(_open());
    }
  }

  void _openSettings() {
    _wasInSettings = true;
    unawaited(paperPhone.openSettings());
  }

  void _shut() {
    _opening += 1;
    _isOpening = false;
    final camera = _camera;
    _camera = null;
    if (camera != null) unawaited(camera.close());
  }

  bool _isOpening = false;

  Future<void> _open() async {
    final mine = _opening += 1;
    _isOpening = true;
    var state = _Camera.isOpen;
    PaperCamera? camera;
    try {
      camera = await paperPhone.open(isFront: _page.kind == PaperKind.portrait);
    } on CameraLocked {
      state = _Camera.locked;
    } on Object catch (error) {
      debugPrint('The camera did not open: ${error.runtimeType}');
      state = _Camera.broken;
    }
    if (!mounted || mine != _opening) {
      await camera?.close();
      return;
    }
    setState(() {
      _isOpening = false;
      _camera = camera;
      _state = state;
    });
  }

  Future<void> _take() async {
    final camera = _camera;
    if (camera == null || _isBusy) return;
    unawaited(HapticFeedback.lightImpact());
    await _look(camera.take);
  }

  Future<void> _choose() => _look(paperPhone.choose);

  Future<void> _look(Future<Uint8List?> Function() from) async {
    if (_isBusy) return;
    final mine = _picture += 1;
    setState(() {
      _isBusy = true;
      _trouble = null;
    });
    Uint8List? small;
    String? trouble;
    try {
      final whole = await from();
      if (!mounted) return;
      setState(() {
        _isBusy = false;
        _seen = whole;
        _small = null;
      });
      if (whole == null) return;
      small = await smallPicture(whole, isPortrait: _page.kind == PaperKind.portrait);
    } on Object catch (error) {
      debugPrint('The picture could not be used: ${error.runtimeType}');
      if (mounted) trouble = Texts.of(context).pictureUnreadable;
    }
    if (!mounted || mine != _picture) return;
    setState(() {
      _isBusy = false;
      _small = small;
      _trouble = trouble;
      if (small == null) {
        _seen = null;
        _isWanted = false;
      }
    });
    if (_isWanted) await _use();
  }

  void _again() {
    _picture += 1;
    setState(() {
      _seen = null;
      _small = null;
      _isWanted = false;
      _trouble = null;
    });
  }

  Future<void> _use() async {
    final small = _small;
    if (_isKeeping) return;
    if (small == null) return setState(() => _isWanted = true);
    setState(() {
      _isWanted = false;
      _isKeeping = true;
      _trouble = null;
    });
    try {
      await _page.onPicture(_page.parts[_at], small);
    } on Object catch (error) {
      debugPrint('The picture could not be kept: ${error.runtimeType}');
      if (!mounted) return;
      setState(() {
        _isKeeping = false;
        _trouble = Texts.of(context).pictureNotKept;
      });
      return;
    }
    if (!mounted) return;
    if (_at + 1 == _page.parts.length) {
      _page.onDone();
      return;
    }
    setState(() {
      _isKeeping = false;
      _at += 1;
      _seen = null;
      _small = null;
    });
  }

  // --- what stands there

  @override
  Widget build(BuildContext context) {
    final phone = MediaQuery.paddingOf(context);
    final isStuck = _seen == null && (_state == _Camera.locked || _state == _Camera.broken);
    return Column(
      children: [
        Padding(
          padding: EdgeInsets.fromLTRB(16, 10 + phone.top, 16, LookSpace.hair),
          child: Row(
            spacing: LookSpace.tight,
            children: [
              _Close(onPress: _page.onClose),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    _page.kind?.title(Texts.of(context)) ?? Texts.of(context).addPicture,
                    textAlign: TextAlign.center,
                    style: LookType.strong.copyWith(color: LookColours.day.onDark),
                  ),
                ),
              ),
              const SizedBox(width: LookSize.touch),
            ],
          ),
        ),
        Expanded(child: isStuck ? _stuck(context) : _shoots(context)),
      ],
    );
  }

  /// No camera. A picture that the person has is as good.
  Widget _stuck(BuildContext context) {
    final texts = Texts.of(context);
    final isLocked = _state == _Camera.locked;
    return LayoutBuilder(
      builder: (context, space) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 0, 20, 14 + MediaQuery.paddingOf(context).bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            minHeight: max(0, space.maxHeight - 14 - MediaQuery.paddingOf(context).bottom),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: LookSpace.tight,
            children: [
              Nothing(
                picture: Nothing.icon(context, LookIcons.camera),
                title: isLocked ? texts.cameraLocked : texts.cameraBroken,
                text: isLocked ? texts.cameraLockedWhat : texts.cameraBrokenWhat,
              ),
              if (_trouble case final trouble?) Notice(kind: NoticeKind.warning, text: trouble),
              Button(
                text: isLocked ? texts.openSettings : texts.retry,
                busy: _isOpening,
                onPress: () => isLocked ? _openSettings() : unawaited(_open()),
              ),
              Button(text: texts.fromMyPictures, kind: ButtonKind.quiet, onPress: () => unawaited(_choose())),
            ],
          ),
        ),
      ),
    );
  }

  Widget _shoots(BuildContext context) => Column(
    children: [
      Expanded(
        child: CustomMultiChildLayout(
          delegate: _FinderAndWords(),
          children: [
            LayoutId(id: _Part.finder, child: _finder(context)),
            LayoutId(id: _Part.words, child: _words(context)),
          ],
        ),
      ),
      Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, 14 + MediaQuery.paddingOf(context).bottom),
        child: _seen == null ? _press(context) : _judge(context),
      ),
    ],
  );

  Widget _finder(BuildContext context) {
    final seen = _seen;
    final camera = _camera;
    final colours = LookColours.day;
    final isStill = MediaQuery.disableAnimationsOf(context);
    return ClipRect(
      child: ColoredBox(
        color: Color.alphaBlend(colours.onDark.withValues(alpha: .09), colours.onBrand),
        child: ExcludeSemantics(
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (camera != null && seen == null)
                FittedBox(
                  fit: BoxFit.cover,
                  clipBehavior: Clip.hardEdge,
                  child: SizedBox(width: 100 * camera.shape, height: 100, child: camera.view()),
                ),
              if (seen == null)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 30, vertical: LookSpace.edge),
                  child: CustomPaint(painter: _Marks(_shape, colours.onDark)),
                )
              else
                // The whole picture, also what lay outside the frame. It lands like a sheet of paper.
                Padding(
                  padding: const EdgeInsets.all(LookSpace.close),
                  child: TweenAnimationBuilder(
                    key: ValueKey(_at),
                    tween: Tween(begin: 1.0, end: 0.0),
                    duration: isStill ? Duration.zero : LookMotion.lineComes,
                    curve: spring,
                    builder: (context, left, picture) => Transform.rotate(
                      angle: -.05 * left,
                      child: Transform.scale(scale: 1 + .08 * left, child: picture),
                    ),
                    // Two fingers bring the small print closer: the question is whether it can be read.
                    child: InteractiveViewer(
                      maxScale: 5,
                      child: Image.memory(
                        seen,
                        fit: BoxFit.contain,
                        gaplessPlayback: true,
                        // Large enough for every phone, and no more than a cheap one can hold.
                        cacheWidth: 1080,
                        errorBuilder: (_, _, _) => const SizedBox(),
                      ),
                    ),
                  ),
                ),
              if (camera == null && seen == null || _isBusy)
                const Center(child: NoonInCircle(size: LookSize.noonWaiting)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _words(BuildContext context) {
    final texts = Texts.of(context);
    final parts = _page.kind?.parts(texts) ?? [texts.whatShowsIt];
    final part = _page.parts[_at];
    final isPaper = _page.kind != null && (_shape == PaperShape.paper || _shape == PaperShape.card);
    final (title, text) = _seen != null
        ? (
            isPaper ? texts.isTextClear : texts.isPictureClear,
            _page.kind == null ? texts.tipProof : texts.unclearAsksAgain,
          )
        : (
            parts[part - 1],
            switch (_shape) {
              _ when _page.kind == null => texts.tipProof,
              PaperShape.car => texts.tipDaylight,
              PaperShape.face => texts.tipFace,
              _ => texts.tipPaper,
            },
          );
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, LookSpace.near, 20, LookSpace.close),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: LookSpace.tight,
        children: [
          Semantics(
            liveRegion: true,
            child: Text(
              title,
              textAlign: TextAlign.center,
              style: LookType.cardTitle.copyWith(color: LookColours.day.onDark),
            ),
          ),
          Say(text, isCentred: true),
          if (_trouble case final trouble?) Notice(kind: NoticeKind.warning, text: trouble),
          if (parts.length > 1)
            Semantics(
              label: texts.pictureOf(part, parts.length),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                spacing: 6,
                children: [
                  for (var one = 1; one <= parts.length; one += 1)
                    AnimatedContainer(
                      duration: MediaQuery.disableAnimationsOf(context)
                          ? Duration.zero
                          : LookMotion.lineComes,
                      width: 26,
                      height: 6,
                      decoration: BoxDecoration(
                        color: one <= part
                            ? LookColours.day.onDark
                            : LookColours.day.onDark.withValues(alpha: .28),
                        borderRadius: const BorderRadius.all(LookCorner.full),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _press(BuildContext context) {
    final texts = Texts.of(context);
    final words = LookColours.day.onDark;
    return Row(
      children: [
        Expanded(
          child: Center(
            child: Pressable(
              label: texts.fromMyPictures,
              corners: const BorderRadius.all(LookCorner.tile),
              onPress: () => unawaited(_choose()),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minWidth: LookSize.touch, minHeight: LookSize.touch),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  spacing: LookSpace.hair,
                  children: [
                    LookIcon(LookIcons.gallery, colour: words, size: 28),
                    Text(
                      texts.fromMyPictures,
                      textAlign: TextAlign.center,
                      style: LookType.label.copyWith(color: words),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        Pressable(
          label: texts.takePicture,
          corners: const BorderRadius.all(LookCorner.card),
          onPress: () => unawaited(_take()),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            spacing: LookSpace.hair,
            children: [
              Container(
                width: LookSize.shutter,
                height: LookSize.shutter,
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: words, width: 4),
                ),
                child: DecoratedBox(
                  decoration: BoxDecoration(shape: BoxShape.circle, color: LookColours.day.brand),
                ),
              ),
              Text(texts.takePicture, style: LookType.strong.copyWith(color: words)),
            ],
          ),
        ),
        const Expanded(child: SizedBox()),
      ],
    );
  }

  Widget _judge(BuildContext context) {
    final texts = Texts.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: LookSpace.hair,
      children: [
        LineComes(
          child: Button(
            text: _page.kind == null
                ? texts.clearAdd
                : _at + 1 < _page.parts.length
                ? texts.clearNext
                : texts.clearSend,
            busy: _isKeeping || _isWanted,
            onPress: () => unawaited(_use()),
          ),
        ),
        Button(text: texts.takeAgain, kind: ButtonKind.quiet, onPress: _isKeeping ? () {} : _again),
      ],
    );
  }
}

class _Close extends StatelessWidget {
  const _Close({required this.onPress});
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    const corners = BorderRadius.all(LookCorner.full);
    return Pressable(
      label: Texts.of(context).close,
      onPress: onPress,
      corners: corners,
      child: Container(
        width: LookSize.touch,
        height: LookSize.touch,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: LookColours.day.onDark.withValues(alpha: .14),
          borderRadius: corners,
        ),
        child: LookIcon(LookIcons.close, colour: LookColours.day.onDark),
      ),
    );
  }
}

/// Where the paper belongs: four corners, or a circle for a face.
class _Marks extends CustomPainter {
  _Marks(this.shape, this.colour);
  final PaperShape shape;
  final Color colour;

  static const _long = 34.0;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = colour
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4;
    final middle = size.center(Offset.zero);
    if (shape == PaperShape.face) {
      canvas.drawCircle(middle, min(size.shortestSide, 240) / 2, paint);
      return;
    }
    final by = shape == PaperShape.paper ? .76 : 1.5;
    final width = min(min(size.width, size.height * by), 420).toDouble();
    final frame = Rect.fromCenter(center: middle, width: width, height: width / by);
    final long = min(_long, frame.shortestSide / 3);
    for (final (corner, x, y) in [
      (frame.topLeft, 1, 1),
      (frame.topRight, -1, 1),
      (frame.bottomLeft, 1, -1),
      (frame.bottomRight, -1, -1),
    ]) {
      canvas.drawPath(
        Path()
          ..moveTo(corner.dx + long * x, corner.dy)
          ..lineTo(corner.dx, corner.dy)
          ..lineTo(corner.dx, corner.dy + long * y),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(_Marks old) => old.shape != shape || old.colour != colour;
}

enum _Part { finder, words }

/// The words take what they need and the camera the rest. With large text the words scroll before the picture gets
/// less than half of the room: nobody could aim with it, or say whether it is clear.
class _FinderAndWords extends MultiChildLayoutDelegate {
  @override
  void performLayout(Size size) {
    final words = layoutChild(
      _Part.words,
      BoxConstraints(minWidth: size.width, maxWidth: size.width, maxHeight: size.height / 2),
    );
    final high = size.height - words.height;
    layoutChild(_Part.finder, BoxConstraints.tight(Size(size.width, high)));
    positionChild(_Part.finder, Offset.zero);
    positionChild(_Part.words, Offset(0, high));
  }

  @override
  bool shouldRelayout(_FinderAndWords old) => false;
}
