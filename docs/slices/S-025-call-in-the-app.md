# S-025: Customer and captain call each other inside the app

- **Status:** ready
- **Milestone:** M1.4
- **Features:** F011
- **Rules:** RIDE-35, RIDE-36, RIDE-40, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 13 to 16 of what the tests prove
- **Depends on:** S-024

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

## Out of scope

- Ringing of a closed app, and the calling screen of iPhone and Android: M1.6.
- Real people before L-10.

## Notes

- Needs two phones on Syrian mobile internet for AC-1; the owner arranges them.
- What was tried before, and the settings that worked: "The trial of calls" in the spec.
