# ADR-0002: One inventory record, protected by the database

**Status:** Accepted in principle by D-004 and D-005 (F050). The offline part is a proposal to try with one company first.

## Context

The same coach seat is sold in the app, at the counter, by phone and, during an internet cut, from a disconnected device. Travel trips have the same problem with seats, beds and visas. Double selling does not come from two app users; it comes from two stocks that are synchronised.

## Decision

1. Each sellable place has one record on the server. All channels claim it there.
2. The database refuses a second active claim on the same departure, seat and segment. Application checks exist for good messages, not for safety.
3. A claim carries its state, channel, owner and expiry. An expired hold counts as free from its expiry time, even if no job has cleaned it up yet.
4. Segments are stored from the first version although whole lines are sold (COACH-14).
5. A booking that needs several places, or several stocks, takes them in one transaction, always in the same order, or takes none.
6. Offline devices sell only from places assigned to them beforehand. That assignment is itself a claim on the server, so nobody else can sell them (COACH-20 to COACH-24). It ends when the device has reported back, not when a timer runs out.

## Alternatives

| Alternative | Why not |
| --- | --- |
| Synchronise the office's stock with the app's stock | It is the cause of the problem |
| A lock in memory or in a cache | Lost on restart, and nothing stops code that forgets to take it |
| Offline devices sell anything and conflicts are resolved later | The conflict is resolved by a passenger standing beside an occupied seat |

## Consequences

- The proof is a test: many simultaneous claims through every channel, with exactly one winner. It exists before the first screen (M0.4).
- Holding many seats for offline devices hides them from the app. The number per device is a setting the company sees. A device that never reconnects keeps its seats until a manager frees them: an empty seat is cheaper than two people with the same ticket.
- Companies with their own software (level 3) are the owner of the record; Nawaina claims the seat there at the moment of the tap, or stays on level 1.
