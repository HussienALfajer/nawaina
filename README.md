# Nawaina · نوينا

A platform for getting around and travelling in Syria: taxis, coach seats, tours and Umrah trips, with an office system for the companies that sell them. It starts in Azaz and Aleppo.

**State:** product and rules documented; the skeleton is built. The server, the admin panel, the office system, the customer web version and both mobile apps (Android, and a virtual iPhone at GitHub) run and are tested together.

| Start here | For |
| --- | --- |
| [دليل العمل مع Claude Code](docs/guide/claude-code-guide.ar.md) | The owner, in Arabic |
| [docs/README.md](docs/README.md) | The map of all documents |
| [CLAUDE.md](CLAUDE.md) | What Claude Code reads at the start of every session |
| [docs/roadmap.md](docs/roadmap.md) | What is built and what comes next |

## Run it

Needs Node.js 24, pnpm 12, Git and Docker with Compose, which must be running. Works in PowerShell on Windows and on Linux. The mobile apps also need Android Studio, for its Android SDK and Java, and so does `pnpm check`; everything else works without it.

| Command | Does |
| --- | --- |
| `pnpm bootstrap` | Once after cloning: installs the packages, the browser for the tests, Flutter (about 2 GB, beside any other version on the computer) and the database, and makes `.env`. Names what it cannot install. Running it again is harmless |
| `pnpm start` | Runs the database, the server and the three web applications on this computer and prints the addresses. Ctrl+C stops them; the data stays |
| `pnpm phone customer`, `pnpm phone captain` | Installs the app on a phone connected by cable or a running emulator and opens it. It reaches the server of `pnpm start` through the cable |
| `pnpm phone pieces` | The same for the page that shows every piece of the screens in every state. It needs no server. On the computer it is the address with `/pieces` that `pnpm start` shows |
| `pnpm check` | Checks and tests everything except the mobile apps on a phone. GitHub runs the parts that a change can break, side by side, before it merges, and everything on `main` |
| `pnpm check:phone` | Uses both mobile apps on a running emulator, with a database and a server of their own. On a Mac with Xcode, `--iphone` uses a virtual iPhone instead. GitHub runs both |
| `pnpm ledger:check` | Recomputes every balance of the ledger from its lines and says whether all of them are right. Needs the database of `pnpm start`, and changes nothing |
| `pnpm staff:add <e-mail> --name "<name>" --role owner` | Makes an account for somebody who works for Nawaina and prints the link that opens it, once and for 24 hours. The other roles: `support`, `phoneAgent`, `captainReviewer`, `accountant` |
| `pnpm staff:reset <e-mail>` | For somebody who lost password or phone: ends their sessions and prints a new link |
| `pnpm staff:invented` | Says how to enter the admin panel on this computer as an invented owner, with the code of this moment. Only in development |
| `pnpm captain:add <number> --name "<name>"` | Makes an invented captain, who can enter the captain app. Only in development. The code that the app asks for stands in the window of `pnpm start` |
| `pnpm play` | Beside a running `pnpm start`: invented customers order and invented captains drive, until Ctrl+C, and the page «الرحلات» of the panel shows it. `--only captains` for a person who orders in the customer app, `--only customers` for a person who drives, `--speed 4` for quicker cars. Where no prices, borders and office address exist it enters those of the example, and an invented applicant and four invented captains (a paper that ends, a newer one, an appeal, another car) wait on the page «الكباتن». Only in development |
| `pnpm setting` | Changes a setting that has no field on a page. Asks for e-mail, password and code of an owner |
| `pnpm generate` | Rewrites the files made from the migrations, the server's code, the texts of the mobile apps and the look in `packages/brand` |

`node scripts/check.mjs` checks the documents and the setup alone, with nothing installed.
