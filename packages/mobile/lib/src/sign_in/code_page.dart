import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../notice.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../theme.dart';
import 'number_page.dart' show PageHead;

const codeLength = 6;

/// The code in what was copied, whichever digits it is written in.
String? copiedCode(String copied) {
  final digits = String.fromCharCodes([
    for (final rune in copied.runes)
      if (rune >= 0x660 && rune <= 0x669) rune - 0x660 + 0x30 else rune,
  ]);
  // Six digits that are not a part of a longer number, such as the phone number in the same message.
  return RegExp('(?<![0-9])[0-9]{$codeLength}(?![0-9])').stringMatch(digits);
}

/// Asks for the code of the message, on keys of its own, so that nothing covers the page.
class CodePage extends StatelessWidget {
  const CodePage({
    required this.shown,
    required this.code,
    required this.isChecking,
    required this.isRight,
    required this.isDead,
    required this.wrongTimes,
    required this.failure,
    required this.secondsLeft,
    required this.isSending,
    required this.canPaste,
    required this.nothingPasted,
    required this.isLow,
    required this.onDigit,
    required this.onErase,
    required this.onPaste,
    required this.onNewCode,
    required this.onRetry,
    super.key,
  });

  /// The number, as people read it.
  final String shown;
  final String code;
  final bool isChecking;

  /// The server said so.
  final bool isRight;

  /// It does not work any more, whatever is typed.
  final bool isDead;

  /// Every time more, the boxes shake once.
  final int wrongTimes;
  final Failed<Object?>? failure;

  /// Until another message can be asked for.
  final int secondsLeft;
  final bool isSending;
  final bool canPaste;
  final bool nothingPasted;

  /// On a short phone everything stands closer together, so that it still fits.
  final bool isLow;
  final ValueChanged<String> onDigit;
  final VoidCallback onErase;
  final VoidCallback onPaste;
  final VoidCallback onNewCode;

  /// Sends the same code again, after nobody answered.
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final gap = SizedBox(height: isLow ? LookSpace.tight : LookSpace.near);
    final isShut = isChecking || isRight || isDead || isSending;
    return Arriving(
      after: const Duration(milliseconds: 110),
      builder: (context, one) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          one(PageHead(title: texts.writeCode, text: texts.codeSentTo(ltr(shown)))),
          gap,
          one(
            _Boxes(
              code: code,
              isRight: isRight,
              isWrong: failure is Refused && code.isEmpty,
              wrongTimes: wrongTimes,
              height: isLow ? 54 : 62,
            ),
          ),
          gap,
          one(
            ConstrainedBox(
              constraints: BoxConstraints(minHeight: isLow ? LookSize.touch : 56),
              child: _under(context, texts),
            ),
          ),
          gap,
          const Spacer(),
          one(
            _Keys(
              height: isLow ? 50 : 62,
              gap: isLow ? 7 : 9,
              onDigit: isShut ? null : onDigit,
              onErase: isShut || code.isEmpty ? null : onErase,
            ),
          ),
        ],
      ),
    );
  }

  Widget _under(BuildContext context, Texts texts) {
    final colours = coloursOf(context);
    final failed = failure;
    final canAsk = isDead || secondsLeft == 0;
    final isUnanswered = failed != null && code.length == codeLength;
    Widget line(String text) => ConstrainedBox(
      constraints: const BoxConstraints(minHeight: LookSize.touch),
      child: Center(
        child: Text(
          text,
          textAlign: TextAlign.center,
          style: LookType.text.copyWith(color: colours.soft),
        ),
      ),
    );
    if (isChecking) {
      return Semantics(liveRegion: true, child: line(texts.checkingCode));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (failed != null)
          LineComes(
            key: ValueKey(wrongTimes),
            child: Notice(
              kind: NoticeKind.error,
              text: _said(texts, failed),
              action: isUnanswered ? (text: texts.retry, onPress: onRetry) : null,
            ),
          )
        else if (nothingPasted)
          LineComes(
            key: const ValueKey('nothing pasted'),
            child: Notice(kind: NoticeKind.information, text: texts.nothingToPaste),
          ),
        if (canPaste && !isDead && !isSending && !isRight && failed == null && !nothingPasted)
          Center(
            child: UnderlinedAction(texts.pasteCode, colour: colours.link, onPress: onPaste),
          ),
        if (canAsk && !isRight && !isUnanswered)
          Button(text: texts.sendNewCode, kind: ButtonKind.quiet, busy: isSending, onPress: onNewCode)
        else if (failed == null && !isRight)
          line(texts.newCodeAfter(secondsLeft)),
      ],
    );
  }

  static String _said(Texts texts, Failed<Object?> failed) => switch (failed) {
    Refused(:final problem) => switch (problem.code) {
      'code_wrong' => texts.wrongCode(problem.triesLeft ?? 0),
      'too_many_tries' => texts.deadCode('5'),
      'code_expired' => texts.oldCode,
      'too_many_messages' => problem.reason == 'number' ? texts.tooManyMessages : texts.noMessagesNow,
      _ => failureText(texts, failed),
    },
    NotReachable() => failureText(texts, failed),
  };
}

