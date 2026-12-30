import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../code_boxes.dart';
import '../customer/pieces.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../theme.dart';

/// An amount in whole pounds, typed on large keys. What stands around it follows what is typed: null is nothing yet,
/// and zero is an amount too, because a customer may not pay.
class WrittenAmount extends StatefulWidget {
  const WrittenAmount({required this.about, required this.button, this.foot, super.key});
  final Widget Function(int? minor) about;
  final Widget Function(int? minor) button;
  final Widget? foot;

  @override
  State<WrittenAmount> createState() => _WrittenAmountState();
}

class _WrittenAmountState extends State<WrittenAmount> {
  static const _most = 5;
  String _typed = '';

  void _type(String digit) {
    if (_typed.length == _most) return;
    setState(() => _typed = _typed == '0' ? digit : _typed + digit);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final colours = coloursOf(context);
    final isLow = isLowScreen(context);
    final isLarge = hasLargeText(context);
    final minor = _typed.isEmpty ? null : int.parse(_typed) * 100;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: isLow ? LookSpace.tight : LookSpace.close,
      children: [
        Semantics(
          label: minor == null ? texts.amountFirst : texts.amountTyped(amount(minor)),
          liveRegion: true,
          excludeSemantics: true,
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text.rich(
              TextSpan(
                text: digits(minor ?? 0),
                children: [TextSpan(text: '\u00a0$currency', style: LookType.strong)],
              ),
              style: (isLow ? LookType.orderPriceLow : LookType.price).copyWith(
                color: minor == null ? colours.soft : colours.ink,
              ),
            ),
          ),
        ),
        widget.about(minor),
        NumberKeys(
          height: isLow ? LookSize.touch : 62,
          gap: isLow ? 7 : 9,
          onDigit: _type,
          onErase: minor == null
              ? null
              : () => setState(() => _typed = _typed.substring(0, _typed.length - 1)),
        ),
        if (!isLarge) ?widget.foot,
        widget.button(minor),
        if (isLarge) ?widget.foot,
      ],
    );
  }
}
