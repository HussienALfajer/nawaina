# S-009: A customer and a captain sign in with their number

- **Status:** merged
- **Milestone:** M1.1
- **Features:** F001
- **Rules:** INV-11, INV-12, D-047, D-050, D-052, D-053
- **Tier:** T0
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-008

## Result

A person opens the customer app, writes a number of any country, enters the code and gives a name. A known captain enters the captain app the same way. Both apps run on Android and on a virtual iPhone, and the connection check is gone.

## Acceptance criteria

- [x] AC-1: Given one number written with and without the zero, with +963, 00963 or 963, in Arabic digits and with spaces, app and server make the same clean number, from one shared file of at least 40 examples of 12 countries, wrong ones included. Before sending, the app shows it complete.
- [x] AC-2: Given a landline or a range that is not known, the app asks and does not block. Given too many digits or impossible first ones, it says what is wrong and sends nothing.
- [x] AC-3: Given the right code within 5 minutes, a new customer comes to «عرّفنا بنفسك» and an old one to the home page. Without consent the account is not made; with it, version and moment are kept.
- [x] AC-4: Given a wrong code, the boxes shake and the tries that are left are said. After 5, or 50 at the same moment, the code is dead and a new one is needed. A code never works for the other app or a second time.
- [x] AC-5: Given 5 messages to a number on one Syrian day, the sixth is not sent, and the next day it is. Five messages to one number stop no other. Given a shared limit is reached, a number without an account gets `too_many_messages`, one with an account still gets its code, and the server logs an error.
- [x] AC-6: Given an invented captain from `pnpm captain:add`, the captain app lets them in. An unknown number is told so before a message is sent.
- [x] AC-7: Given the same person signs in on a second phone, the first says so at its next request, shows the number field and keeps nothing personal. The other app of the same person stays signed in.
- [x] AC-8: Given the app is closed, the phone restarted and the internet off, the person is still signed in. Android's backup holds nothing of either app.
- [x] AC-9: A server outside development refuses to start while codes are written to the terminal, and says why.
- [x] AC-10: Both apps pass their tests on an emulator at GitHub on every pull request that can reach them, and on a virtual iPhone after every merge (D-056; until 2026-12-27 on the pull request too).
- [x] AC-11: The connection check is gone: screen, request, table, texts and tests. The office system and the customer web version show the logo with «قريبًا», by day and night. `pnpm check`, `pnpm check:phone` and `/verify` prove the round trip with the sign-in instead.
- [x] AC-12: Entry, number, countries, code and about-you look and move like the drawing, by day and night, on 360 × 640 with the largest text, with an error, while loading and offline. The entrance takes 2300 ms and is skipped with "reduce motion".

## Out of scope

- Changing the number, the profile and the photo: S-013.
- The real channel for the code: Q-07. Deleting the account: M1.4.

## Notes

- Runs on the owner's computer: its proof is the look at a mobile screen.
- Before the first line: read the terms and the size of the library for numbers, and try the virtual iPhone at GitHub with today's apps, because the iPhone projects do not exist yet.
- Removing the acceptance tests of the connection check is approved with the spec.
- `motion` in `packages/brand/src/look.ts` gets the times that are missing there.
- The terms of libphonenumber are Apache 2.0, and its text is in `packages/mobile/licences`. The apps do not carry the library: `scripts/numbers.mjs` writes only the lengths, ranges and spacing of mobile numbers into one Dart file. The server checks again with its own small rules.
- The trial of the virtual iPhone took about 12 minutes at GitHub. There is no Docker on that computer, so PostgreSQL runs on it directly, and nothing of the sign-in needs PostGIS.
- The acceptance tests were committed before the code, as `0fbb18d`, and seen failing because the sign-in did not exist.
- **Acceptance tests corrected after that commit**, each in a commit of its own:
  - `codes.test.ts`: the rights of the server's role are read for single columns too. Stricter.
  - `tolerance_test.dart`: the generated client groups the requests as `phoneSignIn` and takes the token as a header. The same meaning.
  - `phone-sign-in.test.mjs`: the merged migrations are history, too. It named a folder that does not exist.
  - `sign_in_test.dart`: the colour of the paper is that of the drawing, and contrast is measured beside the text instead of on a letter. The second one lets slightly more through.
  - `soon.ts`: its title named what the other test wants gone.
  - `sign_in.dart`: the size of the text is read at the button. It had read it on the car, which does not grow.
  - `sign_in.dart` again, after the review: it pressed the line of the consent while the page was still moving, and missed it on the slow emulator of GitHub. It now waits, up to 20 seconds, until a text stands still and can be pressed. A text that stays covered fails; one that is covered only at first passes.
  - `sign_in.dart` a third time, after the first run that reached the tests on a virtual iPhone: AC-7 read the screen while the page of the person was still falling away, so their name was still there. It now gives that movement up to 5 seconds, and then nothing of the name may be left. A name that disappears within that time passes; one that stays fails as before.