/// One box for each digit. All of them turn red and shake for a wrong code, and green one by one for a
/// right one, never before the answer is known.
class _Boxes extends StatefulWidget {
  const _Boxes({
    required this.code,
    required this.isRight,
    required this.isWrong,
    required this.wrongTimes,
    required this.height,
  });

  final String code;
  final bool isRight;
  final bool isWrong;
  final int wrongTimes;
  final double height;

  @override
  State<_Boxes> createState() => _BoxesState();
}

class _BoxesState extends State<_Boxes> with SingleTickerProviderStateMixin {
  late final _shake = AnimationController(vsync: this, duration: LookMotion.wrong);
  static final _places = TweenSequence([
    for (final (from, to) in [(0.0, -9.0), (-9.0, 8.0), (8.0, -6.0), (-6.0, 4.0), (4.0, 0.0)])
      TweenSequenceItem(
        tween: Tween(begin: from, end: to),
        weight: 1,
      ),
  ]).chain(CurveTween(curve: Curves.easeOut));

  @override
  void didUpdateWidget(_Boxes old) {
    super.didUpdateWidget(old);
    if (widget.wrongTimes != old.wrongTimes && widget.isWrong && !MediaQuery.disableAnimationsOf(context)) {
      _shake.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _shake.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: Texts.of(context).codeDigits(widget.code.length),
    liveRegion: true,
    excludeSemantics: true,
    child: AnimatedBuilder(
      animation: _shake,
      builder: (context, child) => Transform.translate(
        offset: Offset(_shake.isAnimating ? _places.evaluate(_shake) : 0, 0),
        child: child,
      ),
      child: Row(
        key: const ValueKey('code-boxes'),
        // A code is written from the left in every language.
        textDirection: TextDirection.ltr,
        spacing: 9,
        children: [for (var i = 0; i < codeLength; i++) Expanded(child: _box(context, i))],
      ),
    ),
  );

  Widget _box(BuildContext context, int index) {
    final colours = coloursOf(context);
    final isStill = MediaQuery.disableAnimationsOf(context);
    final _Boxes(:code, :isRight, :isWrong) = widget;
    Widget box(Color frame, double width) => MediaQuery.withNoTextScaling(
      child: Container(
        height: widget.height,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: colours.card,
          borderRadius: const BorderRadius.all(LookCorner.digit),
          border: Border.all(color: frame, width: width),
        ),
        child: index >= code.length
            ? null
            : TweenAnimationBuilder(
                key: ValueKey((index, code[index])),
                tween: Tween(begin: 0.0, end: 1.0),
                duration: isStill ? Duration.zero : LookMotion.digitComes,
                curve: spring,
                builder: (context, passed, digit) => Opacity(
                  opacity: passed.clamp(0, 1),
                  child: Transform.scale(scale: .4 + .6 * passed, child: digit),
                ),
                child: Text(
                  code[index],
                  style: LookType.cardTitle.copyWith(color: isRight ? colours.good : colours.ink),
                ),
              ),
      ),
    );
    if (isRight) {
      final waits = LookMotion.rightApart * index;
      final whole = waits + LookMotion.rightFill;
      return TweenAnimationBuilder(
        tween: Tween(begin: 0.0, end: 1.0),
        duration: isStill ? Duration.zero : whole,
        curve: Interval(waits.inMicroseconds / whole.inMicroseconds, 1),
        builder: (context, passed, _) => box(Color.lerp(colours.edge, colours.good, passed)!, 1.5 + passed),
      );
    }
    if (isWrong) return box(colours.bad, 2.5);
    return index == code.length ? box(colours.ink, 3) : box(colours.edge, 1.5);
  }
}

class _Keys extends StatelessWidget {
  const _Keys({required this.height, required this.gap, required this.onDigit, required this.onErase});

  final double height;
  final double gap;
  final ValueChanged<String>? onDigit;
  final VoidCallback? onErase;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    Widget key(String name, {required String label, required VoidCallback? onPress, required Widget child}) =>
        Expanded(
          child: Pressable(
            key: ValueKey('key-$name'),
            label: label,
            onPress: onPress,
            corners: const BorderRadius.all(LookCorner.field),
            child: Container(
              constraints: BoxConstraints(minHeight: height),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: colours.card,
                borderRadius: const BorderRadius.all(LookCorner.field),
              ),
              child: child,
            ),
          ),
        );
    Widget digit(String digit) => key(
      digit,
      label: digit,
      onPress: onDigit == null ? null : () => onDigit!(digit),
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.3,
        child: Text(digit, style: LookType.cardTitle.copyWith(color: colours.ink)),
      ),
    );
    return Column(
      spacing: gap,
      children: [
        for (final row in ['123', '456', '789'])
          Row(
            textDirection: TextDirection.ltr,
            spacing: gap,
            children: [for (final one in row.split('')) digit(one)],
          ),
        Row(
          textDirection: TextDirection.ltr,
          spacing: gap,
          children: [
            const Expanded(child: SizedBox()),
            digit('0'),
            key(
              'erase',
              label: Texts.of(context).eraseDigit,
              onPress: onErase,
              child: LookIcon(LookIcons.erase, colour: colours.ink, line: 2),
            ),
          ],
        ),
      ],
    );
  }
}
