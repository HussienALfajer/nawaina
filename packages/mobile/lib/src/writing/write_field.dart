import 'package:material_ui/material_ui.dart';

import '../arrive.dart';
import '../customer/pieces.dart' show Pill;
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../look_icon.dart';
import '../press_motion.dart';
import '../pressable.dart';
import '../theme.dart';
import 'talk.dart';

/// Where somebody writes: words that are often needed, sent with one press, and a field for all others.
class WriteField extends StatefulWidget {
  const WriteField(this.talk, {required this.quick, required this.onSent, super.key});
  final Talk talk;

  /// Empty where the room is needed for something else.
  final List<String> quick;
  final VoidCallback onSent;

  @override
  State<WriteField> createState() => _WriteFieldState();
}

class _WriteFieldState extends State<WriteField> {
  late final _words = TextEditingController(text: widget.talk.draft)..addListener(_note);
  final _focus = FocusNode();

  void _note() => widget.talk.draft = _words.text;

  @override
  void dispose() {
    _words.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _send(String text) {
    widget.talk.send(text);
    widget.onSent();
  }

  void _sendWritten() {
    final text = _words.text;
    if (Talk.clean(text).isEmpty || Talk.clean(text).length > Talk.longest) return;
    _words.clear();
    _send(text);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    return ListenableBuilder(
      listenable: Listenable.merge([_words, _focus]),
      builder: (context, _) {
        final length = Talk.clean(_words.text).length;
        final isTooLong = length > Talk.longest;
        final isReady = length > 0 && !isTooLong;
        final style = Driving.style(context, LookType.text);
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: LookSpace.close,
          children: [
            if (widget.quick.isNotEmpty)
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                clipBehavior: Clip.none,
                child: Row(
                  spacing: LookSpace.tight,
                  children: [
                    for (final words in widget.quick) Pill(text: words, onPress: () => _send(words)),
                  ],
                ),
              ),
            if (isTooLong)
              LineComes(
                child: Semantics(
                  liveRegion: true,
                  child: Text(
                    texts.messageTooLong,
                    style: Driving.style(context, LookType.small).copyWith(color: colours.bad),
                  ),
                ),
              ),
            Container(
              constraints: const BoxConstraints(minHeight: LookSize.field),
              padding: const EdgeInsetsDirectional.only(start: LookSpace.near, end: 5),
              decoration: BoxDecoration(
                color: colours.card,
                borderRadius: const BorderRadius.all(LookCorner.field),
                border: Border.all(
                  color: isTooLong
                      ? colours.bad
                      : _focus.hasFocus
                      ? colours.ink
                      : colours.edge,
                  width: _focus.hasFocus || isTooLong ? 2.5 : 1.5,
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: MergeSemantics(
                      child: Semantics(
                        label: texts.writeMessage,
                        child: TextField(
                          controller: _words,
                          focusNode: _focus,
                          minLines: 1,
                          maxLines: 4,
                          keyboardType: TextInputType.multiline,
                          textCapitalization: TextCapitalization.sentences,
                          style: style.copyWith(color: colours.ink),
                          cursorColor: colours.ink,
                          decoration: InputDecoration(
                            isCollapsed: true,
                            border: InputBorder.none,
                            contentPadding: const EdgeInsets.symmetric(vertical: LookSpace.near),
                            hintText: texts.writeMessage,
                            hintStyle: style.copyWith(color: colours.soft),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 3),
                    child: _Send(isReady: isReady, onPress: _sendWritten),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _Send extends StatelessWidget {
  const _Send({required this.isReady, required this.onPress});
  final bool isReady;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final duration = MediaQuery.disableAnimationsOf(context) ? Duration.zero : LookMotion.pressEnds;
    return Pressable(
      label: Texts.of(context).sendMessage,
      onPress: isReady ? onPress : null,
      corners: const BorderRadius.all(LookCorner.full),
      child: SizedBox.square(
        dimension: LookSize.touch,
        child: AnimatedScale(
          duration: duration,
          curve: spring,
          scale: isReady ? 1 : .86,
          child: AnimatedContainer(
            duration: duration,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: isReady ? colours.brand : colours.ground,
            ),
            child: LookIcon(LookIcons.forward, colour: isReady ? colours.onBrand : colours.soft, line: 2),
          ),
        ),
      ),
    );
  }
}
