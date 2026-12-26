/// The states of a seat on a departure (docs/domain/coach.md).
enum SeatState { available, held, awaitingPayment, paymentSubmitted, sold, blocked, allotted }

enum Passenger { man, woman }

enum SeatLook { free, chosen, man, woman, held, unsold }

/// What a customer sees of it (the table in docs/specs/M0.3-design-system.md).
SeatLook seatLook(SeatState state, {required bool mine, required Passenger passenger}) => switch (state) {
  SeatState.available => SeatLook.free,
  SeatState.held => mine ? SeatLook.chosen : SeatLook.held,
  SeatState.awaitingPayment || SeatState.paymentSubmitted || SeatState.sold => switch (passenger) {
    Passenger.man => SeatLook.man,
    Passenger.woman => SeatLook.woman,
  },
  SeatState.blocked || SeatState.allotted => SeatLook.unsold,
};
