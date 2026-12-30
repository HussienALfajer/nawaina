# S-023: The family follows a ride, and the emergency button reaches somebody

- **Status:** building
- **Milestone:** M1.4
- **Features:** F009, F010, F046, F075
- **Rules:** RIDE-24, RIDE-26, RIDE-27, RIDE-34, RIDE-39, INV-9, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 1 to 9 of what the tests prove
- **Depends on:** S-022

## Result

A mother follows her daughter's ride in a browser. Whoever is afraid presses one button: the phone calls the police, and the team sees the place and rings until somebody follows.

## Acceptance criteria

- [ ] AC-1: Given a shared ride, the page in a browser without the app shows first names, car, plate, place and arrival. The answer of the server holds no number, start code, price or full name.
- [ ] AC-2: Given the arrival, the next answer has no map, captain or plate. Two hours later, after «أوقف المشاركة» and for a guessed link the answers are the same.
- [ ] AC-3: Given a ride that ends on the way, the page says so and when, and never «وصل». Given a captain who withdraws, the page looks for another car and shows the new one without a new link.
- [ ] AC-4: Given a phone without internet, «اتصل بالشرطة» opens the dialler with the number at once. The alarm arrives by itself after the connection is back, once, also when the app was closed in between.
- [ ] AC-5: Given a person on duty with an open panel, it rings there, and after 60 seconds at everybody who may follow and the owner; given nobody on duty, or only panels that are closed or without sound, at everybody from the first second; given a panel that closes 10 seconds later, at everybody then. A server that restarts in between changes nothing.
- [ ] AC-6: Given two who press «أنا أتابعها» at the same moment, one follows and the other reads who. A follower whose panel is away for 60 seconds gives the alarm back to everybody.
- [ ] AC-7: Given «أنا بخير», the alarm stays open. Closing without a reason or without a follower is refused, also by a request from outside the page.
- [ ] AC-8: Given an alarm of one side, nothing on the phone of the other side or in any answer to it changes.
- [ ] AC-9: Given somebody suspended, the button works. Given a phone that does not allow its place, or an app behind the dialler, the team sees no place with the reason, or a place that goes on moving.
- [ ] AC-10: Given a captain who withdraws with «المنطقة خطرة», no count about them changes and the ride goes back to the search. The team sees the reason on the ride.
- [ ] AC-11: Given a week of duty with a night across midnight and hours without anybody, the page counts them rightly in Syrian time, and only the owner changes it.
- [ ] AC-12: «الآن» shows running rides, free captains at work and alarms, and no captain who is off work. Without `policePhone` no phone shows the button, and the panel says why.
- [ ] AC-13: Given an alarm on a ride, the phone shows the nearest known place by name, the car with its colour and the plate, before the dialler opens and when the person returns. Without internet, or with no place within 500 m, it names start and destination. Outside a ride neither phone nor panel names a car or a captain.
- [ ] AC-14: Given an alarm that somebody follows, a second press opens its page and the follower stays. «أرسل مكاني إلى أهلي» hands the phone's own list a message with place, car, plate and link.
- [ ] AC-15: Given a car without news for 60 seconds, the family and the customer both see it grey with the time of the last place.
- [ ] AC-16: Every screen of the drawings for this, by day and night, on a small phone with the largest text, without internet too.

## Out of scope

- Waking a closed app or panel: M1.6.
- Reading the chat of a ride from an alarm: S-024.

## Notes

- With a walk on the owner's phone (D-061): press, go behind the dialler, without internet, back again.
- `policePhone` in the invented data must be a number that cannot reach anybody.

### Plan (T0)

**Data and constraints.** Migration 0017: `share_links` (one living link per ride by a partial unique index; only a hash and an encrypted copy of the token), `alarms` (one open alarm per person by a partial unique index; steps, follower and reason by constraints and a trigger), `alarm_places` and `alarm_events` (fixed until they are erased by time), `staff_presence` (one row per open panel), `duty_hours` (nobody twice in the same hour, by an exclusion constraint).

**Two ways to decide where an alarm rings**, the part that is hard to change later:

| | Calculated by every reader from the times | Written once by whichever server looks (chosen) |
| --- | --- | --- |
| Restart, two servers | nothing to lose | the time is in the row; servers take rows with `skip locked`, as the search does |
| A panel that comes back after everybody was called | the ringing would stop at the others again | stays at everybody until somebody follows |
| What the team reads later | guessed again from times that are gone | one line per step in `alarm_events` |

**Order.** Server and its tests; family page; panel; the two apps with their native parts; proof.

**Privacy risks.** The link shows a place to whoever has it: the server decides what each state holds and the page only draws it. An alarm must never reach the other side: it lives in tables of its own, changes no row of the ride and tells only the panels and the phone that pressed. Places of an alarm are erased by `alarmDays`.

**Undo.** Reverting the merge hides everything; the tables stay and nothing else reads them. `policePhone` empty hides the button without a new version.
