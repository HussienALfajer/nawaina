import 'dart:math';

import 'package:flutter/widgets.dart';

import 'bone.dart';
import 'generated/look.dart';
import 'l10n/texts.dart';
import 'look_icon.dart';
import 'notice.dart';
import 'pressable.dart';
import 'seat_look.dart';
import 'theme.dart';

String _nameOf(Texts texts, SeatLook look) => switch (look) {
  SeatLook.free => texts.seatFree,
  SeatLook.chosen => texts.seatChosen,
  SeatLook.man => texts.seatMan,
  SeatLook.woman => texts.seatWoman,
  SeatLook.held => texts.seatHeld,
  SeatLook.unsold => texts.seatUnsold,
};

const _corners = BorderRadius.vertical(top: LookCorner.seatHead, bottom: LookCorner.seatBack);

/// One seat, as large as the space it gets, never under 44 in either direction.
class Seat extends StatelessWidget {
  const Seat({
    required this.number,
    required this.look,
    required this.onPress,
    this.isLost = false,
    this.isStale = false,
    super.key,
  });

  final int number;
  final SeatLook look;
  final VoidCallback onPress;

  /// Somebody else was faster to the seat that this person had chosen.
  final bool isLost;

  /// What the plan shows is old, so nothing can be chosen.
  final bool isStale;

  @override
  Widget build(BuildContext context) {
    final texts = Texts.of(context);
    final canPress = !isLost && !isStale && (look == SeatLook.free || look == SeatLook.chosen);
    final seat = Pressable(
      label: texts.seat('$number', _nameOf(texts, look)),
      onPress: canPress ? onPress : null,
      corners: _corners,
      child: SeatPicture(look: look, number: number),
    );
    if (!isLost) return seat;
    return DecoratedBox(
      position: DecorationPosition.foreground,
      decoration: BoxDecoration(
        borderRadius: _corners,
        border: Border.all(color: coloursOf(context).bad, width: LookSize.focus, strokeAlign: 3),
      ),
      child: seat,
    );
  }
}

/// What a seat looks like from above. Without [look] it is the place of one that will come.
class SeatPicture extends StatelessWidget {
  const SeatPicture({required this.look, this.number = 4, super.key});

