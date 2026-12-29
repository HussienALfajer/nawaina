# S-015: The captain is led turn by turn, also without internet

- **Status:** merged
- **Milestone:** M1.1
- **Features:** F041
- **Rules:** CAP-23, RIDE-3, D-048, D-053, ADR-0004
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-014

## Result

After accepting, the captain sees the next turn, how far it is and which landmark stands there, first to the customer, then to the destination. When the internet fails, the way goes on.

## Acceptance criteria

- [x] AC-1: Given a recorded drive in Azaz, the next turn, its distance and the turn after it are right at every point, and the instruction changes before the junction, not behind it.
- [x] AC-2: Given an approved landmark within 30 m of a turn, it is named: «يمينًا، قرب مسجد قباء».
- [x] AC-3: Given a car 60 m beside the way, a new way is there within 3 seconds and the price does not change. Given the same without internet, the app leads back to the saved one and says so.
- [x] AC-4: Given a weak position in a narrow street, the car does not jump between two streets, and «إشارة الموقع ضعيفة» appears instead of a wrong turn.
- [x] AC-5: Given the app is closed and opened in the middle, it goes on from the present place, also without internet.
- [x] AC-6: Turns and distances change at once, without rolling digits. A drive of 20 minutes on an emulator loses no more than 1 frame in 100.
- [x] AC-7: «أظهر الطريق كله» and «اتبع سيارتي» work, and both survive a new way.
- [x] AC-8: Given a set of recorded sentences, they are spoken before and at the turn, once each, lower other sound and are silent in a call. Without a chosen voice the setting is not there and nothing speaks.
- [x] AC-9: The bar with the turn, the map by day and night and the three choices look like the drawing.

## Out of scope

- Traffic, closed roads reported by captains, voice commands.
- Choosing the voice: the owner (D-053). The slice is finished without it.

## Notes

- Built in the cloud; the walk is on the owner's phone (D-061). The drive of 20 minutes in AC-6 names an emulator: it runs on the owner's computer in the session of the walk, before the merge.
- No Google service, also not for the position on Android without checking what the library brings in.
- U-09 stays: 20 real routes have to be driven before the first real ride.
- The acceptance tests were committed first, as `4b434b4`.

### Progress

- `d3660d0` the request of the server, `cd5425e` and `3c1ce9f` the app, `dd6c22e` the buttons on the side of the drawing, `5697954` and the commit after it what three reviews found.

### What the next session should know

- **Corrected acceptance tests of this slice**, all after `4b434b4`.
  - Two turns with the same words are told apart by their metres, and the second of two turns 5 m apart counts when it was shown before the first is passed: *lets nothing more through*; the first version called a right bar wrong.
  - The test in which no answer comes ends the open question at its end, and AC-9 also checks that nothing covers the bar: *stricter*.
  - The request stands at `captain/way` and not below a ride, because the tests of S-014 count every request to `captain/rides/{id}/…` as a step of the captain. With an unknown token it answers 404, as every request of a ride does.
  - Added after the reviews: turning around without internet, no question for a way while a step still waits on the phone, a second new way without a call back to the first, and a new way that begins with two close turns.
- **Who does what.** `Way` measures a line and its turns, `Guide` follows it with every place and knows neither page nor network, `Leading` decides what the bar says and when to ask for a new way, `WayTalk` decides what is spoken. A recorded drive tests all of them (`azaz-drive.mjs` makes it).
- **A new way is never asked for while steps wait on the phone.** The server would still lead to the customer who already sits in the car.
- **The voice.** `chosenVoice` in `way_voice.dart` is null. When the owner has chosen: put the recordings below `packages/mobile/voices/`, name the folder in `pubspec.yaml` and the parts in `chosenVoice`; the setting, the button on the map and the page appear by themselves. The names of the parts stand at `WayVoice.parts`. On the iPhone it speaks while the app is open, which it is during a drive; nothing was added for speaking behind another app.
- **Measuring frames.** The clock is the display's own (`dumpsys SurfaceFlinger --latency`), not Flutter's. Only an emulator with the graphics card and enough memory measures the app and not itself: `-gpu host -memory 4096`, and the app built with `--profile`. Start it afresh for the measurement: after an hour of other work it showed half the frames, whatever the app. One minute tells beforehand whether the long run is worth it.
- **What did not work.** Moving the car as a point of the map, sixty times a second: 4 to 7 frames in 100 were lost. On the street the car now stands on the screen and the city goes past it.
- **Different from the drawing:** «يمينًا، قرب …» instead of «إلى اليمين», as AC-2 says it; at a roundabout the arrow leaves where the exit is, and not always to the right; the bar has a thin edge by night. Texts that the drawing does not have: «نبحث عنه من مكانك», «ارجع إلى الطريق المحفوظ», «استدر للخلف» without internet, «اتبع الخط على الخريطة», «على يمينك» and «على يسارك» for a place beside the street.
- **Numbers of ours, not decided by the owner:** «الآن» from 45 m on, a place counts as weak above 30 m or after 5 seconds without one, and after a refusal the phone asks again after 20 seconds.

### Evidence

"App" is `packages/mobile/acceptance/navigation_test.dart`, "voice" is `navigation_voice_test.dart`, both with the recorded drive and an invented server; "server" is `apps/server/acceptance/rides/navigation.test.ts` with the real streets of Azaz; "emulator" is `pnpm try lead` on Android 13 with the real server.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 | App, second by second; `guide_test.dart` for turns close together; emulator |
| AC-2 | App |
| AC-3 | App: beside the way, back along it, without internet, an answer after 5 seconds and one that never comes; server: the price stays; emulator |
| AC-4 | App |
| AC-5 | App |
| AC-6 | App. Emulator, 20 minutes on 2026-12-29: 71,680 frames shown and 52 lost, 0.07 of 100, never more than 3 in a row. A run before it lost 41 of 100 on an emulator that had been on for over an hour; an earlier build, which had lost 0.65 before, lost 46 on it too, so the emulator was started afresh |
| AC-7 | App; emulator |
| AC-8 | Voice for what is said and when, and that nothing is there without a voice. With test tones on the emulator: Android was asked to lower other sound and given it back after the sentence; nothing was spoken while a call rang or was on, and a call that came ended the sentence |
| AC-9 | App: readable, covered by nothing; pictures by day and night, on 360 × 640 and with the largest text beside the drawing; the `critic` agent |

Not proved: a real phone and its walk (D-061), sunlight, the voice on an iPhone, which was built but not heard, and real streets (U-09).
