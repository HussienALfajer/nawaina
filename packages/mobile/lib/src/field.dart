import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'noon.dart';
import 'pressable.dart';
import 'theme.dart';

enum FieldKind { text, phone }

class Field extends StatefulWidget {
  const Field({
    required this.label,
    required this.controller,
    this.icon,
    this.example,
    this.error,
    this.offline,
    this.searching,
    this.kind = FieldKind.text,
    this.isName = false,
    this.isLast = true,
    super.key,
  });

  /// Always above the field, also while somebody types.
  final String label;
  final TextEditingController controller;
  final LookShape? icon;
  final String? example;

  /// What is wrong and how to repair it.
  final String? error;

  /// What still works without internet.
  final String? offline;

  /// What is searched for at the moment.
  final String? searching;
  final FieldKind kind;

  /// Of a person: as long as the server takes it, and offered by the phone if it knows it.
  final bool isName;

  /// The keyboard offers the next field after any other.
  final bool isLast;

  @override
  State<Field> createState() => _FieldState();
}

class _FieldState extends State<Field> {
  final _focus = FocusNode();

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  void _clear() {
    widget.controller.clear();
    _focus.requestFocus();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final below = widget.error ?? widget.offline ?? widget.searching;
    final isWrong = widget.error != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // The field itself says it.
        ExcludeSemantics(
          child: Text(widget.label, style: LookType.label.copyWith(color: colours.ink)),
        ),
        const SizedBox(height: LookSpace.hair),
        ListenableBuilder(
          listenable: Listenable.merge([_focus, widget.controller]),
          builder: (context, _) => Container(
            constraints: const BoxConstraints(minHeight: LookSize.field),
            padding: const EdgeInsetsDirectional.only(start: LookSpace.near, end: LookSpace.tight),
            decoration: BoxDecoration(
              color: colours.card,
              borderRadius: const BorderRadius.all(LookCorner.field),
              border: Border.all(
                color: isWrong ? colours.bad : (_focus.hasFocus ? colours.ink : colours.edge),
                width: isWrong || _focus.hasFocus ? 2.5 : 1.5,
              ),
            ),
            child: Row(
              children: [
                if (widget.icon case final icon?) ...[
                  LookIcon(icon, colour: colours.ink),
                  const SizedBox(width: LookSpace.tight),
                ],
                Expanded(child: _input(colours, below)),
                if (widget.searching != null)
                  const NoonInCircle()
                else if (widget.controller.text.isNotEmpty)
                  IconPress(
                    label: Texts.of(context).clear,
                    onPress: _clear,
                    child: LookIcon(LookIcons.close, colour: colours.ink),
                  ),
              ],
            ),
          ),
        ),
        if (below != null) ...[
          const SizedBox(height: LookSpace.tight),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (isWrong || widget.offline != null) ...[
                LookIcon(
                  isWrong ? LookIcons.warning : LookIcons.offline,
                  colour: isWrong ? colours.bad : colours.soft,
                ),
                const SizedBox(width: LookSpace.tight),
              ],
              Expanded(
                // Said when it appears.
                child: Semantics(
                  liveRegion: true,
                  child: Text(
                    below,
                    style: LookType.small.copyWith(color: isWrong ? colours.bad : colours.soft),
                  ),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _input(LookColours colours, String? below) {
    final isPhone = widget.kind == FieldKind.phone;
    return MergeSemantics(
      child: Semantics(
        label: widget.label,
        hint: below,
        child: TextField(
          controller: widget.controller,
          focusNode: _focus,
          keyboardType: isPhone
              ? TextInputType.phone
              : (widget.isName ? TextInputType.name : TextInputType.text),
          textInputAction: widget.isLast ? TextInputAction.done : TextInputAction.next,
          inputFormatters: [if (widget.isName) LengthLimitingTextInputFormatter(40)],
          // A phone number is written from the left and stands at the start of an Arabic line.
          textDirection: isPhone ? TextDirection.ltr : null,
          textAlign: isPhone ? TextAlign.right : TextAlign.start,
          style: LookType.text.copyWith(color: colours.ink),
          cursorColor: colours.ink,
          decoration: InputDecoration(
            isCollapsed: true,
            border: InputBorder.none,
            contentPadding: const EdgeInsets.symmetric(vertical: LookSpace.near),
            hintText: widget.example,
            hintStyle: LookType.text.copyWith(color: colours.soft),
            hintMaxLines: 3,
          ),
        ),
      ),
    );
  }
}

/// Several lines for what somebody has to tell. Its name stands above it, and is said by the field itself.
class LongField extends StatefulWidget {
  const LongField({
    required this.label,
    required this.controller,
    required this.example,
    this.longest = 1000,
    this.least = 5,
    this.isLocked = false,
    super.key,
  });
  final String label;
  final TextEditingController controller;
  final String example;

  /// As many letters as the server takes.
  final int longest;

  /// So many lines it is high while nothing is written.
  final int least;

  /// What is written is on its way.
  final bool isLocked;

  @override
  State<LongField> createState() => _LongFieldState();
}

class _LongFieldState extends State<LongField> {
  final _focus = FocusNode();

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return ListenableBuilder(
      listenable: _focus,
      builder: (context, _) => Container(
        padding: const EdgeInsets.symmetric(horizontal: LookSpace.near),
        decoration: BoxDecoration(
          color: colours.card,
          borderRadius: const BorderRadius.all(LookCorner.field),
          border: Border.all(
            color: _focus.hasFocus ? colours.ink : colours.edge,
            width: _focus.hasFocus ? 2.5 : 1.5,
          ),
        ),
        child: MergeSemantics(
          child: Semantics(
            label: widget.label,
            child: TextField(
              controller: widget.controller,
              focusNode: _focus,
              readOnly: widget.isLocked,
              minLines: widget.least,
              maxLines: 8,
              keyboardType: TextInputType.multiline,
              textCapitalization: TextCapitalization.sentences,
              inputFormatters: [
                // The server counts as Dart does: a small picture among the letters is more than one.
                TextInputFormatter.withFunction((old, now) => now.text.length <= widget.longest ? now : old),
              ],
              style: LookType.text.copyWith(color: colours.ink),
              cursorColor: colours.ink,
              decoration: InputDecoration(
                isCollapsed: true,
                border: InputBorder.none,
                contentPadding: const EdgeInsets.symmetric(vertical: LookSpace.near),
                hintText: widget.example,
                hintStyle: LookType.text.copyWith(color: colours.soft),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
