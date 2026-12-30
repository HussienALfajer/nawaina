# Legal and external constraints

State of knowledge on 2026-12-23, from desk research, not legal advice. Sources and confidence levels are in [research/notes/02-syria-environment.md](../research/notes/02-syria-environment.md) and [06-tourism-umrah-hajj.md](../research/notes/06-tourism-umrah-hajj.md). Re-check each one before launch: several are under review.

## Constraints

| ID | Subject | What was found | What it means here |
| --- | --- | --- | --- |
| LAW-1 | Passenger transport by app | Law 16 of 2021 licenses the company through the Ministry of Transport and requires a permit and a mark for each private car. The licence needs the telecom authority's agreement first. It is under review, and an April 2025 decision cancelled licences for app services without naming transport | No private car is activated without its permit on file. Ask in writing (L-01) |
| LAW-2 | Yellow taxis | The law's text covers private-plate cars only | A separate question to the governorate (L-02) |
| LAW-3 | Aleppo governorate | Announced its own conditions in October 2026: an office, a set number of cars, a unified logo and system. The number was not given | Keep a mark per vehicle and a fleet count in the data model |
| LAW-4 | Tourism and Umrah offices | Licensed by the Ministry of Tourism with a financial guarantee | Nawaina passes bookings to a licensed office and never sells in its own name |
| LAW-5 | Holding other people's money | Decision 1124 of 2026 forbids payment activity without a licence; minimum capital starts at 50 million SYP per basic service | INV-3. The captain's prepaid balance needs the lawyer's opinion (L-04) |
| LAW-6 | Currency | Azaz circular of 2026-12-16: price and sell in Syrian pounds only | INV-5, MON-1 |
| LAW-7 | Personal data | Law 12 of 2024: whoever collects the data needs a licence and a data-protection officer; explicit consent, in writing for biometric and criminal-record data; erasure when the purpose ends; breach report within 72 hours; a licence to transfer data abroad, with prison for doing it without one. Whether its authority operates today is unconfirmed | INV-10, INV-12. The criminal-record certificate of F037 needs written consent. The hosting country is open (L-05), and so is the licence (L-09) |
| LAW-8 | Hajj | Registration only through the official administration's accredited offices | INV-7 |
| LAW-9 | Google Maps Platform | Syria is on its prohibited territories list | No Google Maps SDK or API in any app ([ADR-0004](../architecture/adr/0004-maps.md)) |
| LAW-10 | App stores | Syria is absent from Apple's store list and from Google Play developer registration | The publishing entity must be in a supported country. An Android file for direct download is needed; an iPhone in Syria may only have the web (Q-08) |
| LAW-11 | Text messages | Twilio blocks Syria. Another provider listed about 0.37 euro per message, against an average ride of 300 to 350 SYP | One code per device (F001). Provider and channel are open (Q-07) |
| LAW-12 | Coach seats | In March 2025 the Ministry of Transport set a maximum fare by distance, time and fuel, and penalises overcharging. No source says which rule, if any, covers an app that sells coach seats | The price editor (F061) needs a ceiling per line. Ask before selling (L-08) |

## Questions for a Syrian lawyer

Ask for written answers.

| ID | Question | Blocks |
| --- | --- | --- |
| L-01 | Is a Ministry of Transport licence still required after the April 2025 decision? (Our guess: yes) | Opening taxi service to the public |
| L-02 | May yellow taxis and private cars work through an app, with which permit, and is an official tariff imposed? | Activating captains; the tariff editor's limits |
| L-03 | Does the booking platform itself need a tourism licence? | Publishing tourism and Umrah offers |
| L-04 | May Nawaina receive customers' money, a captain's prepaid balance, or keep change credit? | CAP-10, F044, F090 |
| L-05 | Where must customers' and captains' data be stored, passport images included? | Choosing the server's country; TRVL-22; F106 |
| L-06 | Who is liable in an accident, and which insurance is required for passenger and captain? | Terms of use; captain onboarding |
| L-07 | How may an Umrah price calculated in dollars be written in Syrian pounds, and who bears a change in the exchange rate? | TRVL-9 |
| L-08 | Does an app that sells coach seats for licensed companies need a licence, and which maximum fare applies to a ticket sold through it? | Selling coach seats to the public; the limits of F061 |
| L-09 | Does Nawaina need the personal-data authority's licence today, how must consent be given for criminal records and faces, how long may documents be kept, and who must report a leak within 72 hours, and to whom? | Collecting captains' and travellers' documents; F037, F068, F106 |
| L-10 | Do calls over the internet inside our app need a permission from the telecom authority? In 2018 blocking such calls was [only under study](https://smex.org/syria-voip-censorship/); no newer official rule was found on 2026-12-30 | Calls inside the app with real people (F011) |

## Gates

Building may start before the answers; opening to the public may not.

| Before | These must be settled |
| --- | --- |
| Real personal data enters any server | L-05, L-09 |
| The first call inside the app between real people | L-10 |
| The first real captain is activated | L-01, L-02, L-06 |
| The first real top-up | L-04 |
| The first coach seat is sold through the app | L-08 |
| The first tourism or Umrah offer is published | L-03, L-07 |
