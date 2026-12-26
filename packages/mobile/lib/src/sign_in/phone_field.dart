import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart' show ltr;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../number.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../theme.dart';

/// Where a phone number is written: its country on the left, each digit falls into its place, and the
/// missing ones wait as dots.
class PhoneField extends StatefulWidget {
  const PhoneField({
    required this.controller,
    required this.focus,
    required this.country,
    required this.read,
    required this.isWrong,
    required this.onCountry,
    required this.room,
    super.key,
  });

  final TextEditingController controller;
  final FocusNode focus;
  final Country country;
  final ReadNumber read;
  final bool isWrong;
  final VoidCallback onCountry;

  /// How wide the field is.
  final double room;

  @override
  State<PhoneField> createState() => _PhoneFieldState();
}

class _PhoneFieldState extends State<PhoneField> with SingleTickerProviderStateMixin {
  /// Passes through the digits when the number is complete.
  late final _wave = AnimationController(
    vsync: this,
    duration: LookMotion.digitWave + LookMotion.digitWaveApart * 22,
  );
  String _before = '';

  /// Only what was added falls. What a page finds when it comes is there.
  int _fallsFrom = 0;

  @override
  void initState() {
    super.initState();
    _before = widget.controller.text;
    _fallsFrom = _before.length;
  }

