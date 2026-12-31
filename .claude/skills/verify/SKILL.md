---
name: verify
description: Start the real applications a change touches, use them like a person (a mistake and a lost connection included) and show the owner screenshots with a verdict. Use when a slice is built, before a pull request with visible behaviour, or when the owner asks «تحقق», «شغّل التطبيقات», «أرني أنه يعمل», «جرّبه بنفسك».
argument-hint: "[what to verify; without it, what the current branch changed]"
---

Find out whether it works for a person, and show it. Tests that pass are not the answer: this looks at the running applications.

## What to answer

A verdict in Arabic, the worst one that any application got, then one row per application: its own verdict, what you did, what you saw, its screenshot. The verdict is one of:

- **verified**: you saw every promised behaviour in every application the change touches;
- **failed**: name the application, what should have been there and what was there instead. One failed application is enough, and the change is not verified;
- **not checked**: say which part and why. An application that could not be started is not checked. Never put the result of `pnpm check` or `pnpm check:phone` in its place. For a mobile app before the walk of its milestone the answer is «not tried on a phone», with what the pictures and films showed and what went into the phone's list.

For each application the change touches:

1. Do what a person does, and read the result on the screen. Compare it with the texts in the spec, not with the code. Make a mistake too: press again while an answer is slow.
2. Confirm it behind the screen where something is saved: the row in the database, with the right content.
3. Go on after a failure: the other states and applications still need an answer.
4. For one web application at least, and on the walk for one mobile app: lose the connection, see the state for it, bring it back and recover without starting the application again.
5. Look at every screenshot before you use it. A screenshot of a loading screen or of another application proves nothing.

Without a named change, compare the branch with `main` to see what it touches. Something shared (`apps/server`, `packages/web`, `packages/mobile`) touches every application that uses it. Asked for the round trip without more, that is a sign-in in the admin panel, on the walk also in both mobile apps, and the logo with «قريبًا» in the other two.

A slice needs no phone and no emulator, whatever it touches (D-083). For a mobile app it shows the pictures of every state and the films of every new movement (below), its widget tests go through a slow and a lost connection, and GitHub's phones run the flows. What only a phone can show it writes into the list for the phone, in the file of the last slice of the milestone that has a mobile app.

That last slice works the whole list off in one walk, on the phone the owner lends:

| In the list | What is enough |
| --- | --- |
| Place, ringing, a dark screen, the app ended by the system, work without internet, a new permission, or both mobile apps at once | A whole ride: `pnpm try ride`, then `--offline`, and by hand what they do not cover. An emulator beside the phone only when both apps have to be seen at the same moment |
| A page or a movement | Open it once in the course of the ride, and compare it with its picture |

Send the screenshots with the file tool. They stay in the scratchpad or in `build/`, which Git ignores; never elsewhere in the project.

## Pictures and films of the mobile apps, without a phone

`pnpm pictures <group>` draws every state that the widget tests walk through, in seconds and also in the cloud: by day and by night, with the text twice as large by day and 1.3 times by night. `pnpm pictures films` draws every movement frame beside frame. Without a word it names the groups; the head of `scripts/pictures.mjs` explains the rest.

- Look at the sheets in `build/pictures/<group>` yourself, all of them for a page that is new or changed, before you show one.
- A page is drawn as somebody finds it: from its top, and with the keyboard open where the app itself moves it. What lies further down follows as `↓1`, `↓2`. So a button that is only on `↓1` is one that nobody sees at first.
- Pages hide each other, and a page drawn alone does not show it. Whatever a feature lets the server, the other person or the connection bring gets a line in `captain_meets_test.dart` or `customer_meets_test.dart`; that test fails by itself where the news is not seen.
- A new page appears there by itself when its test walks through `complete` of its file. A state apart gets `await picture(tester, '<name>')`. The four looks have `text × 1` and `text × 2` in the names of their tests; keep that, because the command chooses by it.
- They are the real pages with an invented Nawaina. The map is drawn, and what only a phone has is not there: its keyboard and camera, a sound, the dialler, how fast it is. That is what the list for the phone is for.

On Windows the owner can try both apps with the mouse: `pnpm window` opens them in the same invented Nawaina, with buttons for what somebody else would do. It needs no phone and no server, and shows a change of the code about a second later. It is for the owner's own tries and proves nothing.

## Your own copy of everything

The owner may have the project running, and their data must be the same afterwards. So start a second one beside it, with these variables in every command (`pnpm start`, `pnpm phone`, `docker compose`); they win over `.env`:

`COMPOSE_PROJECT_NAME=nawaina-verify POSTGRES_PORT=5540 SERVER_PORT=3500 ADMIN_PORT=3505 OFFICE_PORT=3506 CUSTOMER_WEB_PORT=3507 AGENT_PORT=3508 RELAY_PORT=3509`

