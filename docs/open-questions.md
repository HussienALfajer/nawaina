# Open questions

What nobody has decided or verified yet. When one is answered, use the `record-decision` skill: it moves the answer to [decisions.md](decisions.md), updates the rules that depended on it and marks the row here as closed with the decision's ID. IDs are never reused.

If work reaches an open question, do not guess. Build what does not depend on it, keep the value a setting, and ask the owner once with a recommendation.

## For the owner

| ID | Question | Recommendation | Needed before |
| --- | --- | --- | --- |
| Q-01 | Which technology stack? | **Closed** by D-008 on 2026-12-24 | — |
| Q-02 | Is the build order in [roadmap.md](roadmap.md) right? | **Closed** by D-009 on 2026-12-24 | — |
| Q-03 | Where does the repository live? | **Closed** by D-010 on 2026-12-24 | — |
| Q-04 | Where are the servers? | Decide after L-05. Until then use invented data only | Any real person's data |
| Q-05 | What commission do captains pay? | **Closed** by D-067 on 2026-12-29: free at first, then 10% with caps | — |
| Q-06 | What commission do companies pay? | The table in [companies.md](domain/companies.md), tested with three companies | Phase 2, invoices |
| Q-07 | How does a customer receive the sign-in code? | Compare SMS prices and WhatsApp's official channel for Syrian and Turkish numbers. Avoid unofficial WhatsApp libraries: the number can be banned | Phase 1, sign-in |
| Q-08 | Which legal entity publishes the apps, in which country, and what do iPhone users in Syria get? | A company in a country both stores support, plus a web version and an Android file for direct download | Public launch |
| Q-09 | Who checks the trademark and registers the domain and accounts for the name? | Do it before any design or printing. On 2026-12-24 nawaina.com, .net, .app and the Telegram name were free; nothing is reserved and no trademark register was checked. The app identifiers `com.nawaina.*` become permanent with the first store upload, so own the domain by then | Brand work |
| Q-10 | Who answers emergencies around the clock (F010) and phone orders (F015)? | Name the people and hours before the first captain works. The emergency button must not appear without someone behind it. What happens when nobody answers is **closed** by D-076 on 2026-12-30 | Phase 1, before the test rides (D-039) |
| Q-11 | What are the taxi tariff values: opening amount, per km inside and outside the city, per minute, minimum, the price of a minute of waiting, the prices between Azaz and Aleppo and per further km there, and the penalty on that road? Free waiting is **closed** by D-088: 5 minutes | Collect real fares in Azaz first (U-02) | Phase 1, tariff |
| Q-12 | Cancellation: how long is it free, how much is the penalty, does it also apply when the customer does not come, and who receives it? | **Closed** by D-087 and D-089 on 2027-01-01: 2 minutes, the opening amount of the tariff, yes, the captain who was let down | — |
| Q-13 | Cash to the captain and payment to the company are approved (F012, F025, F033). Should Nawaina ever receive customers' money itself, for example with electronic payment (F091)? | No, unless the lawyer confirms the licence (L-04) | Phase 4, payments |
| Q-14 | Should any creative feature be built earlier than phase 5? | Consider the short list at the end of [roadmap.md](roadmap.md) when phase 1 is under way | Nothing; may wait |
| Q-15 | Which digits do the screens show: 123 or ١٢٣? | **Closed** by D-016 on 2026-12-24 | — |
| Q-16 | What do the screens look like? | **Closed** by D-022 on 2026-12-25. The colours, the symbol and the typeface were D-015, D-017 and D-018 | — |
| Q-17 | The customer pays less than the price, or nothing: who pays the captain's cover (F105)? | Nawaina, with a monthly limit per captain. The commission is **closed** by D-070 on 2026-12-29: taken on the price, given back once the team has confirmed it | Phase 4, F105 |
| Q-18 | What happens to commission when a booking is refunded? | The rule in CO-26 | Phase 2, invoices |
| Q-19 | Deleting an account (F018): what blocks it, what is erased, what stays without a name, and how long is each kind of data kept? | **Closed** by D-079 and D-077 on 2026-12-30, together with D-066. L-09 may still change a period. Bookings (phase 2) block a deletion as a ride does | — |
| Q-20 | Do offers to a captain stop by themselves when the licence or insurance expires? Only a warning is approved (F073) | **Closed** by D-063 on 2026-12-29: no, a reviewer decides after the reminders | — |
| Q-21 | How does a captain reach a customer who ordered by phone and has no app? | **Closed** by D-092 on 2027-01-01: through the phone agent. Customers with the app were D-052 and D-077 | — |
| Q-22 | May someone who drives another person's car join as a captain? D-002 speaks of owners | **Closed** by D-062 on 2026-12-29: yes, with the owner's written agreement | — |
| Q-23 | Who confirms that a top-up agent handed over the cash, and does one person suffice? | **Closed** by D-069 on 2026-12-29: the employee who receives it and the agent | — |
| Q-24 | Are the map components of [ADR-0004](architecture/adr/0004-maps.md) accepted? | **Closed** by D-048 on 2026-12-26. Driving 20 real routes (U-09) still comes before the first real ride | — |
| Q-25 | Signing in: how long does a code live, how many wrong tries, how many messages, and what happens on a new or a lost phone? | **Closed** by D-055 on 2026-12-26: 5 minutes, 5 tries, 5 messages per number and day as settings; a new phone ends the old session. That support ends the session of a lost phone comes with M1.4 | — |
| Q-26 | How do Nawaina's own staff sign in, and who may give a permission? | **Closed** by D-049 on 2026-12-26 | — |
| Q-27 | How many wrong start codes may a captain enter (RIDE-21)? | **Closed** by D-053 on 2026-12-26: five, then the customer sees a new code | — |
| Q-28 | A captain typed a wrong start code without internet, and the end of the ride arrives together with it. Does the customer still pay after «لا، لست معه»? | **Closed** by D-057 on 2026-12-27: the ride stays as it ended, with a mark for the staff | — |
| Q-29 | On the road to Aleppo, where has somebody "left Azaz" whose ride begins in a village outside «حدود المدينة»? D-098 speaks of the city only | Proposed and built with S-029: at the edge of the service area, so that getting out near the village costs 200 | RIDE-37 |

