# S-025: Customer and captain call each other inside the app

- **Status:** merged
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
- [x] AC-2: Given two phones, they talk through our relay alone; no message to either phone holds the number or internet address of the other. *(`calls.test.ts` (the live messages and the ride of both phones read for numbers and addresses), `voice.test.ts` (two browsers and the real relay))*
- [x] AC-3: Given the weak network of the trial (300 ms, 8% lost, 64 kbit/s), less than 15% of the sound is filled in over a minute. *(`voice.test.ts`: a minute on that network. What a person hears of it was heard in AC-1, and is heard again in the walk)*
- [x] AC-4: Given a network that is gone for 8 seconds, the call goes on by itself; given 25 seconds, it has ended on both phones and offers «اتصل بفريق نوينا». *(`voice.test.ts`, `line_health_test.dart`, `calls_test.dart`, and both apps on two emulators)*
- [x] AC-5: Given the other phone without an open app, the caller reads it within 3 seconds. Given a refused call, the caller reads «لا يوجد رد». Given no answer, the ringing ends after 45 seconds and the other one reads who called. *(`calls.test.ts`, `calls_test.dart`, and both apps on two emulators)*
- [x] AC-6: Given both who call at the same moment, there is one call. Given a third person or a ride that is over, a call is refused. *(`calls.test.ts` (both at once, twelve times; a stranger; a captain who gave the ride back, also with a request sent again), `calls_test.dart`)*
- [x] AC-7: Given the end of a call, what is kept is who, when, how long and how it ended, and the messages of its set-up are gone. No file and no table holds sound. *(`calls.test.ts`; `captain.test.ts` of the deletion for what the team passed on)*
- [x] AC-8: Given a muted voice, the other side hears nothing and the call goes on. The captain's call starts on the loudspeaker, the customer's at the ear, and a headset wins over both. *(`calls_test.dart`, and on two phones: "The walk". Not tried: a headset with a cable, an iPhone.)*
- [x] AC-9: Given a refused microphone, an ordinary call that comes in, a headset, a dark screen: each has its words or goes on. *(`calls_test.dart`, and on two phones: "The walk". Not tried: a headset with a cable, an iPhone.)*
- [x] AC-10: Given a password of the relay from an ended call, after an hour it opens nothing; one that is valid reaches no other address than the relay's own. *(`calls.test.ts`, `voice.test.ts` against the real relay)*
- [x] AC-11: Given `callsOpen` off, no phone offers a call and «اتصل» leads to the team. In the panel the team writes down what it passed on, and it stays with the ride. *(`calls.test.ts`, `calls.spec.ts`, `calls_test.dart`)*
- [x] AC-12: Every screen of the drawings for this, by day and night, on a small phone with the largest text. *(`calls_test.dart`, `films_calls_test.dart`, `calls.spec.ts`; every picture was looked at)*

## The list for the phone

The phone is used in this slice alone (D-083). The lines of the slices before it are walked at its start, together with the trial call of AC-1, because the phones are at hand then and a fault is found earliest; what has never run on a phone comes first. The finished calls are tried on the pushed branch, before auto-merge. Every slice of M1.4 adds its own lines, and no slice of M1.5 starts while one is open.

The calls need two phones at the cable of one computer, both on Wi-Fi (the owner, 2026-12-31: no walk over mobile internet). The cable carries our server alone. The voice leaves by Wi-Fi and meets in a relay outside, as it will for real people: start it for the hours of the walk where the owner allowed it, with the image and the lines of `compose.yaml`, one open port and a secret made for the day, and remove it afterwards. Then `pnpm start` with `RELAY_URL` and `RELAY_SECRET` of that relay, given by hand and never in a file of the repository. A captain, a customer and `supportPhone` in the panel are needed for all of it, and `callsOpen` on, in invented data.