  final SeatLook? look;
  final int number;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final (ground, bar) = switch (look) {
      SeatLook.free => (colours.paper, colours.onPaper),
      SeatLook.chosen => (colours.brand, colours.onBrand),
      SeatLook.man || SeatLook.woman => (colours.seatTaken, colours.seatTakenBar),
      SeatLook.held || SeatLook.unsold => (colours.seatHeld, colours.seatHeldBar),
      null => (colours.bone, colours.seatHeld),
    };
    return LayoutBuilder(
      builder: (context, space) {
        final width = space.constrainWidth(LookSize.seat);
        final height = space.hasTightHeight ? space.maxHeight : seatHeightFor(context, width);
        return DecoratedBox(
          // The second frame of the chosen one, which a dark screen needs.
          decoration: BoxDecoration(
            borderRadius: _corners,
            border: look == SeatLook.chosen
                ? Border.all(
                    color: colours.seatChosenEdge,
                    width: 3,
                    strokeAlign: BorderSide.strokeAlignOutside,
                  )
                : null,
          ),
          child: Container(
            width: width,
            height: height,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: ground, borderRadius: _corners),
            foregroundDecoration: BoxDecoration(
              borderRadius: _corners,
              border: switch (look) {
                SeatLook.free => Border.all(color: colours.onPaper, width: 2),
                SeatLook.chosen => Border.all(color: colours.onBrand, width: 3),
                _ => null,
              },
            ),
            child: Stack(
              children: [
                Positioned(
                  left: 6,
                  right: 6,
                  bottom: 0,
                  height: 8,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: bar,
                      borderRadius: const BorderRadius.vertical(top: LookCorner.seatBar),
                    ),
                  ),
                ),
                Positioned.fill(
                  left: 3,
                  right: 3,
                  top: 3,
                  bottom: 11,
                  child: Center(child: _drawing(context, colours, width)),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  /// Told apart without colour: the number, the passenger, a mark beside them, a clock, a cross.
  Widget _drawing(BuildContext context, LookColours colours, double width) {
    final digits = Text(
      '$number',
      textDirection: TextDirection.ltr,
      style: LookType.strong.copyWith(color: colours.onPaper, height: 1.1),
    );
    return switch (look) {
      SeatLook.free => FittedBox(fit: BoxFit.scaleDown, child: digits),
      SeatLook.chosen => FittedBox(
        fit: BoxFit.scaleDown,
        child: Flex(
          direction: _besideEachOther(context, width, count: '$number'.length)
              ? Axis.horizontal
              : Axis.vertical,
          textDirection: TextDirection.ltr,
          mainAxisSize: MainAxisSize.min,
          spacing: 2,
          children: [
            PassengerMark(colour: colours.onBrand, width: _markIn(width)),
            digits,
          ],
        ),
      ),
      SeatLook.man || SeatLook.woman => Row(
        textDirection: TextDirection.ltr,
        mainAxisSize: MainAxisSize.min,
        spacing: 2,
        children: [
          PassengerMark(colour: colours.brand, width: _markIn(width)),
          SizedBox(
            width: 15,
            child: OverflowBox(
              maxWidth: 22,
              child: LookIcon(
                look == SeatLook.man ? LookIcons.man : LookIcons.woman,
                colour: look == SeatLook.man ? colours.man : colours.woman,
                size: 22,
              ),
            ),
          ),
        ],
      ),
      SeatLook.held => LookIcon(LookIcons.time, colour: colours.onSeatHeld),
      SeatLook.unsold => LookIcon(LookIcons.close, colour: colours.onSeatHeld),
      null => const SizedBox.shrink(),
    };
  }
}

double _markIn(double width) => (width * 0.42).clamp(20, 32);
Size _digitsIn(BuildContext context, {int count = 2}) {
  final size = MediaQuery.textScalerOf(context).scale(LookType.strong.fontSize!);
  return Size(0.68 * count * size, 1.1 * size);
}

bool _besideEachOther(BuildContext context, double width, {int count = 2}) =>
    _markIn(width) + 2 + _digitsIn(context, count: count).width <= width - 6;

/// All seats of a plan are as high as the chosen one needs with this size of text, so that nothing
/// moves when somebody chooses.
double seatHeightFor(BuildContext context, double width) {
  final digits = _digitsIn(context).height;
  final content = _besideEachOther(context, width) ? digits : digits + 3 + 0.74 * _markIn(width);
  return max(LookSize.seatHeight, content + 16).ceilToDouble();
}

sealed class CoachPlace {
  const CoachPlace();
}

class SeatPlace extends CoachPlace {
  const SeatPlace(this.number);
  final int number;
}

class DoorPlace extends CoachPlace {
  const DoorPlace();
}

/// The aisle, or a place without a seat.
class FreePlace extends CoachPlace {
  const FreePlace();
}

/// Seen from above, the front first, each row from the left of the coach to its right (COACH-7).
typedef SeatPlanRows = List<List<CoachPlace>>;

/// The plan, what its looks mean, and what happened to it.
class SeatPlan extends StatelessWidget {
  const SeatPlan({
    required this.rows,
    required this.look,
    required this.onChoose,
    this.lost,
    this.staleNotice,
    super.key,
  });

  final SeatPlanRows rows;
  final SeatLook Function(int seat) look;
  final ValueChanged<int> onChoose;

  /// The seat that somebody else took a moment ago.
  final int? lost;

  /// Without internet: from when the plan is. No seat can be pressed then.
  final String? staleNotice;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: LookSpace.near,
    children: [
      _Coach(
        rows: rows,
        isStale: staleNotice != null,
        seat: (number) => Seat(
          number: number,
          look: look(number),
          isLost: number == lost,
          isStale: staleNotice != null,
          onPress: () => onChoose(number),
        ),
      ),
      if (lost case final seat?) Notice(kind: NoticeKind.error, text: Texts.of(context).seatLost('$seat')),
      if (staleNotice case final text?) Notice(kind: NoticeKind.offline, text: text),
      const _SeatKey(),
    ],
  );
}

/// The places of the seats that will come.
class LoadingSeatPlan extends StatelessWidget {
  const LoadingSeatPlan({required this.rows, super.key});

  final SeatPlanRows rows;

  @override
  Widget build(BuildContext context) => Bones(
    child: _Coach(rows: rows, isStale: false, seat: (_) => const SeatPicture(look: null)),
  );
}

class _Coach extends StatelessWidget {
  const _Coach({required this.rows, required this.isStale, required this.seat});

  final SeatPlanRows rows;
  final bool isStale;
  final Widget Function(int number) seat;

  static const _gap = LookSpace.tight;

  bool _isDoor(int line, int column) =>
      line >= 0 &&
      line < rows.length &&
      column >= 0 &&
      column < rows[line].length &&
      rows[line][column] is DoorPlace;

  @override
  Widget build(BuildContext context) {
    final colours = coloursOf(context);
    final soft = LookType.small.copyWith(color: colours.soft);
    final columns = rows.map((row) => row.length).reduce(max);
    return Opacity(
      opacity: isStale ? 0.55 : 1,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: LookSpace.close, horizontal: LookSpace.tight),
        decoration: BoxDecoration(color: colours.card, borderRadius: const BorderRadius.all(LookCorner.card)),
        child: LayoutBuilder(
          builder: (context, space) {
            // All seats of the plan become narrower together where a row does not fit.
            final width = ((space.maxWidth - (columns - 1) * _gap) / columns).clamp(
              LookSize.seatLeast,
              LookSize.seat,
            );
            final height = seatHeightFor(context, width);
            final all = columns * (width + _gap) - _gap;
            return Center(
              child: SizedBox(
                width: all,
                child: Column(
                  // The left of the coach is on the left of the screen, although texts go from the right.
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: _gap,
                  children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Row(
                        textDirection: TextDirection.ltr,
                        mainAxisSize: MainAxisSize.min,
                        spacing: LookSpace.hair,
                        children: [
                          LookIcon(LookIcons.captain, colour: colours.soft),
                          Text(Texts.of(context).coachDriver, style: soft),
                        ],
                      ),
                    ),
                    SizedBox(
                      height: rows.length * (height + _gap) - _gap,
                      child: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          for (final (line, row) in rows.indexed)
                            for (final (column, place) in row.indexed)
                              if (place case SeatPlace(:final number))
                                Positioned(
                                  left: column * (width + _gap),
                                  top: line * (height + _gap),
                                  width: width,
                                  height: height,
                                  child: seat(number),
                                )
                              else if (place is DoorPlace &&
                                  !_isDoor(line - 1, column) &&
                                  !_isDoor(line, column - 1))
                                _door(context, line, column, width, height, soft),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  /// One door over all the places it takes.
  Widget _door(BuildContext context, int line, int column, double width, double height, TextStyle soft) {
    var (wide, high) = (1, 1);
    while (_isDoor(line, column + wide)) {
      wide += 1;
    }
    while (_isDoor(line + high, column)) {
      high += 1;
    }
    return Positioned(
      left: column * (width + _gap),
      top: line * (height + _gap),
      width: wide * (width + _gap) - _gap,
      height: high * (height + _gap) - _gap,
      child: CustomPaint(
        painter: _DoorSide(coloursOf(context).edge),
        child: Center(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(Texts.of(context).coachDoor, style: soft),
          ),
        ),
      ),
    );
  }
}

/// A dashed line where people get in, on the right of the coach.
class _DoorSide extends CustomPainter {
  _DoorSide(this.colour);

  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    for (var y = 0.0; y < size.height; y += 12) {
      canvas.drawRect(Rect.fromLTWH(size.width - 3, y, 3, min(7, size.height - y)), Paint()..color = colour);
    }
  }

  @override
  bool shouldRepaint(_DoorSide old) => old.colour != colour;
}

/// What each look means, in words (COACH-8).
class _SeatKey extends StatelessWidget {
  const _SeatKey();

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, space) {
      final large = MediaQuery.textScalerOf(context).scale(LookType.small.fontSize!) > 20;
      final columns = large ? 1 : max(1, (space.maxWidth + LookSpace.close) ~/ (144 + LookSpace.close));
      final width = (space.maxWidth - (columns - 1) * LookSpace.close) / columns;
      return Wrap(
        spacing: LookSpace.close,
        runSpacing: LookSpace.close,
        children: [
          for (final look in SeatLook.values)
            SizedBox(
              width: width.floorToDouble(),
              child: Row(
                spacing: LookSpace.tight,
                children: [
                  ExcludeSemantics(
                    child: SizedBox(
                      width: LookSize.seatLeast,
                      child: SeatPicture(look: look),
                    ),
                  ),
                  Expanded(
                    child: Text(
                      _nameOf(Texts.of(context), look),
                      style: LookType.small.copyWith(color: coloursOf(context).ink),
                    ),
                  ),
                ],
              ),
            ),
        ],
      );
    },
  );
}

/// The picture of "no seat": one that is only outlined.
class NoSeat extends StatelessWidget {
  const NoSeat({super.key});

  @override
  Widget build(BuildContext context) {
    final colour = coloursOf(context).edge;
    return CustomPaint(
      size: const Size(84, 60),
      painter: DashedFrame(colour: colour, corners: _corners, width: 2.5),
      child: SizedBox(
        width: 84,
        height: 60,
        child: Align(
          alignment: const Alignment(0, 0.8),
          child: Container(
            width: 62,
            height: 8,
            decoration: BoxDecoration(
              color: colour,
              borderRadius: const BorderRadius.all(LookCorner.seatBar),
            ),
          ),
        ),
      ),
    );
  }
}
