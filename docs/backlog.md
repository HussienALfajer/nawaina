# Backlog

Work noticed while doing something else: one line, with where it was seen and why it matters. Not a place for decisions (see [open-questions.md](open-questions.md)) or features (see [features.md](product/features.md)). Remove a line when it is done or no longer true.

| Noticed | What | Why it matters |
| --- | --- | --- |
| 2026-12-24, while discussing shipping | [Postal Law 38 of 2017](https://sytpra.gov.sy/public/uploads/files/%D8%A7%D9%84%D8%A7%D8%B7%D8%A7%D8%B1%20%D8%A7%D9%84%D9%82%D8%A7%D9%86%D9%88%D9%86%D9%8A/kanon38.pdf) is missing from `docs/domain/compliance.md`. A lawyer should say whether a taxi or a coach may carry parcels for Nawaina | F096, F112 and F122 are approved, and article 41 punishes postal services without a licence with prison. Ask before any of the three is specified |
| 2026-12-24, M0.2 spec | Remove the connection check (screen, request and table) in the first slice of M1.1 | It writes to the database without sign-in, so it must be gone before any server is reachable from outside |
| 2026-12-24, M0.2 spec | The check compares the API contract with the published one and refuses removed or renamed fields inside `/v1`. Due before the first store upload | ADR-0005 point 1. Without it an installed app can break while every test passes |
| 2026-12-24, M0.4 spec | The alert of the daily ledger check reaches a person, not only the server's log. Due before the first real top-up, when error tracking is chosen (Q-04) | MON-14 asks for an alert. A difference that nobody reads is found by a captain first |
| 2026-12-24, S-004 | The first feature that posts entries by hand takes the maker and the approver from signed-in sessions, never from the request. Due in the slice that adds it | The database refuses the same person twice, but cannot know whether a second one really agreed (MON-15) |
| 2026-12-24, S-005 | The first feature that claims seats takes the maker, holder and channel from the signed-in session and checks that the person may act on the claim. Due in M2.1 | The seat record believes its caller. It refuses a wrong transition, not a stranger |
| 2026-12-25, M0.3 spec | The first screen with settings or an account also gets the choice of light or dark and a line «حول التطبيق» with the licences of the font and the icons. Due before the first public release | CC BY 4.0 asks for the credit where people can find it. S-006 puts the text into the applications, but no screen leads there yet |
| 2026-12-25, analysis of the way of working | Before the first slice that stores a session on the phone, decide what Android's backup may copy | A backup is on unless an app says otherwise, and a restored session would sign in another phone |