| From | What to do, and what has to be seen | Waits for it |
| --- | --- | --- |
| S-025 | Done on 2026-12-31: the call between two phones over mobile internet in Syria, before the rest of this slice was built | AC-1 here |
| S-025 | A call in both directions between the two apps, on two phones, over Wi-Fi: how long until the first word, and how late the voice is. The customer's call starts at the ear and the screen goes dark there; the captain's starts on the loudspeaker. Put a headset in and take it out, with a cable and with Bluetooth, before and during the call. Mute one side: the other hears nothing, and the call goes on. No echo with both on the loudspeaker | AC-8: the ear, the headsets, muting |
| S-025 | The captain's app behind another one and the phone locked and dark: it rings, shakes and shows who calls; on «vibrate» it only shakes, and on «silent» it only shows, as an ordinary call does. Answer from there without unlocking: the page of the call stays, and «إنهاء» works there. Lock the screen while talking, and the talk goes on | AC-9 |
| S-025 | An ordinary call that comes in while the two talk: it is taken, and the page of our call closes on both. Refuse the microphone, call, allow it in the settings and come back | AC-9 |
| S-025 | Wi-Fi switched off for some seconds in the middle of a sentence, and on again | nothing, AC-4 is proved with two emulators |
| S-025 | The same first line on an iPhone. Nobody has run a call there yet | AC-8, AC-9 on the iPhone |
| S-026 | A complaint written with the real keyboard, asked back and answered from the panel; the same without internet and with the app closed in between; a forgotten thing asked for with `pnpm try customer lose` while the captain is at work; the next ride with its discount: the cash that the captain reads, and the end of the ride with one hand | nothing, all are proved without a phone |
| S-027 | On Android: sign in with two invented accounts on one phone, delete the app in between, and see both under one signal; a program that makes up places while a captain is at work, and the signal about it. On an iPhone the same, where the name of the phone changes when all our apps are deleted. Delete an account with the real buttons in both apps, also without internet, and sign in again with the same number; read «ماذا نحفظ ولماذا» with the largest text | nothing, all are proved without a phone; that the phone itself gives a lasting name and tells of a made up place is not |
| S-024 | Two phones on one ride: write in both directions with the real keyboard open, the captain while driving; break the connection, write on both, and see the same conversation afterwards; a new message on the page of the ride; write to the team and get an answer from the panel; rate on the receipt with one hand | nothing, all are proved without a phone |
| S-023 | The button of emergencies with the real dialler, a phone that moves behind it, without internet, an app closed in between, sharing. In full in the Notes of [S-023](S-023-family-and-emergency.md); `pnpm try alarm` has never run | AC-4, AC-9, AC-16 there |
| S-022 | A customer who paid less, the answer with a yes and a no, cash that goes back, the same without internet. In full in the Notes of [S-022](S-022-correct-and-give-back.md); `pnpm try correct` and `pnpm try team` have never run | AC-10 there |

All lines were walked on 2026-12-31 on two phones with Android ("The walk" in the Notes). Open, because there was none at hand: everything on an iPhone, and a headset with a cable. Both are in the backlog.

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
- **Corrected in them afterwards:** a call was expected above the question whether somebody is in danger. It rings behind it now, as the arrival and a message stay behind it, because whoever calls may be the danger. The walk over the pages showed the sheet of the team where that without internet was meant, and it goes through the pages of the captain too.
- **Corrected after the review:** after «لا يوجد رد» the test expected «ستظهر مكالمة فائتة عند أحمد.». That is untrue when the other one refused, and the caller is not told which of the two it was. It is «أعد الاتصال بعد قليل أو أرسل رسالة.» now, on the page and in the test. The tests of an ordinary call that ends ours, and of the pages, know the words «انتهت المكالمة», which are new, like «يرن الآن…», «جارٍ توصيل الصوت…» and «وردت مكالمة هاتفية عادية.»: the page left without a word before. The drawing the owner approved has the old sentence, so the owner is told of all five. No criterion changed and none lets more through.
- **A call during an open alarm** has a line above the page of the alarm, with «رفض» and «رد», and says there how the call stands. The page of the call never covers the alarm, and the button of the police stays within reach; with the largest text what to tell them is a little further down meanwhile.
- **The packets are 40 ms long**, not 60 as the trial had it. The spec says so and why.
- **Before a test of the server in a session, build it** (`pnpm --filter @nawaina/server build`): `pnpm generate` builds into a folder of its own, and a test then runs against the code of before. One run failed here for that reason alone.
- **Tried with both apps on two emulators and a network between them and the relay** that can be changed during the call: see "Measured in the apps" below. An emulator has no earpiece, so the customer hears the loudspeaker there. Two apps on one phone cannot both have the microphone.
- `CallEnd` has no name of its own in the API: the generator of the Dart client cannot read a named list of words that may be null.
- `pnpm start` runs the relay too, with a new secret each time. For an emulator give `RELAY_PORT` and `RELAY_URL=turn:10.0.2.2:<port>`.