  @override
  void didUpdateWidget(PhoneField old) {
    super.didUpdateWidget(old);
    final now = widget.controller.text;
    if (now != _before) {
      _fallsFrom = now.startsWith(_before) ? _before.length : 0;
      _before = now;
    }
    final isGood = widget.read.state == NumberState.good;
    if (isGood && old.read.state != NumberState.good && !MediaQuery.disableAnimationsOf(context)) {
      _wave.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _wave.dispose();
    super.dispose();
  }

  /// What a number can be written with. A copied message brings words and pictures along.
  static final _written = FilteringTextInputFormatter.allow(
    RegExp(r'[0-9\u0660-\u0669\u06f0-\u06f9+\uff0b() ./-]'),
  );

  static const _digits = [FontFeature.tabularFigures(), FontFeature.disable('kern')];

  @override
  Widget build(BuildContext context) => MediaQuery.withClampedTextScaling(
    // The whole number has to be seen at once. It is repeated below in the size that the person chose.
    maxScaleFactor: 1.3,
    child: Builder(builder: _field),
  );

  Widget _field(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final PhoneField(:controller, :focus, :country, :read, :isWrong) = widget;
    final code = '+${country.code}';
    final text = controller.text;
    final scaler = MediaQuery.textScalerOf(context);

    TextPainter painted(String text, TextStyle style) => TextPainter(
      text: TextSpan(text: text, style: style),
      textDirection: TextDirection.ltr,
      textScaler: scaler,
    )..layout();
    const plain = LookType.strong;
    final codeRoom = painted(code, plain).width + 2 * LookSpace.close + 20;
    // The frame, the place for the cross, and what stands between them.
    final room = widget.room - codeRoom - LookSize.touch - 24;
    var style = plain.copyWith(fontFeatures: _digits);
    final wide = painted(text, style).width;
    if (wide > room) style = style.copyWith(fontSize: style.fontSize! * room / wide);
    final line = painted(text, style);
    double placeOf(int index) => line.getOffsetForCaret(TextPosition(offset: index), Rect.zero).dx;
    final high = scaler.scale(plain.fontSize! * plain.height!).ceilToDouble() + 2 * LookSpace.near;

    return ListenableBuilder(
      listenable: focus,
      builder: (context, _) => Container(
        constraints: const BoxConstraints(minHeight: LookSize.field),
        padding: const EdgeInsets.symmetric(horizontal: 5),
        decoration: BoxDecoration(
          color: colours.card,
          borderRadius: const BorderRadius.all(LookCorner.field),
          border: Border.all(
            color: isWrong ? colours.bad : (focus.hasFocus ? colours.ink : colours.edge),
            width: isWrong || focus.hasFocus ? 2.5 : 1.5,
          ),
        ),
        // A phone number is written from the left in every language.
        child: Row(
          textDirection: TextDirection.ltr,
          children: [
            Pressable(
              label: texts.changeCountry(country.name, ltr(code)),
              onPress: widget.onCountry,
              corners: const BorderRadius.all(LookCorner.tile),
              child: Container(
                width: codeRoom,
                constraints: const BoxConstraints(minHeight: LookSize.touch),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: colours.ground,
                  borderRadius: const BorderRadius.all(LookCorner.tile),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  textDirection: TextDirection.ltr,
                  children: [
                    Text(
                      code,
                      textDirection: TextDirection.ltr,
                      style: plain.copyWith(color: colours.ink),
                    ),
                    const SizedBox(width: LookSpace.hair),
                    RotatedBox(
                      quarterTurns: 3,
                      child: LookIcon(LookIcons.onward, colour: colours.ink, size: 16, line: 2.5),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: LookSpace.tight),
            Expanded(
              child: SizedBox(
                height: high,
                child: ClipRect(
                  child: Stack(
                    alignment: Alignment.centerLeft,
                    children: [
                      Semantics(
                        label: texts.phoneNumber,
                        child: TextField(
                          controller: controller,
                          focusNode: focus,
                          keyboardType: TextInputType.phone,
                          textDirection: TextDirection.ltr,
                          textAlign: TextAlign.left,
                          autofillHints: const [AutofillHints.telephoneNumber],
                          inputFormatters: [_written, LengthLimitingTextInputFormatter(22)],
                          // The digits that people see are drawn over it, one by one.
                          style: style.copyWith(color: Colors.transparent),
                          cursorColor: colours.ink,
                          decoration: const InputDecoration.collapsed(hintText: ''),
                        ),
                      ),
                      Positioned.fill(
                        child: IgnorePointer(
                          child: ExcludeSemantics(
                            child: Stack(
                              children: [
                                for (var i = 0; i < text.length; i++)
                                  if (text[i].trim().isNotEmpty)
                                    Positioned(
                                      key: ValueKey((i, text[i])),
                                      left: placeOf(i),
                                      top: 0,
                                      bottom: 0,
                                      child: Center(
                                        child: _Falling(
                                          after: i >= _fallsFrom
                                              ? const Duration(milliseconds: 26) * (i - _fallsFrom)
                                              : null,
                                          child: _Waving(
                                            wave: _wave,
                                            index: i,
                                            child: Text(
                                              text[i],
                                              softWrap: false,
                                              textDirection: TextDirection.ltr,
                                              style: style.copyWith(color: colours.ink),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                for (var i = 0; i < read.missing.clamp(0, 12); i++)
                                  Positioned(
                                    left: line.width + 4 + i * 14,
                                    top: LookSpace.tight,
                                    bottom: 0,
                                    child: Center(
                                      child: Container(
                                        width: 7,
                                        height: 7,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: colours.edge.withValues(alpha: .55),
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            if (text.isNotEmpty)
              IconPress(
                label: texts.clear,
                onPress: () {
                  controller.clear();
                  focus.requestFocus();
                },
                child: LookIcon(LookIcons.close, colour: colours.ink),
              ),
          ],
        ),
      ),
    );
  }
}

/// A digit lands in its place, a little turned at first.
class _Falling extends StatefulWidget {
  const _Falling({required this.after, required this.child});

  /// Null for one that was there before.
  final Duration? after;
  final Widget child;

  @override
  State<_Falling> createState() => _FallingState();
}

class _FallingState extends State<_Falling> with SingleTickerProviderStateMixin {
  late final Duration _waits = widget.after ?? Duration.zero;
  late final _time = AnimationController(vsync: this, duration: _waits + LookMotion.digitFalls);
  bool _began = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_began) return;
    _began = true;
    if (widget.after == null || MediaQuery.disableAnimationsOf(context)) {
      _time.value = 1;
    } else {
      _time.forward();
    }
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
      final all = _time.duration!.inMicroseconds;
      final from = _waits.inMicroseconds / all;
      final passed = Interval(from, 1).transform(_time.value);
      final place = spring.transform(passed);
      return Opacity(
        opacity: (passed * 2).clamp(0, 1),
        child: Transform.translate(
          offset: Offset(0, -30 * (1 - place)),
          child: Transform.rotate(angle: -.24 * (1 - place), child: child),
        ),
      );
    },
    child: widget.child,
  );
}

class _Waving extends StatelessWidget {
  const _Waving({required this.wave, required this.index, required this.child});

  final AnimationController wave;
  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: wave,
    builder: (context, child) {
      final now = wave.duration! * wave.value - LookMotion.digitWaveApart * index;
      final part = (now.inMicroseconds / LookMotion.digitWave.inMicroseconds).clamp(0.0, 1.0);
      // Up until two fifths of the time, then down.
      final height = part < .4 ? part / .4 : (1 - part) / .6;
      return Transform.translate(offset: Offset(0, -9 * Curves.easeInOut.transform(height)), child: child);
    },
    child: child,
  );
}
