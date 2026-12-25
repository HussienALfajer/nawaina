# S-008: The pieces for ordering and waiting

- **Status:** ready
- **Milestone:** M0.3
- **Features:** none
- **Rules:** D-022, D-023, INV-11
- **Tier:** T2
- **Spec:** [M0.3 design system](../specs/M0.3-design-system.md)
- **Depends on:** S-007

## Result

The gesture that orders a taxi, the road that passes while a captain is looked for, the sheet for one question and the tab bar exist in the mobile apps and the web version, before the first ride is built from them.

## Acceptance criteria

- [ ] AC-1: Given the pull, when it is let go before 72% of the way, it returns and nothing is ordered. At 72% or more it orders once, also when it is pulled again before the answer.
- [ ] AC-2: A single press orders nothing and shows the movement. Enter and Space order. A person with TalkBack or VoiceOver can order, in the app and in the phone's browser.
- [ ] AC-3: Given a finger that starts on the pull and moves up or down, the page scrolls and nothing is ordered.
- [ ] AC-4: While waiting for a captain, the noon stands still and the road passes from left to right, in the same height as the pull, so that nothing jumps. While loading, the noon fills. With "reduce motion" both stand still.
- [ ] AC-5: Without internet, or without a destination, the pull cannot be moved and says why. When the page is told that the connection is back, it works again without a press.
- [ ] AC-6: The sheet closes by its button, the backdrop, Escape and Android's back button, and the focus is where it was before. While it is open, a screen reader and the Tab key stay inside it.
- [ ] AC-7: A sheet that is taller than a phone of 360 × 640 with the largest text scrolls, and its buttons can be reached.
- [ ] AC-8: In the tab bar, the chosen icon fills with yellow and its word is bold. Read without colour it is still told apart, and a screen reader says which one is chosen.
- [ ] AC-9: All of it is on both pages of pieces, by day and night.

## Out of scope

- Sending an order, looking for a captain, the map: M1.1.
- Which tabs an application has: drawn with its first screens.

## Notes

- The pull was tried with a mouse only, never on a real phone. Ask the owner to pull it on theirs before M1.1 depends on it; 72% is one constant.
- The web needs `touch-action: pan-y` on the pull for AC-3.
- In a phone's browser the press of a screen reader may look like any other press (suspected, not tried). Then AC-2 needs a real button beside the pull that only screen readers reach. iPhone customers have only the web version (LAW-10), so try it there or say that nobody did.
