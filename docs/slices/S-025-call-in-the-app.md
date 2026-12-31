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

- [x] AC-1: **First, before the rest is built:** a call between two real phones over mobile internet in Syria, heard by two people, with the delay and the sound that was filled in measured. If it cannot be understood, the slice stops there and the owner decides; «اتصل» then leads to the team.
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
- **AC-1 passed on 2026-12-31.** Two people with two phones on a Syrian network called through a page made for it, which keeps no sound and is not in the repository. Both understood everything, each time. Over mobile internet for 50 seconds, one number per phone: 10.0 and 11.2% of the sound filled in, 5.7 and 4.5% of the packets lost, 306 and 326 ms for the round trip (at worst 1.6 and 1.3 s), about 1.4 and 1.5 s from mouth to ear, connected after 7.6 and 4.5 s. Over Wi-Fi for 17 seconds: 2.4%, 0.5 s. One earlier try of 14 seconds had 73% filled in on one side; its cause is not known. Microphone, loudspeaker and headset of our own app stay with AC-8, AC-9 and the walk.
- **The owner accepts the delay and asks for much less of it**, "professional and like WhatsApp, clear, without a long delay". Where it came from: the network needs 0.15 s one way, and the rest is sound that the phone holds back after a short standstill and gives up slowly. Hence packets of 40 instead of 60 ms (on the weak network of the trial 0.5 to 0.6 s instead of 1.2 to 1.35 s, with 6 to 9% filled in; 20 ms broke down there), a limit on what the phone holds back, and a connection that is made while the phone rings. The aim, which is no criterion: 0.6 s or less on a network like the one of the trial.
- **Measured with it on one computer** (two browsers, a minute each, one relay per network): 300 ms, 8% lost and 64 kbit/s gave 10 to 13% filled in and about 1.3 s from mouth to ear; a network that lets no UDP through connected after 9 s with 0.4% filled in.
- **Offer the relay over UDP alone first.** With UDP and TCP offered together the browser took TCP nearly every time: nothing was lost, but the voice came 2.4 to 4.2 s late on the weak network. The page adds TCP with a new start of the connection when there is none after 8 s. The app has to do the same.
- **The relay needs one open port.** Both sides meet inside it, so its own ports stay closed to the outside, and it refuses every other address, which is what AC-10 asks. A limit of 4 reservations per person looked too low, because a phone reserves once per network and way; the page used 16.

- **The acceptance tests** were committed before the code: `21ad4d7`.
- `CallEnd` has no name of its own in the API: the generator of the Dart client cannot read a named list of words that may be null.
- `pnpm start` runs the relay too, with a new secret each time. For an emulator give `RELAY_PORT` and `RELAY_URL=turn:10.0.2.2:<port>`.

### The plan (T0)

- **Data.** `calls` holds ride, both people, who called, and five times: began, rang, answered, ended, and how. One open call per ride is a unique index; an ended one never changes again, by trigger. `call_signals` holds what the two phones say to each other to connect, and the trigger that ends a call deletes it. `passed_on` holds what the team passed on. All ends are decided in the database: a conversation that closes ends its call in the same transaction, and the server looks every second for one that rang too long, so a restart loses nothing.
- **Privacy, the greatest risk.** The internet address of a phone stands in what WebRTC wants to exchange. The server therefore writes each of these messages anew from what it understood, and lets no line through that it does not know. It does not trust the app to leave the address out. The passwords for the relay are calculated from a secret of the server and never stored.
- **Two ways to connect were compared.** (1) Connect after «رد»: simple, and the first 2 to 8 seconds of every call are silent. (2) Connect while it rings, with the voice of the called phone added only after «رد». Taken: (2). The called phone opens no microphone before «رد», which is proved.
- **Two ways to know that the other phone is there were compared.** (1) The open connection that the server sees: at once, but a phone that lost its network looks present for up to 35 seconds. (2) The other phone says that it rings, within 2.5 seconds. Taken: (2), because only that is true.
- **Order.** Tests; database, server, relay; the panel; the connection in the apps; the pages; proof on an emulator with both apps.
- **To undo it:** `callsOpen` off hides all of it at once and is the state for real people anyway (L-10). The migration only adds; an older app sees nothing of it.
