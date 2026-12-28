# S-015: The captain is led turn by turn, also without internet

- **Status:** building
- **Milestone:** M1.1
- **Features:** F041
- **Rules:** CAP-23, RIDE-3, D-048, D-053, ADR-0004
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-014

## Result

After accepting, the captain sees the next turn, how far it is and which landmark stands there, first to the customer, then to the destination. When the internet fails, the way goes on.

## Acceptance criteria

- [ ] AC-1: Given a recorded drive in Azaz, the next turn, its distance and the turn after it are right at every point, and the instruction changes before the junction, not behind it.
- [ ] AC-2: Given an approved landmark within 30 m of a turn, it is named: «يمينًا، قرب مسجد قباء».
- [ ] AC-3: Given a car 60 m beside the way, a new way is there within 3 seconds and the price does not change. Given the same without internet, the app leads back to the saved one and says so.
- [ ] AC-4: Given a weak position in a narrow street, the car does not jump between two streets, and «إشارة الموقع ضعيفة» appears instead of a wrong turn.
- [ ] AC-5: Given the app is closed and opened in the middle, it goes on from the present place, also without internet.
- [ ] AC-6: Turns and distances change at once, without rolling digits. A drive of 20 minutes on an emulator loses no more than 1 frame in 100.
- [ ] AC-7: «أظهر الطريق كله» and «اتبع سيارتي» work, and both survive a new way.
- [ ] AC-8: Given a set of recorded sentences, they are spoken before and at the turn, once each, lower other sound and are silent in a call. Without a chosen voice the setting is not there and nothing speaks.
- [ ] AC-9: The bar with the turn, the map by day and night and the three choices look like the drawing.

## Out of scope

- Traffic, closed roads reported by captains, voice commands.
- Choosing the voice: the owner (D-053). The slice is finished without it.

## Notes

- Built in the cloud; the walk is on the owner's phone (D-061). The drive of 20 minutes in AC-6 names an emulator: it runs on the owner's computer in the session of the walk, before the merge.
- No Google service, also not for the position on Android without checking what the library brings in.
- U-09 stays: 20 real routes have to be driven before the first real ride.
