# S-017: A captain applies from the phone and follows the answer

- **Status:** ready
- **Milestone:** M1.2
- **Features:** F037
- **Rules:** CAP-1, CAP-4, CAP-7, CAP-8, CAP-23, INV-10, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.2](../specs/M1.2-captains-join.md), sentences 4, 5, 7, 11 and 12 of what the tests prove
- **Depends on:** S-016

## Result

Fadi enters his number, photographs his papers at home, reads what is missing and when to come, and starts to work the moment he is activated.

## Acceptance criteria

- [ ] AC-1: Given a number without a captain, the code leads to «انضم إلى نوينا»; before «ابدأ الطلب» nothing about the person is stored, and starting stores the consent with its version. While `joiningOpen` is off, nobody can start. A captain's number leads to work as before.
- [ ] AC-2: Given an applicant's session, every request of a captain and every application of somebody else is refused, and no answer to a phone ever holds a picture of a paper.
- [ ] AC-3: Given «أوراقك», the button always leads to the next missing paper by name, first to one that did not arrive; a paper with two sides asks for both.
- [ ] AC-4: Given no internet after the fourth of nine papers, the rest is photographed, kept and sent by itself later, also when the app was closed in between. Nine papers arrive, none twice, and none stays on the phone. A side that was taken again arrives as the newer one.
- [ ] AC-5: Given a camera that is not allowed, the page leads to the phone's settings and offers «من صوري».
- [ ] AC-6: Given «لا، أحضرها معي إلى المقابلة», the application can be sent, and the page of the interview reminds of that paper.
- [ ] AC-7: Given a paper that was sent back, the applicant reads the reason and sends that one alone.
- [ ] AC-8: Given an interview, day, hour, place and note are shown; a change by the office appears without a new sign-in.
- [ ] AC-9: Given an activation while the app is open, the welcome appears without a new code, and «ابدأ العمل» works.
- [ ] AC-10: Given «احذف الطلب» or «اسحب الطلب», pictures, names, plate and number are gone from the database in that moment, and the same number can begin again. A draft without a change is erased the same way after 30 days.
- [ ] AC-11: Given a withdrawal and an activation at the same moment, exactly one of them happens, and pictures that still wait on the phone are deleted.
- [ ] AC-12: Given a car that another captain is at work with, «سيارتك في العمل الآن» appears instead of a general error.
- [ ] AC-13: Every screen looks and moves like the drawing, by day and night, on 360 × 640 with the largest text and with "reduce motion".

## Out of scope

- Warnings, new papers, another car, suspension: S-018.

## Notes

- First the camera: a build with the package `camera` and one picture, before the rest rests on it. The spec says what was tried and what happens if it fails.
- With a walk on the owner's phone (D-061): the camera with a real paper, a lost connection in the middle, «من صوري», and the app closed and opened again. Invented papers only.
- The virtual iPhone has no camera: there the flow uses «من صوري». The sentences why the app asks come with this slice (backlog, 2026-12-28).
