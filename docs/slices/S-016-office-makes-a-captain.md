# S-016: The office makes a captain out of an applicant, and the owner decides who may

- **Status:** merged
- **Milestone:** M1.2
- **Features:** F037, F073, F082
- **Rules:** CAP-1, CAP-2, CAP-4, CAP-7, CAP-8, CAP-9, INV-9, INV-10, INV-12, D-049
- **Tier:** T0
- **Spec:** [M1.2](../specs/M1.2-captains-join.md), sentences 1 to 3, 5 to 10, 18 and 19 of what the tests prove
- **Depends on:** none

## Result

The owner invites a reviewer from the panel, chooses what they may do, gives them a new phone and stops them, without a developer. Somebody comes to the office with their papers. A reviewer opens an application, photographs and checks the papers, sets the interview, checks face and car, and activates. The new captain signs in to the app that exists today and works.

## Acceptance criteria

- [x] AC-1: Given an office application with a yellow taxi of another owner, the page asks for 9 papers; for a private car in the person's own name for 8, the permit among them. It opens only with the code that reached that phone and with the consent; a captain's number is refused. _Evidence:_ `acceptance/captains/opening.test.ts`; in the panel `apps/admin/acceptance/captains.spec.ts`.
- [x] AC-2: Given a signed-in person without `reviewCaptains`, every request for an application or a paper is refused and logged, also when sent directly. The accountant and support still see the list of captains. _Evidence:_ `opening.test.ts`: every address, for three roles, with the line of the refusal.
- [x] AC-3: Given a paper that is opened, one line with who and when is in the log before the picture arrives; when that line cannot be written, no picture arrives. _Evidence:_ `papers.test.ts`, also with a log that cannot be written.
- [x] AC-4: Given the rows of the database alone, no picture can be read, and a picture moved to another row cannot be opened. A picture sent with a place inside it is stored without it. A text file that calls itself a picture is refused. _Evidence:_ `papers.test.ts`: rows alone, a moved row, a place inside, a text file.
- [x] AC-5: Given a criminal record without a consent, the database refuses its picture. Given the person refuses, «قرأتها وأعدتها إليه» with a valid date is enough for the activation, and no picture exists. _Evidence:_ `papers.test.ts`, `activation.test.ts`.
- [x] AC-6: Given today, a criminal record of exactly 3 months and a licence that ends today are accepted; one day older and one that ended yesterday are refused, also shortly before and after midnight in Syria. _Evidence:_ `dates.test.ts`.
- [x] AC-7: Given one missing step out of papers, face, car or agreement, or a paper that ended after it was accepted, activation is refused by the page, by the server and by the database. _Evidence:_ `activation.test.ts`: seven missing steps, by the server and by hand in the database, and a paper that ended; the page in `captains.spec.ts`.
- [x] AC-8: Given «فعّل» and «ارفض» at the same moment, one wins and the other reads that something changed. 50 times «فعّل» make one captain. _Evidence:_ `activation.test.ts`; what the loser reads in `apps/admin/test/captains.spec.ts`.
- [x] AC-9: Given an activation or a rejection, the picture of the criminal record is gone in the same transaction, and who saw it, when, and its date remain. _Evidence:_ `activation.test.ts`, also when the line of the log fails.
- [x] AC-10: Given a rejected application, its other papers are gone after 30 days, also when the server stood still on that day; a new application before that takes over the accepted papers except car photos and criminal record. _Evidence:_ `erasing.test.ts`, and the hourly run in `apps/server/test/captains.test.ts`.
- [x] AC-11: Given a plate and type that another captain has, the reviewer reads that captain's name. A correction of the plate erases the papers of the car. When both start work at the same moment, one is at work and the other gets `car_busy`; after the first one leaves, the second can start. _Evidence:_ `same-car.test.ts`, `erasing.test.ts`, `captains.spec.ts`.
- [x] AC-12: Given «احذفه بطلب منه» or 90 days without anything happening, pictures, names, plate and number are gone, and the log still says who erased it. _Evidence:_ `erasing.test.ts`, also for somebody who had applied before.
- [x] AC-13: Given a paper that got a new picture after the reviewer opened it, accepting the old view is refused. _Evidence:_ `papers.test.ts`, `captains.spec.ts`, and for sending back `apps/admin/test/captains.spec.ts`.
- [x] AC-14: Given the panel offline, papers do not open and no decision is saved or queued. Every page of the drawing for applications, all captains and one captain is there by day and night, on 1366 and 390 points, empty, loading and with an error. _Evidence:_ `captains.spec.ts`, `apps/admin/test/captains.spec.ts`; every page looked at beside the drawing.

The team:

- [x] AC-15: Given an invitation, the link is shown once, works once and within 24 hours, and the invited person enters with password and changing code. An e-mail that exists already is refused with a sentence. _Evidence:_ `team.test.ts`, `team.spec.ts`.
- [x] AC-16: Given a new role or a switched permission, the next request of that person follows it, without a new sign-in, and pages they lost disappear. Reviewing captains cannot be on for a role that may not see them. _Evidence:_ `team.test.ts`, `team.spec.ts`; an open application in `apps/admin/test/captains.spec.ts`.
- [x] AC-17: Given «أوقفه», every session and open link of that person ends in that moment, and the right password gets the same message as a wrong one. «أعده» lets them in again. _Evidence:_ `team.test.ts`, `team.spec.ts`.
- [x] AC-18: Given «غيّر هاتفه», the sessions end, and only the new link opens the account. _Evidence:_ `team.test.ts`.
- [x] AC-19: Given anybody but the owner, every request of the team is refused and logged, also for their own account. _Evidence:_ `team.test.ts`.
- [x] AC-20: Given a direct request, also by the owner, that opens prices, borders, settings, the log or the permissions to another role, or takes one from the owner, or stops the owner, the server and the database refuse it. _Evidence:_ `team.test.ts`, by request and by hand in the database.
- [x] AC-21: Given any of these changes, the log says who, whom, what before and what after, without the e-mail. _Evidence:_ `team.test.ts`.
- [x] AC-22: Given two changes of the same permission at the same moment, one counts, and the other person reads that something changed and sees the new table. _Evidence:_ `team.test.ts`, `team.spec.ts`.
- [x] AC-23: The page looks like the drawing by day and night, on 1366 and 390 points, with a long name, empty of invited people, loading, with an error and offline. _Evidence:_ `team.spec.ts`, loading in `apps/admin/test/captains.spec.ts`; looked at beside the drawing.

## Out of scope

- The phone's side of applying: S-017. Tabs «موقوفون», «وثائق تنتهي», «طلبات تغيير» and the button «أوقفه»: S-018, and they are not shown before.
- A second owner. Rows of permissions for things that do not exist yet: each milestone adds its own.

## Notes

- The largest slice of the milestone, so it is built and committed in parts that work: the team first, then application and papers, then interview and activation. If one session is not enough, it stops after a part that works and says so here.
- `captain:add` stays for development. `pnpm play` gets an invented applicant.
- The drafts of the consent for the criminal record and of the car owner's consent go to the owner with the report, for the lawyer.

- The acceptance tests were written first and committed in `cf7742f`: 43 for the server failed with `not_found`, 16 for the panel because the pages did not exist.

### Plan

- **Data.** `0011_team_and_captains.sql`: `staff.stopped_at` and `role_permissions` (a row for each switchable permission and role, so that the database itself refuses the fixed ones); `applications`, `documents`, `document_pictures`, `consents` for an application, the car in `captain_work`. The database holds what must never happen: activation without everything (trigger), a picture of a criminal record without a consent (trigger), two at work with one car (partial unique index), a stopped person with a session (trigger).
- **Order.** Team (server, page), then applications and papers, then interview and activation, then the pages of the captains.
- **What could go wrong.** Personal data that stays after an erasure: requests of the panel are saved for INV-11, so those of an application keep only a keyed hash of what was asked and no answer, and the log holds IDs. A picture that leaves without a line in the log: the line is committed first. Two decisions at once: every change locks the row of the application first and names its version.
- **Compared.** Pictures in files or in the database: the database, because one transaction erases or moves them (spec). Defaults of permissions in the code with only the differences in the table, or every row in the table: every row, because only then can the database refuse «reviews but may not see».
- **Undo.** The migration only adds, so the server before it runs on with it. Nothing of S-009 to S-014 changes but the list of codes that are sent.

### For the next session

- **Tests of this slice that were corrected before the merge** (D-040). None lets more through. Four `toThrow()` became `toThrow('transition_refused')`, because a check of the table refused as well and hid the trigger. AC-7 got two cases, face alone and car alone: the older ones also lacked the agreement. The invented plate got letters, because six digits alone stand somewhere in an encrypted picture by chance, and a test failed on it; the same-car test now moves the spaces inside it, so that spelling is proved as strictly as before. AC-15 of the panel looks for the row «أنت», because other tests of the same worker make owners with the same name. AC-14 of the panel waits for the held answer before it lets the next one through.
- **Two things the reviews added, both from rules that stand.** Sending back the identity card takes the tick «قابلته» away, because the face was matched with that card (CAP-2). «احذفه بطلب منه» also erases the earlier rejected applications of the same number, because the sheet promises that all of the person's papers and data go now (INV-12). The words of these two sentences are unchanged. What the spec did get: the purpose of a code, one sentence under «Same car», and the codes `email_taken` and `permission_changed`. The owner reads of both in the report.
- **Tests that had merged, changed with the owner's agreement of 2026-12-29:** `frame.spec.ts`, `rides.spec.ts` and `states.spec.ts` in the panel. Support, accountant and reviewer now have the page «الكباتن»; what they must not see is still tested.
- **The page of the pictures made them 2000 points long, the server takes 1600.** Every acceptance test passed, because its picture has eight points. `apps/admin/test/captains.spec.ts` sends one of 12 million.
- **The browser tests use `apps/admin/dist` and `apps/server/dist`.** After a change build both, or they test the old code. Run the whole folder once before the end: tests failed only beside others.
- **A sheet that was opened again in the moment it closed shut by itself.** It was so on `main` too and made AC-9 of `frame.spec.ts` fail now and then. `Sheet` now says at once that it closes.
- **Left for S-017:** sessions of applicants, `joiningOpen` and `officeHours`. The panel already says «كتبنا له» and «أرسل الموعد», which becomes true when the phone shows it.
- **Left for S-018:** «أوقفه» for a captain, the three other tabs, change of car.
- The drawing has no field for the colour of a private car in the office form, and the ride needs it: the form has one. `officeAddress` is changed by `pnpm setting` alone, and `ADMIN_URL` is now needed by the running server, for the link of an invitation.