- Open, cause unknown: in that same run (52016729044) the first request for a code in the customer app on the virtual iPhone ended in «تعذّر الوصول إلى نوينا». The later requests of the run and the captain app worked. `pnpm check:phone` now prints what became of every request when a flow fails, so the next time shows whether it reached the server. AC-10 holds only once both `iphone` jobs have passed.
  - `shared-place.test.mjs`: «قريبًا» also stands inside other sentences, so only a text that begins with it counts. My first version loosened the four other texts as well; the review saw it, and they are as strict as before.
  - `installed-apps.test.mjs`: Android gives the name of an empty field as its hint, seen in what `uiautomator` reads on the emulator. This lets slightly more through: any expected text may be a hint.
  - Tightened after the review: the first second of the Syrian day (`messages.test.ts`), 2300 ms for the way in, texts further down the page and the complete number of an unknown range (`sign_in_test.dart`), the exact greeting (`installed-apps.test.mjs`).
- **Four merged tests changed with the owner's approval of 2026-12-27:** `pieces_test.dart` reads the ground below the sky, `mobile-shared-place.test.mjs` no longer wants the slow limit that went with the connection check, `panel.spec.ts` accepts the line ends of the clipboard of Windows, `finding.spec.ts` waits for the page instead of a button, because «قريبًا» has none. The last one was seen only at GitHub, because the job had stopped at the formatting before.
- The owner decided on 2026-12-27: the sheet «ماذا نحفظ ولماذا» names the last name too and promises no deletion until M1.4; «اتصل بنا» stays in the texts of the captain app although no number is entered yet.
- Asking for a code again more than a minute after a lost answer is a new request with a new key, and may cost a second message. ADR-0005 wants one key for every retry; but the server would then repeat its old answer, and the person would wait for a message that nobody sends.
- Whoever lost the answer to «عرّفنا بنفسك» and corrects a word before trying again comes in with the first words. The profile of S-013 can change them.
- S-010 was merged first and had added the length of a code, its tries and the messages for a number, with their ranges and lines on the page of settings. They are used from there, and the migration of this slice became `0008`. Its own three shared limits have no line on the page; `pnpm setting` changes them.
- The ranges of the new settings and the three shared limits are proposed (**P**): 20 codes for one address in an hour, 50 messages to a country and 500 to Syria in a day.
- Written here and not in the drawing: the sentences for a code that is dead or too old, «احذف رقمًا واحدًا», «بلا تاريخ», «من هنا تطلب سيارتك قريبًا.», «هنا تصلك الطلبات قريبًا.» and «للتذاكر والحجوزات».
- **For the next slice.** A request of a customer or captain asks `PhoneSessions.use` who sends it. In the app `gate.dart` decides between the sign-in and `home.dart`, and every request goes through `api.dart`, which ends the session when the server says `signed_out`. `Intention` holds the key of one request until it is answered. The rest of the sky and the city is in `city.dart`.
- A proxy in front of the server must add the address of the caller, because one of the limits counts by it.
- Used by hand on 2026-12-27, in both apps on the emulator: a wrong code, the form sent without a line and again with it, a number that is no captain's, a second phone, a restart, day and night.
- Not tried: a real phone, the memory of keys on a real iPhone, a real message (Q-07), a virtual iPhone 360 wide, a screen reader.

### Evidence

"Server" is `apps/server/acceptance/phone`, against a real database. "App" is `packages/mobile/acceptance/sign_in_test.dart`, on 360 × 640. "Phone" is `packages/mobile/acceptance/sign_in.dart`, on an emulator and on a virtual iPhone against a real server. "Installed" is `acceptance/phone/installed-apps.test.mjs`, with the apps as they are delivered.

| Criterion | Where it is proved |
| --- | --- |
| AC-1, AC-2 | 53 examples in `packages/mobile/acceptance/phone-numbers.json`, read by `numbers_test.dart` and server `numbers.test.ts`; app |
| AC-3, AC-4 | Server `codes.test.ts`, also with 50 tries at the same moment; app; phone |
| AC-5 | Server `messages.test.ts`; app |
| AC-6 | Server `entering.test.ts`; app; phone |
| AC-7 | Server `entering.test.ts`; app; phone; installed |
| AC-8 | Phone; installed, closed and opened without internet, and with what Android backs up. The restart of the phone itself: by hand on 2026-12-27, both apps still signed in with no server to reach |
| AC-9 | Server `entering.test.ts` |
| AC-10 | `acceptance/phone-sign-in.test.mjs`; the job `phone` of the pull request and the job `iphone` on `main` |
| AC-11 | `acceptance/phone-sign-in.test.mjs`; `soon.spec.ts` of both web applications |
| AC-12 | App, with every state at the largest text; compared with the drawing by eye |
