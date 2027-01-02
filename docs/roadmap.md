# Roadmap and build status

The order of the phases is approved (D-009). Moving a feature to another phase is the owner's decision; a spec may regroup features inside a phase. There are no dates on purpose. This is the only file that says what is built.

How to read it: each milestone ends with something a person can use from start to finish. Every feature is in exactly one milestone; `node scripts/check.mjs` verifies that. When a slice that completes a feature is merged, its ID goes in the **Done** column with a link to the slice, for example `F001 ([S-004](slices/S-004-sign-in.md))`.

Milestone status: `not started`, `in progress`, `done`.

## Phase 0: foundation

No features. It makes every later phase safe to build.

| Milestone | Result | Status |
| --- | --- | --- |
| M0.1 Decisions | Q-01, Q-02 and Q-03 answered and recorded (D-008 to D-010) | done |
| M0.2 Skeleton | Repository on its host; one command installs, one starts everything, one checks everything; the check is required on every pull request and includes the tests of every application that the change can break (D-037), because a passing check merges by itself (D-012); a `verify` skill that starts the real apps and drives them; a trivial request travels from app to database and back. [Spec](specs/M0.2-skeleton.md) with slices S-001 to S-003. Done: the host, the check on every pull request, the rule that `main` needs it to pass (D-010, D-011), the round trip from the admin panel to the database and back with `pnpm start` and `pnpm check` ([S-001](slices/S-001-first-round-trip.md)), the office system and customer web version, `pnpm bootstrap` for any computer, and a check in which a part that did not run counts as failed ([S-002](slices/S-002-web-applications-and-the-guard.md)), and both mobile apps on Android, their check on an emulator and the `verify` skill ([S-003](slices/S-003-mobile-apps-and-verify.md)) | done |
| M0.3 Brand and design system | The logo, the look of the product and one design system that every app and web page uses, in the steps below. Done so far: step 1, the brand (D-015 to D-020, [brand.md](product/brand.md), [packages/brand](../packages/brand/README.md)). Step 2, the direction (D-022). Step 3: the pieces and icons are approved (D-023) and cut into two slices ([spec](specs/M0.3-design-system.md)). One source gives all five applications their colours, typeface, button and the noon that fills ([S-006](slices/S-006-one-look-in-five-applications.md)); [S-007](slices/S-007-every-piece.md) adds every other piece and a page that shows them. Step 4 remains | in progress |
| M0.4 Money and record core | The ledger (MON-10 to MON-14) and the seat record (COACH-1) proved with property tests and simultaneous requests, before any screen depends on them. [Spec](specs/M0.4-money-and-seat-record.md) with slices S-004 and S-005. Done: the ledger, its first setting with a history, `pnpm ledger:check` and the daily check ([S-004](slices/S-004-captain-account.md)); the seat record with one owner per seat and segment ([S-005](slices/S-005-one-seat-one-winner.md)) | done |

M0.3 goes in this order, and the owner chooses after each of the first two steps:

1. **Brand.** Done on 2026-12-24: the symbol, the drawn name, the slogan, the colours, the typeface, a film and the rules for using them ([brand.md](product/brand.md)). The trademark check and the domain (Q-09) come before anything is printed or paid for.
2. **Drafts.** Four clickable directions were built on 2026-12-24, on the owner's private page: one close to the taxi app design the owner admires, for comparison only, because it has to move away from the original before launch; one drawn from Nawaina's own symbol; one that is a single sentence instead of cards; and one paper slip from order to receipt. All four play the same invented rides: order a taxi while the customer's and the captain's phones take turns, pick a coach seat, sell at the office counter, lose the internet, and find no car. Done on 2026-12-25: after two more rounds the owner approved a mix of their own (D-022, [brand.md](product/brand.md)). It is a style, not final screens: each screen is drawn and approved with its own feature (D-021).
3. **Design system.** The chosen direction as one source of colours, type, spacing and icons, and the basic Arabic components with their normal, empty, loading, error and offline states, used by both Flutter and the web applications. The owner approved the drawing on 2026-12-25 (D-023). Built: [S-006](slices/S-006-one-look-in-five-applications.md) and [S-007](slices/S-007-every-piece.md).
4. **App icon and store pictures** wait until real screens exist, before the public launch.

