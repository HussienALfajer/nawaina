# S-023: The family follows a ride, and the emergency button reaches somebody

- **Status:** merged
- **Milestone:** M1.4
- **Features:** F009, F010, F046, F075
- **Rules:** RIDE-24, RIDE-26, RIDE-27, RIDE-34, RIDE-39, INV-9, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 1 to 9 of what the tests prove
- **Depends on:** S-022

## Result

A mother follows her daughter's ride in a browser. Whoever is afraid presses one button: the phone calls the police, and the team sees the place and rings until somebody follows.

## Acceptance criteria

- [x] AC-1: Given a shared ride, the page in a browser without the app shows first names, car, plate, place and arrival. The answer of the server holds no number, start code, price or full name. *`family.test.ts`, `family.spec.ts`, and seen in the running page.*
- [x] AC-2: Given the arrival, the next answer has no map, captain or plate. Two hours later, after «أوقف المشاركة» and for a guessed link the answers are the same. *`family.test.ts` (the three answers are the same), `family.spec.ts`.*
- [x] AC-3: Given a ride that ends on the way, the page says so and when, and never «وصل». Given a captain who withdraws, the page looks for another car and shows the new one without a new link. *`family.test.ts`, `family.spec.ts`.*
- [x] AC-4: Given a phone without internet, «اتصل بالشرطة» opens the dialler with the number at once. The alarm arrives by itself after the connection is back, once, also when the app was closed in between. *Tested: `alarm.test.ts`, `emergency_test.dart` (pressed without internet, the app closed and opened). Seen on two phones on 2026-12-31, in the walk of [S-025](S-025-call-in-the-app.md).*
- [x] AC-5: Given a person on duty with an open panel, it rings there, and after 60 seconds at everybody who may follow and the owner; given nobody on duty, or only panels that are closed or without sound, at everybody from the first second; given a panel that closes 10 seconds later, at everybody then. A server that restarts in between changes nothing. *`alarm.test.ts` (the server stopped in between too), `alarms.spec.ts` (counts what the loudspeaker is given).*
- [x] AC-6: Given two who press «أنا أتابعها» at the same moment, one follows and the other reads who. A follower whose panel is away for 60 seconds gives the alarm back to everybody. *`alarm.test.ts` (both requests at the same moment), `alarms.spec.ts`, `emergency_test.dart`.*
- [x] AC-7: Given «أنا بخير», the alarm stays open. Closing without a reason or without a follower is refused, also by a request from outside the page. *`alarm.test.ts` (the database refuses it too), `alarms.spec.ts`, `emergency_test.dart`.*
- [x] AC-8: Given an alarm of one side, nothing on the phone of the other side or in any answer to it changes. *`alarm.test.ts` (every answer to the other side before and after).*
- [x] AC-9: Given somebody suspended, the button works. Given a phone that does not allow its place, or an app behind the dialler, the team sees no place with the reason, or a place that goes on moving. *Tested: `alarm.test.ts`, `alarms.spec.ts`, `emergency_test.dart`. Seen on two phones on 2026-12-31, in the walk of [S-025](S-025-call-in-the-app.md).*
- [x] AC-10: Given a captain who withdraws with «المنطقة خطرة», no count about them changes and the ride goes back to the search. The team sees the reason on the ride. *`alarm.test.ts`, `alarms.spec.ts`, `emergency_test.dart`.*
- [x] AC-11: Given a week of duty with a night across midnight and hours without anybody, the page counts them rightly in Syrian time, and only the owner changes it. *`duty.test.ts`, `alarms.spec.ts`.*
- [x] AC-12: «الآن» shows running rides, free captains at work and alarms, and no captain who is off work. Without `policePhone` no phone shows the button, and the panel says why. *`duty.test.ts`, `alarms.spec.ts`, `emergency_test.dart`.*
- [x] AC-13: Given an alarm on a ride, the phone shows the nearest known place by name, the car with its colour and the plate, before the dialler opens and when the person returns. Without internet, or with no place within 500 m, it names start and destination. Outside a ride neither phone nor panel names a car or a captain. *`alarm.test.ts`, `alarms.spec.ts`, `emergency_test.dart`.*
- [x] AC-14: Given an alarm that somebody follows, a second press opens its page and the follower stays. «أرسل مكاني إلى أهلي» hands the phone's own list a message with place, car, plate and link. *`alarm.test.ts`, `emergency_test.dart`. That the phone's own list opens is seen in the walk.*
- [x] AC-15: Given a car without news for 60 seconds, the family and the customer both see it grey with the time of the last place. *`family.test.ts`, `family.spec.ts`, `emergency_test.dart`.*
- [x] AC-16: Every screen of the drawings for this, by day and night, on a small phone with the largest text, without internet too. *Tested: `alarms.spec.ts`, `family.spec.ts`, `emergency_test.dart`; every picture was looked at, by day, by night and with the largest text. Seen on two phones on 2026-12-31, in the walk of [S-025](S-025-call-in-the-app.md).*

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

### What the next session should know

