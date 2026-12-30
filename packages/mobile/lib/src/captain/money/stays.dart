import 'package:material_ui/material_ui.dart';
import 'package:nawaina_api_client/nawaina_api_client.dart' show BalanceStanding;

import '../../amount.dart';
import '../../generated/look.dart';
import '../../l10n/texts.dart';
import '../../theme.dart';
import 'words.dart';

/// What the captain keeps of this price, before the ride is accepted (CAP-11).
class WhatStays extends StatelessWidget {
  const WhatStays({required this.price, required this.its, required this.standing, this.colour, super.key});
  final int price;
  final Commission its;
  final BalanceStanding? standing;
  final Color? colour;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final ink = colour ?? coloursOf(context).ink;
    final (first, rest) = its.amount > 0
        ? (texts.staysYours(digits(price - its.amount)), texts.afterCommission(digits(its.amount)))
        : (
            texts.allYours,
            its.isFree
                ? standing != null && standing!.isFree
                      ? standing!.freeWords(texts)
                      : texts.freeNow
                : switch (its.limit) {
                    'day' => texts.dayIsFull,
                    'month' => texts.monthIsFull,
                    _ => '',
                  },
          );
    return Text.rich(
      TextSpan(
        style: LookType.driving.copyWith(color: ink, height: 1.35),
        children: [
          TextSpan(
            text: first,
            style: TextStyle(fontWeight: LookType.strong.fontWeight),
          ),
          TextSpan(text: ' $rest'),
        ],
      ),
    );
  }
}
