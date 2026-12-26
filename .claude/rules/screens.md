---
paths:
  - "**/*.dart"
  - "**/*.tsx"
  - "**/*.css"
  - "**/*.arb"
---

# Screens

- Arabic and right-to-left first: use start and end, never left and right. Icons that show direction are mirrored; phone numbers, plates and codes keep their own order inside Arabic text.
- Every page change, press, changing number and sheet moves as the `motion` skill says (D-051).
- Text lives in the translation files, with the word from `docs/domain/glossary.md`. An error says what happened and what to do next.
- Every screen that needs the network has a designed state for loading, empty, failed, offline and restored. What the user typed survives all of them.
- A button that sends something shows progress and cannot send twice.
- Amounts go through the shared formatter (MON-6). A price the user agrees to is the server's, never calculated on the phone.
- Colours and what each may be used for: `docs/product/brand.md` (D-015). Yellow is never text or a thin line on a light surface, and never a warning.
- Meaning never depends on colour alone (COACH-8). Text can be enlarged without being cut off, and touch targets fit a thumb in a moving car.
- Captain screens are used while driving: one decision at a time, large text, the main button within reach of one hand (CAP-23).
- Check any new map or location package for a hidden dependency on Google Maps (ADR-0004).