| What | How |
| --- | --- |
| Server and web applications | `pnpm start` in the background; ready when it prints «Nawaina is running». Admin panel, office system, customer web version and the page of the agents are on the four ports above, `127.0.0.1` only |
| Database | `docker compose exec -T database psql -U nawaina_owner nawaina -c "select coalesce(c.number, k.number) as number, s.created_at, s.ended_why from phone_sessions s left join customers c on c.id = s.customer_id left join captains k on k.id = s.captain_id order by s.created_at desc limit 20"`: who came in on a phone, and why it ended |
| Entering a mobile app | Any invented Syrian number, such as 0944 000 123. The code appears in the output of `pnpm start`: «Code for +963… in the customer app: …». A captain exists after `pnpm captain:add 0933000456 --name "سامر الأحمد"`. A number gets five messages a day, so take another one after that |
| Entering the admin panel | `pnpm staff:invented` prints e-mail, password and the code of this moment. A code works once, so wait for the next one before entering again |
| Logs | The output of `pnpm start`; on the phone `adb logcat -d -s flutter` |
| Browser | The one of the tests: Playwright, 360 × 640. A script outside the project gets it with `createRequire('<project>/apps/admin/package.json')('@playwright/test')`. The browser pane of the app works too |
| Mobile apps | `pnpm phone customer --device emulator-5580`, then `captain`. Both stay installed side by side. Go on only after «✓ The app is open». When the command itself fails, that is a failed verdict; installing by hand may still show the rest |

## The owner's phone

The walk of a milestone is done here (D-061, D-083), and never without the owner's word in this conversation: it is somebody's own. No phone, or no word: answer «not checked» for the mobile apps, and leave auto-merge off for that last slice.

1. Build first, so that the phone is borrowed for minutes only: `pnpm phone captain --device <serial> --build-only`. The first build takes about five minutes.
2. `pnpm try borrow --device <serial>`. It refuses a phone that is locked, has another app open or has Nawaina on it already: then ask the owner, never go round it. The place of the phone is invented from now on, for every app on it.
3. `pnpm phone captain --device <serial>`, then `pnpm try` as below. It reads only Nawaina, and photographs and presses nothing while another app is in front, such as a call; after 30 seconds it gives up, and you wait until the owner has finished. A notification that slides in over Nawaina is not seen by it: ask the owner to switch on Do Not Disturb if they can, and look at every picture before you send it.
4. `pnpm try return --device <serial>`, also after a failure. Look yourself: no `com.nawaina` package, `appops get com.android.shell android:mock_location` says `default`, `adb reverse --list` has no line of ours.

Every `adb` command names the phone with `-s`. Change nothing else on it, neither size nor text nor dark mode: those pictures come from the widget tests. A command can change a setting on the way: `monkey` switched the turning of the screen on. `dumpsys settings` keeps the history of each. Its pictures stay in `build/try/`. The serial number and the model never enter the repository.

## An emulator

For both apps at once, or when the owner asks for one. Every `adb` command names it with `-s emulator-5580`.

- `adb` and `emulator` are in the Android SDK, usually not in the PATH: `$ANDROID_HOME`, or `%LOCALAPPDATA%\Android\Sdk`, or `~/Android/Sdk`, in `platform-tools` and `emulator`.
- Take any phone (not a television) from `emulator -list-avds` and start it so that nothing in it changes for good, in the background: `emulator -avd <name> -port 5580 -read-only -no-snapshot -no-window -no-audio`. Other projects use the same ones; `-read-only` allows two at once. When port 5580 is taken by another session, choose another even number. Ready when `adb shell getprop sys.boot_completed` prints `1`.
- In a cloud session neither a phone nor an emulator is there; what is verified there all the same is in `docs/process/claude-code.md`, "Cloud or this computer".
- It does not start: go on with the web applications and answer «not checked» for the mobile apps, with the reason.
- See: `adb exec-out screencap -p > file.png` in Git Bash. PowerShell 5 damages the file.
- Read and press: `adb exec-out uiautomator dump /dev/tty` gives every text (in `content-desc`) with its place in `bounds`; `adb shell input tap <x> <y>` presses its middle. Before pressing, the dump must show `package="com.nawaina.<app>"`. The first one after opening can be empty: ask again. Press the text that is whole the same, not one that holds the same words. Invisible marks (U+2066 to U+2069) surround numbers.
- In Git Bash put `MSYS_NO_PATHCONV=1` before `adb` commands with a path on the phone, or it turns `/dev/tty` into a Windows path.

