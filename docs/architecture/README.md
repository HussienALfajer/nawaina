# Architecture

Nothing is built yet, so this folder holds decisions and the qualities the system must have. It does not describe folders or modules: once code exists, the code shows that.

## What the system must guarantee

| Quality | Measure | From |
| --- | --- | --- |
| No double sale | A thousand simultaneous attempts on one seat produce one sale, whatever mix of app, counter, phone and offline upload | INV-1, COACH-1 |
| Provable money | Every balance equals the sum of its ledger lines at any moment | INV-4, MON-14 |
| Safe repetition | Sending any write request twice has the effect of sending it once | INV-11, MON-13 |
| Weak network | Every screen has a defined state for slow, lost and restored connections; nothing the user typed is lost | F019 |
| Privacy | Personal documents are encrypted, reachable only by role, logged on every view, and never in logs or test data | INV-10, INV-12, LAW-7 |
| Company separation | No request can return another company's data, enforced below the screens | CO-2 |
| Time | Stored in UTC, shown and reasoned about in Syrian time. Business days and deadlines use the server's clock | CAP-13, COACH-2 |
| Recovery | A backup that has been restored in a test, not only taken | Phase 1 gate |

## Decisions

See [adr/](adr/README.md).
