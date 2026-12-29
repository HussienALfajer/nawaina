# S-016: The office makes a captain out of an applicant

- **Status:** ready
- **Milestone:** M1.2
- **Features:** F037, F073
- **Rules:** CAP-1, CAP-2, CAP-4, CAP-7, CAP-8, CAP-9, INV-9, INV-10, INV-12
- **Tier:** T0
- **Spec:** [M1.2](../specs/M1.2-captains-join.md), sentences 1 to 3 and 5 to 10 of what the tests prove
- **Depends on:** none

## Result

Somebody comes to the office with their papers. A reviewer opens an application, photographs and checks the papers, sets the interview, checks face and car, and activates. The new captain signs in to the app that exists today and works.

## Acceptance criteria

- [ ] AC-1: Given an office application with a yellow taxi of another owner, the page asks for 9 papers; for a private car in the person's own name for 8, the permit among them. It opens only with the code that reached that phone and with the consent; a captain's number is refused.
- [ ] AC-2: Given a signed-in person without `reviewCaptains`, every request for an application or a paper is refused and logged, also when sent directly. The accountant and support still see the list of captains.
- [ ] AC-3: Given a paper that is opened, one line with who and when is in the log before the picture arrives; when that line cannot be written, no picture arrives.
- [ ] AC-4: Given the rows of the database alone, no picture can be read, and a picture moved to another row cannot be opened. A picture sent with a place inside it is stored without it. A text file that calls itself a picture is refused.
- [ ] AC-5: Given a criminal record without a consent, the database refuses its picture. Given the person refuses, «قرأتها وأعدتها إليه» with a valid date is enough for the activation, and no picture exists.
- [ ] AC-6: Given today, a criminal record of exactly 3 months and a licence that ends today are accepted; one day older and one that ended yesterday are refused, also shortly before and after midnight in Syria.
- [ ] AC-7: Given one missing step out of papers, face, car or agreement, or a paper that ended after it was accepted, activation is refused by the page, by the server and by the database.
- [ ] AC-8: Given «فعّل» and «ارفض» at the same moment, one wins and the other reads that something changed. 50 times «فعّل» make one captain.
- [ ] AC-9: Given an activation or a rejection, the picture of the criminal record is gone in the same transaction, and who saw it, when, and its date remain.
- [ ] AC-10: Given a rejected application, its other papers are gone after 30 days, also when the server stood still on that day; a new application before that takes over the accepted papers except car photos and criminal record.
- [ ] AC-11: Given a plate and type that another captain has, the reviewer reads that captain's name. A correction of the plate erases the papers of the car. When both start work at the same moment, one is at work and the other gets `car_busy`; after the first one leaves, the second can start.
- [ ] AC-12: Given «احذفه بطلب منه» or 90 days without anything happening, pictures, names, plate and number are gone, and the log still says who erased it.
- [ ] AC-13: Given a paper that got a new picture after the reviewer opened it, accepting the old view is refused.
- [ ] AC-14: Given the panel offline, papers do not open and no decision is saved or queued. Every page of the drawing for applications, all captains and one captain is there by day and night, on 1366 and 390 points, empty, loading and with an error.

## Out of scope

- The phone's side of applying: S-017. Tabs «موقوفون», «وثائق تنتهي», «طلبات تغيير» and the button «أوقفه»: S-018, and they are not shown before.
- Changing permissions from a page: S-019. Until then they are in `roles.ts`.

## Notes

- `captain:add` stays for development. `pnpm play` gets an invented applicant.
- The drafts of the consent for the criminal record and of the car owner's consent go to the owner with the report, for the lawyer.
