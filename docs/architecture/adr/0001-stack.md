# ADR-0001: Technology stack

**Status:** Proposed. The owner decides (Q-01). No code may be scaffolded before that.

## Context

- One owner builds everything through Claude Code, so fewer languages, strong types and checks that run in seconds matter more than fashion.
- Two mobile apps with live location in the background, one of them running all day on cheap Android phones.
- An office system on ordinary computers that must sell offline (F056) and print.
- Money and seats need real transactions and constraints.
- No Apple store in Syria, so iPhone users need a web version (LAW-10). Web pages must be light (F019).
- The owner already works with TypeScript, Flutter and PostgreSQL in other projects.

## Decision (proposed)

| Part | Choice | Why |
| --- | --- | --- |
| Repository | One monorepo with pnpm workspaces | One pull request can change the API and its users together, and Claude sees both sides |
| Server | TypeScript, NestJS, one deployable application split into modules | Transactions across rides, seats and money stay simple. Splitting into services can wait for a measured need |
| Database | PostgreSQL with PostGIS | Unique and exclusion constraints protect seats; transactions protect money; distance queries are built in |
| Background jobs | A queue inside PostgreSQL | A job and the data it depends on are saved together, with no second system to run |
| Live updates | WebSocket with a polling fallback | Works on restrictive networks. The server's state is the truth; a message only says "look again" |
| API contract | OpenAPI generated from the server, clients generated for Dart and TypeScript | An incompatible change fails the check instead of a user's phone |
| Customer and captain apps | Flutter | One code base for Android and iPhone, good right-to-left support |
| Customer web version | A small React site covering ordering, seats and tracking links | Much lighter to download than a Flutter web build |
| Office system and admin panel | React web applications; the office one installable and able to store data offline | Any computer, no installation problems, printing through the browser |
| Tests | Unit and property tests per package, API tests on a real PostgreSQL, end-to-end tests on the running web and mobile apps | A simulated database would hide exactly the errors that matter here |

Exact versions are chosen when scaffolding, from each project's current documentation, and pinned in the lock file. They are not written here.

## Alternatives

| Alternative | Why not |
| --- | --- |
| Native Kotlin and Swift | Two mobile code bases for one owner. Reconsider for the captain app if background location proves unreliable in the M1.1 field test |
| React Native | Would unify the language, but the owner's mobile experience is in Flutter |
| Microservices | Distributed transactions for seats and money, for no benefit at this size |
| Firebase or Supabase as the back end | Hosting location is a legal question (L-05), and availability inside Syria is uncertain |
| Flutter for the web surfaces too | Large first download, weaker printing and tables |

## Consequences

- Two languages, TypeScript and Dart. Shared rules live on the server; the apps show and never decide.
- Background location must be tested on real cheap phones in M1.1, before more is built on it.
- Whether each hosted service (push notifications, CDN, error tracking) works from inside Syria must be tested from there, not assumed.
