import 'package:material_ui/material_ui.dart';

import '../button.dart';
import '../generated/look.dart';
import '../l10n/texts.dart';
import '../sheet.dart';
import '../theme.dart';

/// Day, month and year, with the names of the months that people use in Syria.
String birthDateText(Texts texts, DateTime date) =>
    '${date.day} ${texts.month('m${date.month}')} ${date.year}';

/// Null when it was closed. Its date is null when the person took it away again.
Future<({DateTime? date})?> showBirthDate(BuildContext context, DateTime? chosen) => showSheet(
  context,
  title: Texts.of(context).yourBirthDate,
  children: (context) => [_BirthDate(chosen ?? DateTime(1995, 3, 15), canClear: chosen != null)],
);

class _BirthDate extends StatefulWidget {
  const _BirthDate(this.start, {required this.canClear});
  final DateTime start;
  final bool canClear;

  @override
  State<_BirthDate> createState() => _BirthDateState();
}

class _BirthDateState extends State<_BirthDate> {
  static const _firstYear = 1920;

  /// 2011 in the approved drawing of 2026. No rule says how old somebody must be.
  final _lastYear = DateTime.now().year - 15;
  late int _day = widget.start.day;
  late int _month = widget.start.month;
  late int _year = widget.start.year;

  /// The last day of a short month instead of one that it does not have.
  DateTime get _date {
    final last = DateTime(_year, _month + 1, 0).day;
    return DateTime(_year, _month, _day > last ? last : _day);
  }

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.4);
    final row = 46 * scale;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      spacing: LookSpace.edge,
      children: [
        MediaQuery.withClampedTextScaling(
          maxScaleFactor: 1.4,
          child: SizedBox(
            height: 5 * row,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Container(
                  height: row,
                  decoration: BoxDecoration(
                    color: coloursOf(context).chosenRow,
                    borderRadius: const BorderRadius.all(LookCorner.digit),
                  ),
                ),
                Row(
                  spacing: LookSpace.tight,
                  children: [
                    Expanded(
                      flex: 7,
                      child: _Wheel(
                        label: texts.day,
                        height: row,
                        items: [for (var day = 1; day <= 31; day++) '$day'],
                        start: _day - 1,
                        onChange: (at) => setState(() => _day = at + 1),
                      ),
                    ),
                    Expanded(
                      flex: 15,
                      child: _Wheel(
                        label: texts.monthLabel,
                        height: row,
                        items: [for (var month = 1; month <= 12; month++) texts.month('m$month')],
                        start: _month - 1,
                        onChange: (at) => setState(() => _month = at + 1),
                      ),
                    ),
                    Expanded(
                      flex: 10,
                      child: _Wheel(
                        label: texts.year,
                        height: row,
                        items: [for (var year = _firstYear; year <= _lastYear; year++) '$year'],
                        start: _year - _firstYear,
                        onChange: (at) => setState(() => _year = _firstYear + at),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        Button(text: birthDateText(texts, _date), onPress: () => Navigator.of(context).pop((date: _date))),
        if (widget.canClear)
          Button(
            text: texts.withoutBirthDate,
            kind: ButtonKind.quiet,
            onPress: () => Navigator.of(context).pop(const (date: null)),
          ),
      ],
    );
  }
}

class _Wheel extends StatefulWidget {
  const _Wheel({
    required this.label,
    required this.height,
    required this.items,
    required this.start,
    required this.onChange,
  });

  final String label;
  final double height;
  final List<String> items;
  final int start;
  final ValueChanged<int> onChange;

  @override
  State<_Wheel> createState() => _WheelState();
}

class _WheelState extends State<_Wheel> {
  late final _place = FixedExtentScrollController(initialItem: widget.start);
  late int _at = widget.start;

  @override
  void dispose() {
    _place.dispose();
    super.dispose();
  }

  void _go(int at) {
    if (at < 0 || at >= widget.items.length) return;
    MediaQuery.disableAnimationsOf(context)
        ? _place.jumpToItem(at)
        : _place.animateToItem(at, duration: LookMotion.pressEnds, curve: Curves.easeOut);
  }

  @override
  Widget build(BuildContext context) {
    final style = LookType.strong.copyWith(color: coloursOf(context).ink);
    return Semantics(
      container: true,
      excludeSemantics: true,
      label: widget.label,
      value: widget.items[_at],
      increasedValue: widget.items[(_at + 1).clamp(0, widget.items.length - 1)],
      decreasedValue: widget.items[(_at - 1).clamp(0, widget.items.length - 1)],
      onIncrease: () => _go(_at + 1),
      onDecrease: () => _go(_at - 1),
      child: ListWheelScrollView.useDelegate(
        controller: _place,
        physics: const FixedExtentScrollPhysics(),
        itemExtent: widget.height,
        diameterRatio: 1.9,
        overAndUnderCenterOpacity: .55,
        onSelectedItemChanged: (at) {
          setState(() => _at = at);
          widget.onChange(at);
        },
        childDelegate: ListWheelChildBuilderDelegate(
          childCount: widget.items.length,
          builder: (context, index) => GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => _go(index),
            child: Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(widget.items[index], maxLines: 1, style: style),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
