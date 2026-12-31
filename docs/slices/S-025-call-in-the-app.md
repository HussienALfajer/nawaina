# S-025: Customer and captain call each other inside the app

- **Status:** building
- **Milestone:** M1.4
- **Features:** F011
- **Rules:** RIDE-35, RIDE-36, RIDE-40, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 13 to 16 of what the tests prove
- **Depends on:** S-024, and built last in M1.4 (D-083)

## Result

Customer and captain talk without seeing a number, also on a weak network. When it fails, the team passes the words on.

## Acceptance criteria

- [ ] AC-1: **First, before the rest is built:** a call between two real phones over mobile internet in Syria, heard by two people, with the delay and the sound that was filled in measured. If it cannot be understood, the slice stops there and the owner decides; «اتصل» then leads to the team.
- [ ] AC-2: Given two phones, they talk through our relay alone; no message to either phone holds the number or internet address of the other.
- [ ] AC-3: Given the weak network of the trial (300 ms, 8% lost, 64 kbit/s), less than 15% of the sound is filled in over a minute.
- [ ] AC-4: Given a network that is gone for 8 seconds, the call goes on by itself; given 25 seconds, it has ended on both phones and offers «اتصل بفريق نوينا».
- [ ] AC-5: Given the other phone without an open app, the caller reads it within 3 seconds. Given a refused call, the caller reads «لا يوجد رد». Given no answer, the ringing ends after 45 seconds and the other one reads who called.
- [ ] AC-6: Given both who call at the same moment, there is one call. Given a third person or a ride that is over, a call is refused.
- [ ] AC-7: Given the end of a call, what is kept is who, when, how long and how it ended, and the messages of its set-up are gone. No file and no table holds sound.
- [ ] AC-8: Given a muted voice, the other side hears nothing and the call goes on. The captain's call starts on the loudspeaker, the customer's at the ear, and a headset wins over both.
- [ ] AC-9: Given a refused microphone, an ordinary call that comes in, a headset, a dark screen: each has its words or goes on.
- [ ] AC-10: Given a password of the relay from an ended call, after an hour it opens nothing; one that is valid reaches no other address than the relay's own.
- [ ] AC-11: Given `callsOpen` off, no phone offers a call and «اتصل» leads to the team. In the panel the team writes down what it passed on, and it stays with the ride.
- [ ] AC-12: Every screen of the drawings for this, by day and night, on a small phone with the largest text.

## The list for the phone

The phone is used in this slice alone (D-083). The lines of the slices before it are walked at its start, together with the trial call of AC-1, because the phones are at hand then and a fault is found earliest; what has never run on a phone comes first. The finished calls are tried on the pushed branch, before auto-merge. Every slice of M1.4 adds its own lines, and no slice of M1.5 starts while one is open.

| From | What to do, and what has to be seen | Waits for it |
| --- | --- | --- |
| S-025 | The call between two phones over mobile internet in Syria, before the rest of this slice is built | AC-1 here |
| S-026 | A complaint written with the real keyboard, asked back and answered from the panel; the same without internet and with the app closed in between; a forgotten thing asked for with `pnpm try customer lose` while the captain is at work; the next ride with its discount: the cash that the captain reads, and the end of the ride with one hand | nothing, all are proved without a phone |
| S-027 | On Android: sign in with two invented accounts on one phone, delete the app in between, and see both under one signal; a program that makes up places while a captain is at work, and the signal about it. On an iPhone the same, where the name of the phone changes when all our apps are deleted. Delete an account with the real buttons in both apps, also without internet, and sign in again with the same number; read «ماذا نحفظ ولماذا» with the largest text | nothing, all are proved without a phone; that the phone itself gives a lasting name and tells of a made up place is not |
| S-024 | Two phones on one ride: write in both directions with the real keyboard open, the captain while driving; break the connection, write on both, and see the same conversation afterwards; a new message on the page of the ride; write to the team and get an answer from the panel; rate on the receipt with one hand | nothing, all are proved without a phone |
| S-023 | The button of emergencies with the real dialler, a phone that moves behind it, without internet, an app closed in between, sharing. In full in the Notes of [S-023](S-023-family-and-emergency.md); `pnpm try alarm` has never run | AC-4, AC-9, AC-16 there |
| S-022 | A customer who paid less, the answer with a yes and a no, cash that goes back, the same without internet. In full in the Notes of [S-022](S-022-correct-and-give-back.md); `pnpm try correct` and `pnpm try team` have never run | AC-10 there |

## Out of scope

- Ringing of a closed app, and the calling screen of iPhone and Android: M1.6.
- Real people before L-10.

## Notes

- Needs two phones on Syrian mobile internet for AC-1; the owner arranges them.
- S-027 was built before it, so `calls` and `call_signals` have to be brought into the deletion of an account. The test of AC-7 there finds them if that is forgotten.
- What was tried before, and the settings that worked: "The trial of calls" in the spec.
- **State on 2026-12-31:** nothing of the app is built, because AC-1 comes first. A page for the trial call is ready: it opens from a link in the browser of any phone, needs no app, keeps no sound and writes down delay, sound filled in, way and answer of both people. It is thrown away afterwards and is not in the repository. What it needs is a relay with a public address and two phones on Syrian mobile internet. It proves network and voice; microphone, loudspeaker and headset of our own app stay with AC-8, AC-9 and the walk.
- **Measured with it on one computer** (two browsers, a minute each, one relay per network): 300 ms, 8% lost and 64 kbit/s gave 10 to 13% filled in and about 1.3 s from mouth to ear; a network that lets no UDP through connected after 9 s with 0.4% filled in.
- **Offer the relay over UDP alone first.** With UDP and TCP offered together the browser took TCP nearly every time: nothing was lost, but the voice came 2.4 to 4.2 s late on the weak network. The page adds TCP with a new start of the connection when there is none after 8 s. The app has to do the same.
- **The relay needs one open port.** Both sides meet inside it, so its own ports stay closed to the outside, and it refuses every other address, which is what AC-10 asks. A limit of 4 reservations per person looked too low, because a phone reserves once per network and way; the page used 16.