## `pnpm try`: the walk as a command

Start the server with `pnpm start > build/try/start.log`, install the app with `pnpm phone captain --device emulator-5580`, and add the captain with `pnpm captain:add 0933000456 --name "سامر الأحمد"`. Then:

- `pnpm try enter --device emulator-5580` brings the captain from the number to work.
- `pnpm try ride --device emulator-5580` drives a whole ride with an invented customer, a wrong code included, in about a minute and a half. `--offline` cuts the line from the arrival to the cash. A picture of every state and one sheet are in `build/try/`.
- `pnpm try lead --device emulator-5580` drives to the customer and is led turn by turn: the whole way, another street, without internet. With `--minutes 20` it counts lost frames. That number counts only on an emulator started afresh with `-gpu host -memory 4096` and an app built with `pnpm phone captain --device … --profile`.
- `pnpm try commission --device emulator-5580` shows a ride that costs a commission, the pause and its end, with a captain whose balance is empty; `pnpm try money` shows the question of a shop; `pnpm try correct` a customer who paid less and cash that goes back to the captain, with `pnpm try team` in the part of the office. Nothing is taken until `pnpm try terms 200`, and `pnpm try terms free` goes back.
- `pnpm try phone --device … tap "…" shot name` and `pnpm try customer order`, `get`, `cancel`, `complain`, `lose`, `ask` are for what the ride does not cover.

The head of `scripts/try.mjs` names every step. When a slice adds a page or a state to the ride, add it there in the same pull request, instead of writing a script of your own. For a small phone: `adb shell wm size 720x1280` and `wm density 320`.

## Cutting the connection, and the other states

- **Mobile:** `adb reverse --remove tcp:3500`, then wait 8 seconds, because an open connection lives on; back with `adb reverse tcp:3500 tcp:3500`. Flight mode does not cut it, because the traffic goes through the cable.
- **Web:** `context.setOffline(true)` in Playwright, then `false`. Do not end the server for this: `pnpm start` ends everything when one part ends, and the page would load again when it returns.
- **Slow, lost or unexpected answer:** `page.route` in Playwright. On the phone a small proxy outside the project, reached with `adb reverse tcp:3500 tcp:<proxy>` and the same wait.
- **Database down:** `docker compose stop database`, then `docker compose up --detach --wait`. `pnpm start` survives it.

## Afterwards

Nothing you started may still run, also after a failure:

- `pnpm start`: Ctrl+C where you can send it. Otherwise find it from your port, because another `pnpm start` looks the same: in PowerShell `(Get-NetTCPConnection -LocalPort 3500 -State Listen).OwningProcess`, then its parents up to `node scripts/start.mjs`, and `taskkill /PID <pid> /T /F` there; on Linux `ss -ltnp` shows the process, and `kill` on `node scripts/start.mjs` ends the rest. Then `docker compose stop` with the variables above. The database volume of `nawaina-verify` stays for the next time; it holds nothing of the owner's.
- The emulator: `adb -s emulator-5580 emu kill`, only the one you started.
- The `adb` service stays: other sessions use the same one. Gradle ends by itself after a minute.
- Then look: your ports do not answer, `docker ps` shows no `nawaina-verify`, `git status` shows no new file.

## Gotchas

Grown from real failures.

- Two sessions on this computer can use emulators at the same time. Look at `adb devices` before you choose a port.
- An emulator that crashes twice is the wrong system image, not bad luck: take an older Android instead of trying settings.
- The screen reader cannot be steered through `adb`: taps and keys pass it by. Take names and order from the `uiautomator` dump and the presses from the widget tests, and say that nobody has tried it by hand.
- After `TaskStop` on `pnpm start`, its server can live on and answer with the old code. Look at the port before you start again.
- The acceptance tests of the server run what was built last. Build `apps/server` first, or a new test fails for the wrong reason.
- After `adb reverse --remove` an open connection can live on for much longer than 8 seconds. Wait until the page says «بلا إنترنت» before you call something offline (S-014).
- `adb` types no Arabic. Make the invented customer over the API (`sign-in/codes`, `sign-in/sessions`, `me`) and sign in with the number; the same account on a second phone signs the first one out.
- A phone may take the invented place away by itself within seconds. `pnpm try` brings it back while it runs; between two commands the real place can come through (D-061).
- Whoever lends a phone may still use it: on the first walk a call came in the middle. Tell the owner before you borrow it and when you have given it back.
- A phone that was laid on its side turns the page, and `pnpm try` no longer finds what it looks for: a dump with places beyond the width says so. Ask for it to stand upright before you borrow it (S-021).
- Long runs (eight hours at work) begin after the last change to the app, or they count for nothing.
