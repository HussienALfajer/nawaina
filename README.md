# Nawaina · نوينا

A platform for getting around and travelling in Syria: taxis, coach seats, tours and Umrah trips, with an office system for the companies that sell them. It starts in Azaz and Aleppo.

**State:** product and rules documented; the skeleton is being built. The server, the admin panel, the office system and the customer web version run and are tested together.

| Start here | For |
| --- | --- |
| [دليل العمل مع Claude Code](docs/guide/claude-code-guide.ar.md) | The owner, in Arabic |
| [docs/README.md](docs/README.md) | The map of all documents |
| [CLAUDE.md](CLAUDE.md) | What Claude Code reads at the start of every session |
| [docs/roadmap.md](docs/roadmap.md) | What is built and what comes next |

## Run it

Needs Node.js 24, pnpm 12, Git and Docker with Compose, which must be running. Works in PowerShell on Windows and on Linux.

| Command | Does |
| --- | --- |
| `pnpm bootstrap` | Once after cloning: installs the packages, the browser for the tests and the database, and makes `.env`. Names what it cannot install. Running it again is harmless |
| `pnpm start` | Runs the database, the server and the three web applications on this computer and prints the addresses. Ctrl+C stops them; the data stays |
| `pnpm check` | Checks and tests everything. GitHub runs the same command, its parts side by side, before anything merges |
| `pnpm generate` | Rewrites the files made from the migrations and the server's code |

`node scripts/check.mjs` checks the documents and the setup alone, with nothing installed.
