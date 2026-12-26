# S-008: Only Nawaina's staff enter the admin panel

- **Status:** merged
- **Milestone:** M1.1
- **Features:** none complete (foundation for F077 and F082)
- **Rules:** INV-9, INV-11, D-049, D-054
- **Tier:** T0
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-007

## Result

The owner makes their account with one command, enters the panel with e-mail, password and the code of their phone, sees its frame with the menu and the log, and leaves. Anybody else stays outside, also when they talk to the server directly.

## Acceptance criteria

- [x] AC-1: Given `pnpm staff:add` with the role owner, it prints a link that works once and for 24 hours. Behind it the person chooses a password of at least 12 characters, connects an app for changing codes, proves it with one code and gets ten paper codes, shown once.
- [x] AC-2: Given the right password and code, the panel opens on the first page the role may see. Given a wrong e-mail, password or code, the same sentence appears each time with the tries that are left, after a comparable time. An e-mail that no account has counts down and waits exactly the same.
- [x] AC-3: Given 5 wrong tries, also 50 at the same moment, the e-mail waits 15 minutes, and the right data does not help before. A code used once is refused the second time within its 30 seconds. A paper code works once.
- [x] AC-4: Given a session without use for 12 hours, «تسجيل الخروج» or `pnpm staff:reset`, the next request gets `signed_out` and the panel shows the sign-in, then returns to the page that was open.
- [x] AC-5: Given a person of the support team who sends a request for an owner's permission directly, it is refused with `not_allowed` and nothing changes. The menu does not show them that page, and a role without any page reads so.
- [x] AC-6: Every sign-in, exit, new link and refusal of a permission leaves a line in the log with who and when. The database refuses the server's role to change, delete or empty it. The page «السجل» shows it to the owner only, newest first, filtered by person and kind.
- [x] AC-7: `pnpm setting` changes a setting only after e-mail, password and changing code of an owner, refuses a value outside its range, and the log names that person with old and new value.
- [x] AC-8: No password, code, secret or token is in a line of the server's log, in the database in readable form, or in the address of a page.
- [x] AC-9: The sign-in, the frame, the menu, the log and the three states loading, error and offline look and move like the drawing, by day and night, at 1366 wide and on a phone of 360, and work with the keyboard alone.
- [x] AC-10: Given `pnpm start` on a new copy, there is an invented owner to try it with, and the command says how to enter. A server that is not in development has no such person.

## Out of scope

- Inviting, stopping and changing roles from a screen: F082, M1.2.
- The pages behind the menu that are not built: they are not in the menu yet.
- The connection check stays for the other four applications until S-009.

## Notes

- The panel and the API have to answer from one address, so that the cookie can be `HttpOnly`, `Secure` and `SameSite=Strict`. In development Vite passes `/v1` on.
- The connection check of the panel goes away here, with its acceptance test: the owner approves that with the spec. The other applications keep theirs.
- The acceptance tests were committed before the code, as `9257fcc`. The 46 on the server, the 18 of the panel and the one of `pnpm start` failed because the commands and the pages did not exist.
- A correction of an acceptance test after that commit: `setting.test.ts` waited for a fresh changing code before every test, also before those that need none, and took 72 seconds. It now waits only where an owner with an unused code is needed.
- That correction let more through, which the spec review saw: the cases with a value outside its range came after a test that locks their owner out, so the command would have refused them anyway. Each of them has an owner of its own again, as in the first version. Proved by letting the command and the database accept such values: three cases fail.
- Tightened after the review: `entering.spec.ts` for AC-4 compared only the path of the page, and there is one page. It now also wants its filter back. Proved by forgetting the address on purpose.
- **For the next slice.** A new request for the staff names its permission in `apps/server/src/staff/roles.ts` and asks for it with the gate (`gate.ts`); a new page of the panel is one entry in `apps/admin/src/pages.ts`. A sensitive action writes its line with `audit-log.ts` in the same transaction as the change.
- A server that is not in development needs its own `SECRETS_KEY` and refuses the one of `.env.example`. Whoever loses it loses every connected phone: everybody gets a new link.
- What was drawn is in the approved drawing. Not in it, and built from its pieces: the page behind the link (password, phone, paper codes), «تسجيل الخروج» in the menu, the field for a paper code and the sentence for a link that no longer works.
- The ranges of the three settings are proposed (**P**), because the spec gives only where they start: `staffTries` 3 to 10, `staffWaitMinutes` 5 to 1440, `staffIdleHours` 1 to 72.
- Removed with the connection check of the panel: `apps/admin/acceptance/connection-check.spec.ts`, `look.spec.ts` and `environment.ts`. What they tested of the shared parts is in `apps/customer-web/test/connection-check.spec.ts` until S-009.
- Failed on the way: `move()` read `.64s` as 0.64 ms, because the build shortens `0.64s`; `useBusy` exists because a double press sent two sign-ins and used up the code of the first.
- Found by the security review and fixed before the merge (`a93059e`): a code of six letters outside ASCII ended in an error only when the password was right. What runs after the password is right must never end differently from a refusal; `apps/server/test/staff.test.ts` holds that. The tests of the server run what was built, so build it before running one alone.
- Opening an account keeps its key when only the code of the phone changed. Otherwise an owner whose answer was lost never saw that paper codes exist.
- The first full check failed on time, not on a result: every command of `package.json` built the server again, five times in one test, while the other parts of the check used all processors. Inside a check they now use what it built, and a test of the server has 90 seconds instead of 30, because it may wait 30 for a new code.
- After the merge the owner asked for two clear buttons under the paper codes: copy, and download as a file. The file does not name the person, so that whoever finds it does not know whose codes they are.
- Not tried: Safari, a real phone, a screen reader, and a server with a real address and HTTPS.

### Evidence

"Server" is `apps/server/acceptance/staff`, "panel" is `apps/admin/acceptance`, run in a browser against a real server and database.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 | Server `link.test.ts`, also with twenty uses at the same moment; panel `entering.spec.ts` |
| AC-2, AC-3 | Server `sign-in.test.ts`, also with 50 tries and 20 uses of one code at the same moment; panel `entering.spec.ts` |
| AC-4 | Server `session.test.ts`; panel `entering.spec.ts` |
| AC-5 | Server `session.test.ts` with all four other roles; panel `frame.spec.ts` |
| AC-6 | Server `log.test.ts`, with the database role of the server; panel `frame.spec.ts` |
| AC-7 | Server `setting.test.ts` |
| AC-8 | Server `secrets.test.ts`; the address in panel `entering.spec.ts` |
| AC-9 | Panel `frame.spec.ts`; compared with the drawing by eye, the movements filmed slowly |
| AC-10 | `acceptance/staff-start.test.mjs`; server `secrets.test.ts` |
