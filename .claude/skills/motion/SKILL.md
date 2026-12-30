---
name: motion
description: Give every Nawaina screen the same movement - page changes, presses, numbers, sheets, the map and the big moments of a ride - and prove it by filming it slowly. Use whenever a screen, drawing or component is drawn, built or changed, and when the owner says «حرّك الشاشة», «أضف أنيميشن», «الحركة ليست مثل باقي الشاشات».
argument-hint: "[screen or component]"
---

Make $ARGUMENTS move like the rest of Nawaina. Finished when a slow film of every change was looked at and nothing in the last section is broken.

The idea is in the Motion section of `docs/product/brand.md`: the passenger stays and the world passes. This skill says how that becomes a screen. The approved drawing shows it: https://claude.ai/artifact/HNif4JKJcbt2CW8EinT8q2 (private to the owner; «بطيء» plays it four times slower).

## Before choosing a movement

Finish this sentence: "When the person ___, the ___ goes from ___ to ___, because ___, and ___ stays where it is." If it cannot be finished, the thing does not move.

- **One main movement at a time.** Everything else is quiet or waits.
- **What was pressed leads.** The icon of a place flies to the map and becomes the pin; a round opening starts under the finger.
- **What both pages share travels** from its old place to its new one: the search field, the price, the map.
- **Big movements are rare:** entering the app, the order, the captain found, the start, the arrival. If each screen has one, none of them says anything.
- **Would it fit a bank's app unchanged?** Then it is not ours yet. The road, the ticket with its stub, the seat and the filling noon are ours.

## The movements

Take the times from `motion` in `packages/brand/src/look.ts`. While one is missing there, use this table and add it there with the slice that needs it, never in a screen.

| What happens | Movement | ms |
| --- | --- | --- |
| Press | Shrinks to .95 (a wide row to .98), returns with a small spring; a circle spreads from the finger | 120 in, 420 back |
| Next page, back | The old one leaves by a fifth of its width and fades; the new one comes from the other side. In Arabic, forward comes from the left | 300 out, 480 in |
| Page beside it (tabs, search) | Tabs slide in their order; search fades while its field travels | 240 out, 320 to 480 in |
| A page that starts something (search for a captain, accept, start) | Opens as a circle from the finger | 640 |
| Something that arrives by itself (an order for the captain) | Rises from below while the old page steps back | 560 |
| Something that ends | Falls away downwards; the page under it steps forward | 440 out, 520 in |
| Contents of a new page | One after another, 18 px upwards | 440 each, 32 apart |
| Sheet | Rises, the page behind dims and blurs; leaves faster than it came | 480 in, 320 out |
| Changed number (price, distance) | Digits turn like a meter, the last one first. Its width is the number's, so that 150 does not read as 1 50 | 750 |
| Map | The view glides to what matters now, then the route draws itself from the start | 750, 850 |
| Wrong code | Shakes sideways once and turns red, with the text of the error | 380 |
| Right code | Turns green box by box. Never before the answer is known | 45 apart |

Coming in uses `cubic-bezier(.2, .8, .2, 1)`, leaving `cubic-bezier(.55, 0, .35, 1)`, a small spring `cubic-bezier(.2, 1.35, .4, 1)`. A spring is for small things only; a page or a map never overshoots.

The big moments:

- **Entering** takes 2300 ms and greets by name: the city grows over the page, the road speeds up, the passenger stays, and the world leaves to the right.
- **Captain found:** the ticket lands. **Start:** its black stub tears off. **Arrival:** the road brakes, «نوينا…» then «ووصلنا», and the receipt is printed from a slot.
- **The tab bar:** a black disc carries the chosen icon in yellow, dips below the bar and rises again at the new tab, 640 ms. A tab has no circle that spreads from the finger.
- **The captain's order:** a ring empties with the seconds and turns red at the end, with the number inside it.

## Never

- A fade without movement, or a fade of the whole screen to white or black.
- A captain's turn, distance or price that turns, slides or fades: while driving they change at once.
- A movement the person has to wait for. The page answers a press while it is still arriving, and the main button does not move away from the finger.
- Movement beside a stopped or cancelled trip, an error or a debt, other than the one that shows it.
- Something that moves for ever, except waiting (road, search circles) and loading (noon). On a captain's screen while driving, only the car and the map move.
- A success that is shown before the server confirmed it.
- Colour, blur or bounce as decoration; sound.

## Every movement survives

- **A person who turned movement off:** everything is there at once, nothing is lost.
- **Fast presses:** each new movement starts from what is visible. Press the tabs twelve times in a second: afterwards no leftover copy, no page stuck half-way.
- **A cheap phone:** move only position, size, transparency and clipping, never layout; the roads of the map are drawn once, not on every frame.
- **A screen reader and the keyboard:** the page that leaves cannot be reached, a turning number is read once as the whole number, and the focus stays where it was.

## Tools

- In a drawing, copy [drawing.tsx](drawing.tsx) and [drawing.css](drawing.css): page changes, travelling parts, turning digits, sheets that leave, shake, and the slow button.
- In React and Flutter, use the shared pieces of `packages/web` and `packages/mobile`. When a movement is missing there, add it there, once.

## Look at it

A still picture hides these mistakes, so look at every movement frame beside frame: does each frame have one clear subject, does anything flash, overlap, get cut off or arrive after what depends on it?

- **A mobile app:** `pnpm pictures films`, or `--only "<words>"` for one movement in ten seconds. Each frame stands on a strip in `build/pictures/films_…`, with its time and how much of the screen changed. What is on the screen for one frame alone is named under `LOOK AT`, and every number that changed under `Numbers that changed`: one that falls, or jumps and comes back, is a fault that nobody sees among small frames. The invented Nawaina answers at once and nobody waits in it; a movement whose numbers depend on time gets its film in `films_late_test.dart`. Give every new movement its film in `films_customer_test.dart` or `films_captain_test.dart` (`film` in `pictures.dart`), in a test whose name begins with `film: `. `--buttons` draws a phone with Android's three buttons.
- **The web:** slow everything down four times, take 6 to 10 pictures through each change and put them side by side. Then once at full speed at 360 × 640, with the processor slowed four times.

Then once with movement turned off. A film shows what is drawn, not how fast a phone draws it: lost frames, the real map and the keyboard of a phone are seen only on one.

Say in the report which changes were filmed, and that a real phone has not been tried when it has not.

## Gotchas

- An element measured while its page still slides in gives the wrong place: the flying icon missed the pin. Subtract the movement of the page first.
- A sheet inside a page that is raised above the header dims only that page. Attach it to the whole screen.
- Boxes that turned green when they were full flashed green before a wrong code turned them red.
- In Flutter, keep the same widgets around a page that moves and one that stands still, with neutral values. With other widgets around it the page is built anew when the movement ends: its contents come twice and what it had asked for is asked again (S-013). Only the film showed it, so film the first page change as soon as it exists, not at the end.
- The surface of a map is black until its first picture. Cover it with the ground of the map meanwhile.
