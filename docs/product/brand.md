# Brand

How Nawaina looks, as far as the owner has decided. That is the symbol (D-017), the slogan (D-019), the typeface (D-018), the colours (D-015) and the digits, which are 123 everywhere (D-016), the direction of the screens (D-022), and the pieces and icons they are built from (D-023).

The values are in one source, [packages/brand](../../packages/brand/README.md#the-look-of-the-applications), from which all five applications take them. This file keeps the reasons, and the [design system spec](../specs/M0.3-design-system.md) says how the pieces behave.

## Symbol

A passenger sitting back in a seat, who is also «نـ», the first letter of the name: the letter is the body and its dot is the head. Everything Nawaina sells is a place for a person, in a taxi, on a coach or on a journey, so one shape serves all of them.

- **The proportions are the owner's choice.** The head sits slightly left of the back, not on top of it, and the upper leg narrows to a point. Do not straighten, round or shorten them.
- **One colour at a time:** black on yellow, black on white, or yellow on black. The one exception is loading (see Motion).
- **It moves as a passenger moves:** pressed back when the car pulls away, then at rest. For Umrah it stays still or moves slowly.

## Name and slogan

- **The name is drawn, not typed.** «نوينا» and NAWAINA under it were drawn for the symbol after the picture the owner gave, with level teeth and the dots slightly to the left like the head. The owner has seen it and raised no objection.
- **Lockups:** horizontal first; stacked for narrow places; Arabic only below 3 cm or 120 px, because the Latin letters become too small to read; the symbol alone when the name is written nearby.
- **Free space** around the logo is at least the size of the passenger's head.
- **The slogan is «نوينا… ووصلنا»** (D-019). It is set in Alexandria with one change: the dots of ن stand to the left as in the drawn name (the owner noticed that they did not). It stands apart from the logo, because it contains the name. It promises arrival, so it does not belong beside a delayed or cancelled trip.

## Typeface

Alexandria, for everything people read (D-018): 700 for headings, buttons and important lines, 500 for labels, 400 for text. Text a customer or a captain reads on a phone is at least 16 px. Amounts in columns use tabular digits, so that thousands stand under thousands.

It is under the SIL Open Font License 1.1, read at its source on 2026-12-24: it may be bundled with apps and changed, and no font name is reserved. Every app and page that ships the font file ships the licence text with it. The font may not be sold by itself.

It is about a fifth wider than IBM Plex Sans Arabic. The owner approved 15 px text and rows of 44 for office tables (D-023); S-007 tries them on a small laptop screen.

## Motion

One idea: the passenger stays and the world passes, from left to right, because the seat faces left. The back is pressed into the seat when the world speeds up and leans forward when it brakes; how far comes from the acceleration, not from a chosen effect.

Pages may fade while they move, shortly and never instead of moving (D-051). The movements of every screen, with their times, are in the [`motion` skill](../../.claude/skills/motion/SKILL.md).

Inside the applications the symbol says two different things (D-023). While something **loads**, it fills with yellow from below and empties again, inside a black outline by day and a white one by night. While the customer **waits for a person**, such as a captain, it stands still and the road passes under it.

Umrah uses the same film in black and white, slower, with a passenger who does not move.

## Where the files are

The logo in every form and the two films are in [packages/brand](../../packages/brand/README.md) (D-020), which says which file is for what. The six presentation pictures and the drawings of the rules below are in the owner's private brand page.

## Colours

The number is the contrast between the text and the colour behind it. 4.5 is the accepted minimum for normal text (WCAG AA). Aim higher where there is a choice: customers include older people, and captains read in sunlight.

| Colour | Value | Used for | Text on it |
| --- | --- | --- | --- |
| Yellow | `#FFCF19` | Nawaina's own colour: large areas and the main button | Black 11.8, or `#4A4326` for secondary text 6.7. Never white, 1.5 |
| Black | `#1A1920` | Text, the frame of a selected choice, dark surfaces | White 17.4, yellow 11.8 |
| Pale yellow | `#FFF1C0` | A quiet card | Black 15.4 |
| White | `#FFFFFF` | Cards and sheets | Black 17.4 |
| Light grey | `#F2F4F5` | The background of screens | Black 15.8 |
| Text grey | `#5E5E66` | Secondary text on white and on light grey, 6.4 and 5.8 | — |
| Blue | `#1A63D8` | The route on a light map, links | White 5.5 |
| Green | `#05856A` | Success, calling. As text on white only: on light grey it reaches 4.2 | White 4.6 |
| Red | `#C8322B` | Danger, emergencies | White 5.3 |
| Dark orange | `#A84A00` | Warnings | White 5.8 |

## Rules

- **Yellow is an area, never a line.** On white its contrast is 1.5, so yellow text, thin borders and routes on a light map disappear. On a dark map the route is yellow.
- **A selected choice has a frame and a tick,** black by day and white by night. It does not depend on colour (COACH-8). Two things show it their own way: a chosen seat has the passenger in it, and a chosen tab has a filled icon and a bold word.
- **Yellow never means a warning.** It is Nawaina's own colour. A warning is dark orange with an icon and a sentence.
- **Each service has its own dose.** Taxi may fill a screen with yellow. Umrah is white and black, with yellow on the main button only, because someone paying their savings for the journey needs calm and documents. Coaches and the counter follow D-022: grey and white surfaces, yellow on the main button, the chosen seat and the symbol on taken seats. The admin panel is grey and white with a black menu, and yellow marks the page one is on and the main button (D-054). Tours are not settled; decide them when their first screens are drawn.
- **What is chosen on a map** stands on a black disc with its name above it, white at night, and everything else of its kind fades (D-054).
- **Yellow alone never says which car is coming.** The customer chooses between a yellow taxi and a private car (F004), so the type is always written.

The colours began as those of a taxi app design the owner liked. Only the colours and general principles are taken from it; its screens, drawings and logo belong to its makers.

## Screens

The direction the owner approved on 2026-12-25 (D-022), as a clickable drawing on their private page. It is a style: every screen is drawn and approved with its own feature (D-021).

- **Calm cards.** Rounded white cards on light grey, one yellow pill button with a black circle and an arrow, and a yellow area where the car or the coach stands.
- **Few touches.** The usual taxi order is two: choose the place, then order. The car, the pickup point and the price share one screen.
- **The price is the largest thing** on the screen where the customer agrees to it.
- **Ordering a taxi is pulled, not pressed,** because it sends a real captain. The arrow starts at the right and moves left, as Arabic is read. A keyboard or a screen reader may press it.
- **The ride** is a yellow ticket with the live map on it. It ends with the symbol, the slogan, the receipt and the rating on one yellow screen.
- **The coach is seen from above** with every seat, the same at the customer's, the clerk's and the counter's, never mirrored. A taken seat is black with the symbol in yellow and a man or woman mark that is explained in words (COACH-8). A free seat is white with its number.
- **The counter sells in one line** under the coach.
- **Light and dark are the user's choice** in every app, the captain's too. The ticket stays white at night, like paper.
- **A place's icon comes from its type,** not from the place: one table for the whole country, and a pin when the type is unknown. A drawn landmark stands for a main city, on coach and tour screens, never in search results.

## Icons

Solar by 480 Design is the base (D-023), because the owner likes it, it is calm and round like the buttons, and it has nearly everything. What makes it ours is the yellow that fills a chosen icon as it fills the noon, and our own drawings of what Solar lacks and Nawaina lives from: taxi, passenger's seat, tour, Umrah, captain, mosque, church and castle. The dot of the noon is in them wherever there is a person.

- Emergency never turns yellow.
- The Kaaba is never filled with a colour; only its belt is. Its door is raised and stands to the left.
- The licence asks for the author's name in every application.

## Distance from the taxi app

Before launch the look has to move further from the taxi app it began with (see Colours). Of six steps shown on 2026-12-25 the owner took two, the ticket's stub and the road, and added the noon that fills. The button, the pull and the cards are still close to it, so the distance has to come from the screens themselves, the drawn landmarks and the coach. The drawing's screen for the pickup point offers two fixed places; when it is drawn for its feature, the customer sets the point on the map and known places are only suggestions (RIDE-1).

## On real things

Proposed (**P**) on 2026-12-24, not decided by the owner:

- **Taxi:** the symbol on the front door and the name on the rear door, first as stickers that come off, because the car belongs to its owner. The logo is never mirrored, on the right side either: mirrored, the letter ن no longer reads.
- **Coach:** it belongs to the company, so the company's name stays the largest. Nawaina is a small sticker near the front door; painting a whole coach needs a written agreement.
- **Umrah file:** the pilgrim's name is the largest thing on the cover. The logo is small, appears there once and is not repeated on the official papers.
- **Captain's card:** photo, name and number are larger than the logo, because the passenger checks them.
- **Office:** a black sign with the yellow logo beside the office's own sign. It comes down when the agreement ends.

## Still to be tested

On a cheap phone, in sunlight and at night, after S-006, when the first phone shows them. If a shade has to move to stay readable, bring it to the owner with the two versions side by side.
