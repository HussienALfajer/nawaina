import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../arrive.dart';
import '../button.dart';
import '../code_boxes.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../notice.dart';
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
            CodeBoxes(
              length: codeLength,
              label: texts.codeDigits(code.length),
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
            NumberKeys(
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