- **AC-4, AC-9 and AC-16 were open until the walk on a real phone** (D-061), which was done on 2026-12-31 with [S-025](S-025-call-in-the-app.md). It merged before the walk, and the owner put the walk off on 2026-12-30, first to S-024 and then to the one walk of the milestone, in [S-025](S-025-call-in-the-app.md) (D-083). Until then the real number of the police stays out of the panel, so that no phone shows the button. It has to show, in both apps: the button on home, on the ride and at work; the sheet with place, car and plate; «اتصل بالشرطة» opens the dialler with the invented number, which reaches nobody; the phone moves behind the dialler and the mark in the panel moves with it; the notification of a running alarm; back in the app its page says what is true; the same without internet and then with it; an app that was closed in between; «أرسل مكاني إلى أهلي» and «شارك رحلتك» open the phone's own list; the link opens in a browser. `pnpm try alarm --device … [--app customer] [--offline]` is written for it and **has never run**, because no phone was at hand.
- Seen in the running server, panel and family page on 2026-12-30: a shared ride, the page without a line and back, an alarm in the bar of the panel in less than a second, three impatient presses that became one request, a place that moved, a panel without a line that came back by itself, «أنا بخير», the end with a reason, and the arrival without a plate. The database held one alarm with its five events; the token of the link lies there only as a hash and encrypted.
- Not compiled anywhere yet: the iPhone part (`Whereabouts.swift`). The virtual iPhone on `main` does it (D-056). The Android part was built here.

**Tests.** Written before the code: `6bdda93` (server). `family.spec.ts`, `alarms.spec.ts` and `emergency_test.dart` came with their pages.

- Corrected afterwards, none lets more through than the criterion:
  - `alarm.test.ts`, AC-10, a captain who leaves: the ride that was left disappears from the captain's list as it always does, so the test compares all other rides and not that one. It looked at every ride before.
  - `alarm.test.ts`, without a sign-in: a real press instead of an empty one, because an empty one is refused for its form first.
  - `alarm.test.ts`, AC-6 about a follower who is away: the server now waits 15 seconds for the panels after a start, and a test before this one restarts it. The first correction let the bell come up to 23 seconds late; `spec-reviewer` saw that «not yet» then proved nothing. Both tests now begin after those 15 seconds, with the 8 seconds from before.
  - `alarms.spec.ts`, AC-5 to AC-8: the sound waits for a real press. For the browser every look of Playwright at the page is a press, so when one came before the panel had opened its sound, the sound was allowed and the bar that asks for a press was rightly gone. Seen in the full check, and three times out of three with `--trace on`.
  - `emergency_test.dart`, AC-7: «وصلنا أنك بخير» stands in the large card, without a full stop.
- **Tests that are on `main`, changed with the owner's approval on 2026-12-30 (D-040):** `frame.spec.ts` (the menu has «الطوارئ» and «الآن», so the lists of support and accountant are longer), `borders.spec.ts` and `prices.spec.ts` (the menu has an entry «الآن» too, so the choice «الآن» is looked for on the page itself), `entering.spec.ts` (the test of the 12 hours keeps the signs of life of the panel away, which are no use), `settings.test.ts` (one setting more, `policePhone`), `captain_test.dart` (withdrawing asks for a reason and ends on «تركت الرحلة» instead of the line «اعتذرت عن الرحلة.»). None lets more through.

**Reviews.** `/code-review` found ten things and `spec-reviewer` four more in the repairs; all were repaired with a test where one is possible, `/security-review` found nothing. The ones worth remembering:

- A press that waits on the phone names the car of the press by its plate, because another captain can have the ride when it arrives.
- Every press has a key of its own, also while the first one waits. With the key of the first, an alarm that was closed unseen swallows the second call for help.
- After a start, or when the database was out of reach, the server judges no follower for 15 seconds, because no panel could report while it was away.
- What a failed look at the page has to say stands below «أنا أتابعها». Above it, it pushed the button away from under the finger, and the press was lost. The full check found it: a test that clicked while the notice came in failed once.
- The panel names itself anew for every person who signs in, and its live connection says `byItself`, or a forgotten panel never signs out.

**Different from the drawing:**

- Words about the team fit women and men. The toast of a new duty does not say that the news arrived, because nobody is told before M1.6.
- The panel says more: nobody is on duty, no panel can hear, and who hears it now, below the map and the calls. On a phone the calls come before the map, and the hours of the week are a list. A closed alarm stays open on its page.
- Phones: the strip of an alarm is as wide as the screen and stands on every page; the button of the police stays at the foot; after «أنا بخير» was heard the card is calm and green, and what is true of the team stands below it; with large text the button of emergencies stands still in a corner. The captain's page after «وصلت» has the button too.
- Withdrawing: one press on a reason leaves the ride, as drawn. The sentence that the customer gets the next car at the same price is gone, as drawn.

**Known limits.** An app without permission for the place sends an alarm that waits only while it is in front, and on the iPhone it gets no extra time behind the dialler. A captain who is off work sees no place in the sheet before the press. Nobody is asked for permission to show notifications in the middle of an emergency. A panel that is asleep or signed out counts as closed, so it rings at everybody. After a start of the server, or when it could not reach the database for more than 8 seconds, a follower who is really gone is noticed up to 15 seconds later.

**Settings that are proposals and can be changed without code:** the owner writes `policePhone` on «الطوارئ» or «الإعدادات»; until then no phone has the button. `alarmEscalateSeconds` (60) and `alarmDays` were approved with the spec. The 15 seconds of an open panel and the 60 of a follower who is away stand in the code.

**Two sentences of the spec say more than what was approved** and are named to the owner in the pull request: the 15 seconds in which no follower is judged after the server was away (Emergency 5), and the calm page after «أنا بخير» was heard (Emergency 7).