## For a lawyer

L-01 to L-10 are in [compliance.md](domain/compliance.md), with what each one blocks.

## To verify in the field

Desk research could not answer these. Each changes a number or an assumption above.

| ID | Unknown | How to find out | Changes |
| --- | --- | --- | --- |
| U-01 | The real commission at Yalla Go and Waddini | Ask three or four captains in Aleppo | CAP-13 |
| U-02 | How many taxis work in Azaz and what a ride costs | Call the taxi offices there; note 30 real fares | Q-11, RIDE-10 to RIDE-13 |
| U-03 | Whether Yalla Go or Waddini accept an order from Azaz | Try it from Azaz | Positioning |
| U-04 | Whether coach or tourism offices exist in Azaz | Visit; none were found online | Start city of phase 2 |
| U-05 | What offices use today: notebook, Excel or software | Visit 5 to 10 offices in Aleppo. The notebook claim comes from a competitor's developer | CO-1, CO-10 |
| U-06 | What HajzGo, QTicket and Bosta offer companies, and what تنقّل (tanaqol.sy) does | Ask each for a demo | Phase 2 scope |
| U-07 | Whether three companies would sell from one shared record | Ask them, with a paper mock-up | The whole of phase 2 |
| U-08 | Licence fees and the minimum number of cars in Aleppo governorate | Ask the governorate in writing | LAW-3 |
| U-09 | How good OpenStreetMap is in Azaz: street names, landmarks, routes | Drive 20 real routes and compare | [ADR-0004](architecture/adr/0004-maps.md) |
