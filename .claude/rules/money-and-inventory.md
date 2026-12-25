---
paths:
  - "**/*{ledger,money,commission,balance,invoice,payment,tariff,till,refund}*/**"
  - "**/*{ledger,money,commission,balance,invoice,payment,tariff,till,refund}*.*"
  - "**/*{seat,booking,hold,inventory,departure,allotment,room}*/**"
  - "**/*{seat,booking,hold,inventory,departure,allotment,room}*.*"
  - "**/migrations/**"
  - "**/*.sql"
---

# Money, seats and data

Money and seats are tier T0, and so is a migration that touches them or real data. The rules are in `docs/domain/money.md`, `docs/domain/coach.md` and ADR-0002 and ADR-0003; read the one that applies before changing code here.

What goes wrong most easily:

- A check in the application is not protection: two requests pass it together. The constraint lives in the database, and a test sends the requests at the same moment.
- An expired hold is free from its expiry time, even if the clean-up job has not run. A declared payment never expires.
- A request can arrive twice, minutes apart. The second one returns the first result.
- Floating point sneaks in through JSON, percentages and averages. Multiply integers first, divide last, round once, in the direction MON-4 gives.
- A rate or cap that changes today does not touch yesterday's rides.
- "Today" for a cap or a deadline is the Syrian day by the server's clock.
- A merged migration is never edited, because it may already have run on real data. New columns must work while the old version of the app is still running.
