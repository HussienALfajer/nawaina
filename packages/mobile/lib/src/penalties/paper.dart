import 'package:material_ui/material_ui.dart';

import '../amount.dart';
import '../customer/ride_page.dart' show Lands;
import '../customer/pieces.dart' show hasLargeText;
import '../generated/look.dart';
import '../theme.dart';
import '../ticket.dart';

/// How a moment looks on the paper: the one that decided about the amount, the one of now, and one that is to come.
enum MinuteKind { past, decides, now, comes }

typedef Minute = ({String at, String text, MinuteKind kind});
Minute minute(String at, String text, [MinuteKind kind = MinuteKind.past]) =>
    (at: at, text: text, kind: kind);

/// What happened, minute by minute. The same paper tells it to the customer and to the captain.
class Minutes extends StatelessWidget {
  const Minutes(this.rows, {super.key});
  final List<Minute> rows;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [for (final (at, row) in rows.indexed) _Row(row, isLast: at == rows.length - 1)],
  );
}

class _Row extends StatelessWidget {
  const _Row(this.row, {required this.isLast});
  final Minute row;
  final bool isLast;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final colour = row.kind == MinuteKind.comes ? colours.soft : colours.ink;
    final time = Text(
      row.at,
      style: LookType.label.copyWith(color: colour, fontWeight: LookType.strong.fontWeight),
    );
    final text = Text(row.text, style: LookType.label.copyWith(color: colour));
    return MergeSemantics(
      child: CustomPaint(
        painter: isLast ? null : _Dashes(colours.ink, MediaQuery.textScalerOf(context).scale(1)),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: LookSpace.tight),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: LookSpace.close,
            children: [
              SizedBox(
                width: LookSpace.near,
                height:
                    MediaQuery.textScalerOf(context).scale(LookType.label.fontSize!) * LookType.label.height!,
                child: Center(child: _Dot(row.kind)),
              ),
              Expanded(
                child: hasLargeText(context)
                    ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [time, text])
                    : text,
              ),
              if (!hasLargeText(context)) time,
            ],
          ),
        ),
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot(this.kind);
  final MinuteKind kind;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    return switch (kind) {
      // Another shape too, because the colour alone would say nothing to many.
      MinuteKind.decides => Transform.rotate(
        angle: .785,
        child: Container(
          width: 12,
          height: 12,
          decoration: BoxDecoration(
            color: colours.warn,
            borderRadius: const BorderRadius.all(Radius.circular(3)),
          ),
        ),
      ),
      _ => Container(
        width: 14,
        height: 14,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: switch (kind) {
            MinuteKind.now => colours.brand,
            MinuteKind.comes => null,
            _ => colours.ink,
          },
          border: switch (kind) {
            MinuteKind.now => Border.all(color: colours.ink, width: 3),
            MinuteKind.comes => Border.all(color: colours.soft, width: 2.5),
            _ => null,
          },
        ),
      ),
    };
  }
}

/// The way from one moment to the next, beside the words.
class _Dashes extends CustomPainter {
  _Dashes(this.colour, this.scale);
  final Color colour;
  final double scale;

  @override
  void paint(Canvas canvas, Size size) {
    final line = scale * LookType.label.fontSize! * LookType.label.height!;
    final x = size.width - LookSpace.near / 2;
    final paint = Paint()
      ..color = colour
      ..strokeWidth = 2;
    for (var y = LookSpace.tight + line / 2 + 12; y < size.height + LookSpace.tight + line / 2 - 10; y += 9) {
      canvas.drawLine(Offset(x, y), Offset(x, y + 5), paint);
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.colour != colour || old.scale != scale;
}

/// White paper, also at night, with a black stub: above it why, and on it how much.
class StubPaper extends StatelessWidget {
  const StubPaper({
    required this.title,
    required this.text,
    required this.sum,
    this.isStruck = false,
    this.lands = true,
    this.children = const [],
    super.key,
  });
  final String title;
  final String text;

  /// In minor units.
  final int sum;

  /// Nobody pays it any more.
  final bool isStruck;

  /// It falls into its place when its page opens.
  final bool lands;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    const day = LookColours.day;
    final stub = CustomPaint(
      foregroundPainter: TicketCut(coloursOf(context).ground),
      child: Container(
        color: day.onBrand,
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        child: MergeSemantics(
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: LookSpace.close,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: LookType.strong.copyWith(color: day.onDark)),
                  Text(text, style: LookType.small.copyWith(color: day.onDarkSoft)),
                ],
              ),
              Text.rich(
                TextSpan(
                  text: '${digits(sum)}\u00a0',
                  children: [TextSpan(text: currency, style: LookType.strong)],
                ),
                style: LookType.screenTitle.copyWith(
                  color: isStruck ? day.onDarkSoft : day.brand,
                  decoration: isStruck ? TextDecoration.lineThrough : null,
                  decorationColor: day.onDarkSoft,
                ),
              ),
            ],
          ),
        ),
      ),
    );
    final paper = BlankTicket(stub: stub, children: children);
    return lands ? Lands(child: paper) : paper;
  }
}