### Measured in the apps

Both apps on two emulators (Android 13) with our relay, 2026-12-31. The times are those of the server and of the two apps themselves; nobody can hear an emulator, so what it sounds like waits for the walk.

| What | Seen |
| --- | --- |
| The other phone rings | 0.1 s after the press |
| The voice after the answer | the line stands already; the first packets within the first second |
| A good network | the phone holds 60 to 70 ms of sound back |
| 300 ms, 8% lost, 64 kbit/s for 20 s | 6 and 8% filled in, 330 ms held back: about 0.7 to 0.8 s from mouth to ear by calculation, after 1.4 to 1.5 s in the trial |
| Gone for 8 s | both read it after 2.5 to 4 s, and hear each other again within 1 s of the return |
| Gone for longer | ended on both after 23 to 24 s, with «أعد الاتصال» and, when the panel holds a number, the team |
| A network without UDP | connected over TCP 4 s after the press, before the voice was needed |
| The app over there is ended | «تعذّر الوصول إلى أحمد» within 3 s, and a missed call when it is opened |
| Both press at once | one call |
| Refused; nobody answers | «لا يوجد رد»; after 46 s |
| The app behind another one, and the phone dark | it rings, the screen comes on, and dark during the talk changes nothing |
| An ordinary call that is taken | ours ends as `phone_call` |
| The captain's phone locked with a code and dark | it rings above the lock, «رد» keeps the page of the call there, dark and awake again changes nothing, and after «إنهاء» the lock stands in front again |
| One side hangs up | the other one reads «انتهت المكالمة» with the length for 2 s, and is back at the ride |

Two faults were found this way that no test had shown. A muted phone sent nothing at all, because the library stops the microphone with the track, and the other one read a lost network and would have ended the call after 20 seconds: `RealPhone` now mutes the microphone and sends silence. While the line was made anew the page said for some seconds that all was well (`line_health_test.dart` holds it now).

### The walk

Two phones with Android at one cable, both on Wi-Fi, two people, 2026-12-31. The voices met in a relay outside for these hours.

| What | Seen and heard |
| --- | --- |
| Both directions | connected through the relay outside; the other phone rings 0.1 to 0.3 s after the press; the first word is heard at once; nobody noticed a delay |
| Ear, loudspeaker, headset | the customer starts at the ear and the screen goes dark there, the captain starts on the loudspeaker, no echo with both on it. Bluetooth before and during the call, and taken off again. A headset with a cable was not at hand |
| Muting | the other one hears nothing, the call goes on |
| Locked and dark | rings, shakes, shows who; «رد», a dark screen while talking and «إنهاء» without unlocking, and the lock stands in front again |
| «Vibrate» and «silent» | shakes only; shows only. The owner wants it so |
| An ordinary call is taken | ours closes on both |
| The microphone refused, then allowed in the settings | understood, and the next call has sound |
| Wi-Fi off for 5 s | the talk comes back by itself |

**What it found, all repaired:**