## Phase 1: taxi in Azaz

| Milestone | A person can… | Features | Done | Status |
| --- | --- | --- | --- | --- |
| M1.1 First ride | order a car, be matched, start with a code, pay cash and see it in the history. [Spec](specs/M1.1-first-ride.md) with seven slices, S-008 to S-015. Done: the staff sign in to the admin panel, with its log ([S-008](slices/S-008-staff-sign-in.md)); customers and captains sign in with their number, on Android and on a virtual iPhone ([S-009](slices/S-009-phone-sign-in.md)); the owner sets up the city with our own map of Azaz: place names, borders, prices and settings, and the server works out one price for a way ([S-010](slices/S-010-set-up-the-city.md): F077, and the server's first part of F002, F003 and F080); a ride runs on the server from the order to the cash, the owner watches it in the panel, and `pnpm play` drives invented ones ([S-012](slices/S-012-ride-from-order-to-cash.md): the server's part of F002 to F004, F006 to F008, F012, F014, F038 and F040); a customer orders in the app, follows the car on our own map, and finds every receipt, also without internet ([S-013](slices/S-013-customer-orders.md): F002 to F004, F006, F007, F014, F017, F019 and the customer's part of F008 and F012); a captain works with a locked phone that rings for an order, drives, starts with the code and takes the cash, also without internet from the arrival to the end ([S-014](slices/S-014-captain-drives.md): F008, F012, F038, F039 and F040); the captain is led turn by turn, also without internet, and the voice waits for the owner's choice ([S-015](slices/S-015-navigation.md): F041). Still open: the eight hours of S-014 | F001 F002 F003 F004 F006 F007 F008 F012 F014 F017 F019 F038 F039 F040 F041 F077 | — | in progress |
| M1.2 Captains join | apply, be reviewed, activated, suspended with a reason and appeal. [Spec](specs/M1.2-captains-join.md) with three slices, S-016 to S-018. Done: the owner invites the team and decides who may do what, and the office opens an application, checks papers, face and car, and makes a captain ([S-016](slices/S-016-office-makes-a-captain.md): F082, F073 and the office's part of F037); a captain applies from the phone and follows the answer until the first minute of work ([S-017](slices/S-017-apply-from-the-phone.md): the rest of F037); a captain is warned of papers that end, sends newer ones, another car and another portrait, and whoever is suspended reads why, appeals and gets an answer from a person ([S-018](slices/S-018-expiry-suspension-appeal.md): F047 and the rest of F073) | F037 F047 F073 F082 | — | in progress |
| M1.3 Balance and commission | top up, see every deduction and the day's earnings. [Spec](specs/M1.3-balance-and-commission.md) with three slices, S-020 to S-022. Done: a captain tops up at a shop and confirms it on the phone, the shop hands the cash over to the office, and the panel shows both ([S-020](slices/S-020-top-up-at-an-agent.md): F044 and the statement of F043); every offer and receipt shows what we take, never above the caps of a ride, a day and a month, captains are warned and paused, see their earnings, and the owner sets terms and the free period ([S-021](slices/S-021-commission-from-every-ride.md): F045, F012, and the rest of F043 except complaints about a deduction); a mistake is put right with a line and a reason, never by one person above the limit, and captains get unused cash back ([S-022](slices/S-022-correct-and-give-back.md): F043, F078, F012; merged before the walk on a real phone, which the owner put off on 2026-12-30) | F043 F044 F045 F078 | — | in progress |
| M1.4 Safety and trust | share a ride, press the emergency button, rate, complain and be answered. [Spec](specs/M1.4-safety-and-trust.md) with five slices, S-023 to S-027. All five are built, and the walk of the milestone on two phones with Android was done on 2026-12-31 (D-083); an iPhone is open. Done: customer and captain call each other inside the app ([S-025](slices/S-025-call-in-the-app.md): the calls of F011, hidden behind `callsOpen` until L-10); the family follows a ride in any browser, the button of emergencies opens the dialler and rings at the team until somebody follows, the owner writes the duty of the week, and the panel shows cars and alarms on one map ([S-023](slices/S-023-family-and-emergency.md): F009, F010, F075 and the emergency part of F046); customer, captain and team write to each other, and both sides rate ([S-024](slices/S-024-write-to-each-other.md): the writing of F011 and F016, and the rest of F046); who paid too much complains on the ride and pays less on the next one, at the cost of the captain at fault, a captain gets a written answer, and what was left in a car is asked for at once ([S-026](slices/S-026-complaint-and-money-back.md): the rest of F016, and F079); the team sees patterns of fraud with their evidence and decides, suspends a customer or ends the session of a lost phone, and customers and captains delete their account in the app ([S-027](slices/S-027-signals-and-leaving.md): F018 and F081) | F009 F010 F011 F016 F018 F046 F075 F079 F081 | — | in progress |
| M1.5 Local reality | order by phone, wait fairly, cancel clearly, ride Azaz–Aleppo, use local place names. [Spec](specs/M1.5-local-reality.md) with three slices, S-028 to S-030. Done: the customer reads what cancelling costs before pressing, a wait is paid by the minute, a captain who was let down gets a penalty out of the customer's next ride, and a person decides objections ([S-028](slices/S-028-wait-fairly-cancel-clearly.md): F013, F042); one published price between Azaz and Aleppo in both directions, and big places whose doors are chosen by name ([S-029](slices/S-029-azaz-aleppo-and-doors.md): F005, F080) | F005 F013 F015 F042 F076 F080 | — | in progress |
| M1.6 Ready for real people | open the apps on a phone over the internet, on a server in the chosen country, while last night's backup has been restored in a test, a stopped server or a wrong ledger reaches somebody's phone within minutes, and the key that signs the apps lies in two safe places outside the repository | — | — | not started |
| M1.7 Reports | see in the panel how a day, a week and a month went, and take it along as an Excel file (D-071) | — | — | not started |

M1.6 comes before the test rides (D-039). It needs its own spec and is tier T0. Everything except the choice of the server (L-05, Q-04) can be built earlier with invented data.

M1.7 may be built before M1.6: the numbers only follow the order in which things were planned.

F078 covers captains here; its company invoices and resale alert are finished in M2.4.

**Gate before the 20 test rides** (D-039), because a test ride has a real captain and real personal data: M1.6 and M1.7 are done, L-01, L-02, L-05, L-06, L-09, L-10 where calls inside the app are used, Q-04, Q-10 and Q-11 are answered, and sign-in codes reach the test phones (Q-07, or a temporary way that is written down as such). The owner has set the end of the free period (CAP-11). If a captain tops up real money, L-04 as well.

**Gate before the public:** also L-04, Q-07 in its final form and Q-08, and 20 real test rides were driven in Azaz.

## Phase 2: office system and coaches

**Before building it:** U-07 is answered, because a no from the companies would change the whole phase.

| Milestone | A person can… | Features | Done | Status |
| --- | --- | --- | --- | --- |
| M2.1 Counter | sell and print a seat at the counter, close the till, with roles and a log | F048 F049 F052 F053 F054 F055 F059 F060 F061 F062 F063 | — | not started |
| M2.2 One record with the app | find a departure, pick a real seat, hold it, pay at the office and get a ticket | F020 F021 F022 F023 F024 F025 F026 F027 F028 F050 F051 | — | not started |
| M2.3 A normal bad day | sell while offline, change the coach, print the manifest | F056 F064 F065 | — | not started |
| M2.4 Company relations | be approved, read reports, export data, receive an invoice | F057 F058 F074 | — | not started |

**Gate before the public:** U-05 and L-08 are answered, one company has worked for two weeks on the system beside its notebook without a seat conflict, and offline selling was tried with that company only.

## Phase 3: tourism and Umrah

| Milestone | A person can… | Features | Done | Status |
| --- | --- | --- | --- | --- |
| M3.1 Dated trips | publish a complete, licensed offer and compare three fairly | F029 F030 F031 F032 F036 F066 F067 | — | not started |
| M3.2 Booking to return | hold a place, pay in instalments with receipts and follow every stage | F033 F034 F035 F069 F071 | — | not started |
| M3.3 Office paperwork | keep traveller files, allocate rooms, import a list | F068 F070 F072 | — | not started |

**Gate before the public:** L-03 and L-07 are answered. Passport images need L-05 (TRVL-22).

## Phase 4: second stage

| Milestone | Covers | Features | Done | Status |
| --- | --- | --- | --- | --- |
| M4.1 More ways to ride | shared seat, booking ahead, stops, for someone else, women's option, subscriptions, school | F083 F084 F085 F086 F087 F088 F089 F097 | — | not started |
| M4.2 Payments and loyalty | change credit, electronic payment, instalments, discounts | F090 F091 F094 F098 | — | not started |
| M4.3 Coach and travel extras | driver app, tracking, date change, hotels, flights and visas, parcels, WhatsApp, languages | F092 F093 F095 F096 F099 F100 F109 | — | not started |
| M4.4 Captain tools | payment plans, way home, demand, levels, cover, face check, block, fatigue | F101 F102 F103 F104 F105 F106 F107 F108 | — | not started |
| M4.5 Company tools | branches, segments, freight, profit, group leader, passport reading, accounts, integration, settlement | F110 F111 F112 F113 F114 F115 F116 F117 F118 | — | not started |

F083 also needs the governorate's approval; F090, F091 and F106 need legal advice first.

## Phase 5: creative

| Milestone | Covers | Features | Done | Status |
| --- | --- | --- | --- | --- |
| M5.1 Connected services | door to door, smart ticket, catch-your-coach, parcel | F119 F120 F121 F122 | — | not started |
| M5.2 For Azaz and Aleppo | crossing, local names, voice note, return ride, expatriates | F123 F124 F125 F126 F127 | — | not started |
| M5.3 Trust and price | guarantee, honesty score, frozen offer, live badge, real coach | F128 F129 F130 F131 F132 | — | not started |
| M5.4 Umrah and tourism | room map, family page, guide, design a trip, fill counter | F133 F134 F135 F136 F137 | — | not started |
| M5.5 Captains and companies | spoken offer, rescue, what-if, owner's phone, season, waiting list, seating | F138 F139 F140 F141 F142 F143 F144 | — | not started |

## After the project: proposed studies

Not approved work. A study here starts only when every phase above is finished and the owner asks for it (D-013).

**Shipping goods, inside Syria and abroad, with contracted shipping companies.** The study answers whether Nawaina should offer it at all, in which form, under which licence and with which companies. No features are approved or listed. Known on 2026-12-24, to be checked again when the study starts:

- [Postal Law 38 of 2017](https://sytpra.gov.sy/public/uploads/files/%D8%A7%D9%84%D8%A7%D8%B7%D8%A7%D8%B1%20%D8%A7%D9%84%D9%82%D8%A7%D9%86%D9%88%D9%86%D9%8A/kanon38.pdf) requires a licence for postal services, parcels included (articles 1, 7 and 41), and reserved light parcels for the state post for an extendable five years (article 23). A licensed operator may contract a carrier (article 26). Whether the law was amended or the reservation extended is unknown.
- Companies already deliver parcels between governorates with tracking and cash on delivery; [SAT](https://sat-cargo.com/) lists Azaz.
- The Ministry of Transport announced a [national platform for road freight](https://shafaq.com/en/Middle-East/Syria-to-digitize-road-freight-with-new-electronic-system) in September 2025.

## Worth pulling forward

Suggestions only; moving a feature is the owner's decision. Each is small once its base exists and answers a complaint the research found: F138 spoken offer (after M1.3), F128 price guarantee (after M1.4, because it starts from a complaint), F125 voice pickup note (after M1.5), F131 live licence badge and F130 frozen offer (with M3.1 and M3.2).
