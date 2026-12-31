/// What both mobile apps share: the texts, the requests, the sign-in and the pieces of every screen. `pnpm phone pieces` shows every piece in every state.
library;

export 'src/amount.dart' show amount, currency, digits;
export 'src/app.dart' show MobileApp, nawaina, runNawaina;
export 'src/button.dart' show Button, ButtonKind, WaitingButton;
export 'src/calls/call_phone.dart'
    show CallLine, CallListener, CallPhone, CallSetUp, CallSound, CallWay, callPhone;
export 'src/captain/way_voice.dart' show WayVoice, chosenVoice;
export 'src/choices.dart' show Choice, Choices, LoadingChoices;
export 'src/customer/map_scene.dart' show MapEngine, MapScene, Spot, mapEngine;
export 'src/field.dart' show Field, FieldKind;
export 'src/look_choice.dart' show LookChoice;
export 'src/look_icon.dart' show ChosenIcon, LookIcon;
export 'src/noon.dart' show FillingNoon, Loading, Waiting;
export 'src/notice.dart' show Notice, NoticeKind;
export 'src/pull.dart' show Pull;
export 'src/rows.dart' show ListRow, LoadingRows, Nothing, PlaceTile, RowList;
export 'src/seat.dart'
    show CoachPlace, DoorPlace, FreePlace, LoadingSeatPlan, NoSeat, Seat, SeatPlace, SeatPlan, SeatPlanRows;
export 'src/seat_look.dart' show Passenger, SeatLook, SeatState, seatLook;
export 'src/sheet.dart' show SheetPaper, showSheet;
export 'src/tab_bar.dart' show LookTab, LookTabBar;
export 'src/ticket.dart' show BlankTicket, BookingCard, Journey, Ticket;