- **Both microphones were open while it rang.** The library starts to record and to send for every line that may send as soon as the phones are connected, also without a voice put on it. The other side heard the room before «رد», and the phone lowered its ringing for it. The line is closed now until somebody speaks (`quiet_before_answer_test.dart`), and the log of both phones shows no recording and no playing before «رد», in both directions. On the side that is called it can only be closed after the local description stands: before that the library says yes and does nothing. Signal does the same with its own engine.
- **Breath and every small movement were loud.** The settings of the microphone had the names of a browser, which the library does not read, so the phone filtered instead of the engine, and a fixed gain lifted what was left. They have the right names now (`microphone.dart`), and what has no tone goes out softer (`Hush.kt`, Android). A whisper has no tone either and is softened too: the two people heard it soft and understood it.
- **The first call that comes in to somebody who has not allowed the microphone was silent for good.** The engine prepares the microphone when the line connects, fails, and never tries again. Such a phone connects with «رد» now; that one call begins a little later.
- **The dialler of the emergency button stood on top of our app.** Whoever came back over the icon stood in the dialler, or in a second copy of the app. It opens beside the app now.
- **The hidden bar of tabs could be seen behind the three buttons of a phone** (`floating_bar_test.dart`).
- **«تستطيع الحذف بعد غد 21:13» reads as the day after tomorrow**, and tomorrow was meant. The three texts about deleting an account say «ابتداءً من» now.

**The slices before it:**

| Slice | Seen on the phones |
| --- | --- |
| S-022 | A customer who paid 50 of 100: the report, a yes (the commission comes back) and a no; a correction that is given back and taken back; cash that goes back, confirmed and cancelled. Without internet the smaller amount is kept, also over a restart of the app, and arrives; the report is offered once the line is back |
| S-023 | The dialler with an invented number, a phone that moves behind it, «أنا بخير», the team that follows and closes. Without internet the alarm arrives once by itself, and also after the app was closed in between. The list of the phone for sharing opens with the link, and the link shows the ride in a browser |
| S-024 | Writing in both directions with the real keyboard, a message that waits for the line, the same conversation on both; a message to the team and its answer; the rating on the receipt |
| S-026 | A complaint about the amount, asked back, answered by the captain, money back, and the next ride with the discount: 50 in cash, 50 to the balance, commission of the whole price. Without internet a complaint is kept as a draft, also when the app is closed. A forgotten bag, found and handed over |
| S-027 | Three accounts on one phone, with the app deleted in between, stand under one signal; the program that makes up places gave its signal. Both apps delete an account and let the same number begin anew; without internet the customer app says that it cannot. «ماذا نحفظ ولماذا» with the largest text |

For S-027 the times of the invented rides were set back eight days in the trial database, because an account waits a day or a week after its last ride. The captain app was not seen deleting without internet: its open connection outlived the cut.

`HushTest.kt` is run by hand: `./gradlew :nawaina_mobile:testDebugUnitTest` in `apps/captain/android`.

### The plan (T0)

- **Data.** `calls` holds ride, both people, who called, and five times: began, rang, answered, ended, and how. One open call per ride is a unique index; an ended one never changes again, by trigger. `call_signals` holds what the two phones say to each other to connect, and the trigger that ends a call deletes it. `passed_on` holds what the team passed on. All ends are decided in the database: a conversation that closes ends its call in the same transaction, and the server looks every second for one that rang too long, so a restart loses nothing.
- **Privacy, the greatest risk.** The internet address of a phone stands in what WebRTC wants to exchange. The server therefore writes each of these messages anew from what it understood, and lets no line through that it does not know. It does not trust the app to leave the address out. The passwords for the relay are calculated from a secret of the server and never stored.
- **Two ways to connect were compared.** (1) Connect after «رد»: simple, and the first 2 to 8 seconds of every call are silent. (2) Connect while it rings, with the voice of the called phone added only after «رد». Taken: (2). That the called phone opens no microphone before «رد» stood here as proved and was wrong: see "The walk".
- **Two ways to know that the other phone is there were compared.** (1) The open connection that the server sees: at once, but a phone that lost its network looks present for up to 35 seconds. (2) The other phone says that it rings, within 2.5 seconds. Taken: (2), because only that is true.
- **Order.** Tests; database, server, relay; the panel; the connection in the apps; the pages; proof on an emulator with both apps.
- **To undo it:** `callsOpen` off hides all of it at once and is the state for real people anyway (L-10). The migration only adds; an older app sees nothing of it.
