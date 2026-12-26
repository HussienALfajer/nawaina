# S-009: A customer and a captain sign in with their number

- **Status:** building
- **Milestone:** M1.1
- **Features:** F001
- **Rules:** INV-11, INV-12, D-047, D-050, D-052, D-053
- **Tier:** T0
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-008

## Result

A person opens the customer app, writes a number of any country, enters the code and gives a name. A known captain enters the captain app the same way. Both apps run on Android and on a virtual iPhone, and the connection check is gone.

## Acceptance criteria

- [ ] AC-1: Given one number written with and without the zero, with +963, 00963 or 963, in Arabic digits and with spaces, app and server make the same clean number, from one shared file of at least 40 examples of 12 countries, wrong ones included. Before sending, the app shows it complete.
- [ ] AC-2: Given a landline or a range that is not known, the app asks and does not block. Given too many digits or impossible first ones, it says what is wrong and sends nothing.
- [ ] AC-3: Given the right code within 5 minutes, a new customer comes to «عرّفنا بنفسك» and an old one to the home page. Without consent the account is not made; with it, version and moment are kept.
- [ ] AC-4: Given a wrong code, the boxes shake and the tries that are left are said. After 5, or 50 at the same moment, the code is dead and a new one is needed. A code never works for the other app or a second time.
- [ ] AC-5: Given 5 messages to a number on one Syrian day, the sixth is not sent, and the next day it is. Five messages to one number stop no other. Given a shared limit is reached, a number without an account gets `too_many_messages`, one with an account still gets its code, and the server logs an error.
- [ ] AC-6: Given an invented captain from `pnpm captain:add`, the captain app lets them in. An unknown number is told so before a message is sent.
- [ ] AC-7: Given the same person signs in on a second phone, the first says so at its next request, shows the number field and keeps nothing personal. The other app of the same person stays signed in.
- [ ] AC-8: Given the app is closed, the phone restarted and the internet off, the person is still signed in. Android's backup holds nothing of either app.
- [ ] AC-9: A server outside development refuses to start while codes are written to the terminal, and says why.
- [ ] AC-10: Both apps pass their tests on an emulator and on a virtual iPhone at GitHub, on every pull request that can reach them.
- [ ] AC-11: The connection check is gone: screen, request, table, texts and tests. The office system and the customer web version show the logo with «قريبًا», by day and night. `pnpm check`, `pnpm check:phone` and `/verify` prove the round trip with the sign-in instead.
- [ ] AC-12: Entry, number, countries, code and about-you look and move like the drawing, by day and night, on 360 × 640 with the largest text, with an error, while loading and offline. The entrance takes 2300 ms and is skipped with "reduce motion".

## Out of scope

- Changing the number, the profile and the photo: S-013.
- The real channel for the code: Q-07. Deleting the account: M1.4.

## Notes

- Runs on the owner's computer: its proof is the look at a mobile screen.
- Before the first line: read the terms and the size of the library for numbers, and try the virtual iPhone at GitHub with today's apps, because the iPhone projects do not exist yet.
- Removing the acceptance tests of the connection check is approved with the spec.
- `motion` in `packages/brand/src/look.ts` gets the times that are missing there.
