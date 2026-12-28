import 'package:material_ui/material_ui.dart';

import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'theme.dart';

class Journey {
  const Journey({
    required this.company,
    required this.from,
    required this.to,
    required this.day,
    required this.time,
  });

  /// The one who runs the coach.
  final String company;
  final String from;
  final String to;
  final String day;

  /// In Syria, `07:30`.
  final String time;
}

/// White by day and by night, like paper, so that its code can be read. It lies on yellow.
class Ticket extends StatelessWidget {
  const Ticket({
    required this.journey,
    required this.passenger,
    required this.seat,
    this.isCancelled = false,
    this.children = const [],
    super.key,
  });

  final Journey journey;
  final String passenger;
  final int seat;
  final bool isCancelled;

  /// The code, and what there is to say about the ticket.
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    const colours = LookColours.day;
    return BlankTicket(
      stub: _Stub(passenger: passenger, seat: seat, isCancelled: isCancelled),
      children: [
        _title(journey.company),
        if (isCancelled)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: LookSpace.close, vertical: 2),
              decoration: BoxDecoration(
                color: colours.danger,
                borderRadius: const BorderRadius.all(LookCorner.tile),
              ),
              child: Text(texts.cancelled, style: LookType.strong.copyWith(color: colours.onDark)),
            ),
          ),
        _JourneyLines(journey, isCancelled: isCancelled),
        ...children,
      ],
    );
  }
}

Widget _title(String text) => Semantics(
  header: true,
  child: Text(text, style: LookType.cardTitle.copyWith(color: LookColours.day.ink)),
);

/// Before the payment there is no ticket (COACH-4), so this has no stub and no code.
class BookingCard extends StatelessWidget {
  const BookingCard({required this.journey, required this.children, super.key});

  final Journey journey;

  /// How much, where and until when.
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => BlankTicket(
    children: [
      _title(Texts.of(context).notPaid),
      Text(journey.company, style: LookType.text.copyWith(color: LookColours.day.ink)),
      _JourneyLines(journey, isCancelled: false),
      ...children,
    ],
  );
}

/// The white card itself: while the ticket is opened, or when there is none.
class BlankTicket extends StatelessWidget {
  const BlankTicket({required this.children, this.stub, super.key});

  final List<Widget> children;
  final Widget? stub;

  @override
  Widget build(BuildContext context) => Theme(
    // Paper does not turn dark at night, and neither does what stands on it.
    data: themeOf(Brightness.light),
    child: ClipRRect(
      borderRadius: const BorderRadius.all(LookCorner.card),
      child: ColoredBox(
        color: LookColours.day.paper,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(vertical: LookSpace.near, horizontal: LookSpace.edge),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: LookSpace.close,
                children: children,
              ),
            ),
            ?stub,
          ],
        ),
      ),
    ),
  );
}

class _JourneyLines extends StatelessWidget {
  const _JourneyLines(this.journey, {required this.isCancelled});

  final Journey journey;
  final bool isCancelled;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    const colours = LookColours.day;
    final strong = LookType.strong.copyWith(color: colours.ink);
    final time = isCancelled
        ? strong.copyWith(
            color: colours.soft,
            decoration: TextDecoration.lineThrough,
            decorationColor: colours.soft,
            decorationThickness: 2,
          )
        : strong;
    return Wrap(
      alignment: WrapAlignment.spaceBetween,
      spacing: LookSpace.near,
      runSpacing: LookSpace.tight,
      children: [
        for (final (name, value, style) in [
          (texts.from, journey.from, strong),
          (texts.to, journey.to, strong),
          (journey.day, journey.time, time),
        ])
          MergeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: LookType.small.copyWith(color: colours.soft)),
                Text(value, style: style),
              ],
            ),
          ),
      ],
    );
  }
}

/// The part that is torn off: who sits where.
class _Stub extends StatelessWidget {
  const _Stub({required this.passenger, required this.seat, required this.isCancelled});

  final String passenger;
  final int seat;
  final bool isCancelled;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    const colours = LookColours.day;
    final (ground, words, number) = isCancelled
        ? (colours.seatHeld, colours.onSeatHeld, colours.onSeatHeld)
        : (colours.onBrand, colours.onDark, colours.brand);
    final small = LookType.small.copyWith(color: words);
    return CustomPaint(
      foregroundPainter: TicketCut(colours.brand),
      child: Container(
        color: ground,
        padding: const EdgeInsets.fromLTRB(LookSpace.edge, LookSpace.near, LookSpace.edge, LookSpace.close),
        child: Row(
          spacing: LookSpace.near,
          children: [
            PassengerMark(colour: number, width: 48),
            Expanded(
              child: Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: LookSpace.near,
                children: [
                  MergeSemantics(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(texts.passenger, style: small),
                        Text(passenger, style: LookType.strong.copyWith(color: words)),
                      ],
                    ),
                  ),
                  MergeSemantics(
                    child: Column(
                      children: [
                        Text(texts.seatOfTicket, style: small),
                        Text('$seat', style: LookType.price.copyWith(color: number)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The dashed line above the stub and a cut at both ends, in the yellow that the ticket lies on.
class TicketCut extends CustomPainter {
  TicketCut(this.colour);

  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = colour;
    for (var x = 0.0; x < size.width; x += 13) {
      canvas.drawRect(Rect.fromLTWH(x, 0, 8, 3), paint);
    }
    canvas
      ..drawCircle(const Offset(0, 1.5), 10, paint)
      ..drawCircle(Offset(size.width, 1.5), 10, paint);
  }

  @override
  bool shouldRepaint(TicketCut old) => old.colour != colour;
}
