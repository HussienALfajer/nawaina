# Nawaina · نوينا

A platform for getting around and travelling in Syria: taxis, coach seats, tours and Umrah trips, with an office system for the companies that sell them. It starts in Azaz and Aleppo.

**State:** product and rules documented; the skeleton is being built. The server and the admin panel run and are tested together.

| Start here | For |
| --- | --- |
| [دليل العمل مع Claude Code](docs/guide/claude-code-guide.ar.md) | The owner, in Arabic |
| [docs/README.md](docs/README.md) | The map of all documents |
| [CLAUDE.md](CLAUDE.md) | What Claude Code reads at the start of every session |
| [docs/roadmap.md](docs/roadmap.md) | What is built and what comes next |

## Run it

Needs Node.js 24, pnpm 12, Git and Docker, which must be running. Once after cloning:

```
pnpm install
pnpm --filter @nawaina/admin exec playwright install --only-shell chromium
```

Copy `.env.example` to `.env`. Then:

| Command | Does |
| --- | --- |
| `pnpm start` | Runs the database, the server and the admin panel on this computer and prints the addresses. Ctrl+C stops them; the data stays |
| `pnpm check` | Checks and tests everything. GitHub runs the same command before anything merges |
| `pnpm generate` | Rewrites the files made from the migrations and the server's code |

`node scripts/check.mjs` checks the documents and the setup alone, with nothing installed.
