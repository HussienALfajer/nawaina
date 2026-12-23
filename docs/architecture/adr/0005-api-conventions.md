# ADR-0005: Conventions of the API

**Status:** Proposed. Comes with the [M0.2 spec](../../specs/M0.2-skeleton.md) and is accepted when the owner approves it. Needed before S-001.

## Context

An app installed on a phone stays there for years, and many people here update rarely because data is expensive. Whatever the first published version expects from the server must keep working, so these conventions are cheap to choose now and expensive to change after the first store upload. The network is weak: a request can arrive twice, or its answer can be lost (INV-11).

## Decision

1. **Version in the path.** Every address starts with `/v1`. Inside a version we only add. Removing or renaming something means a new version beside the old one.
2. **Tolerant clients.** A client ignores fields it does not know, and treats an unknown value of a list of choices as "unknown" instead of failing.
3. **Safe repetition.** Every request that writes carries an `Idempotency-Key` header: a UUID the client makes once per intention of the user and reuses for every retry of it. The server saves the key in the same transaction as the effect, under a unique constraint. The same key with the same content returns the first result; the same key with other content is refused with `409` and `idempotency_key_reused`. A missing or malformed key is refused with `400` and `validation_failed`.
4. **One error shape.** `application/problem+json` (RFC 9457) with two extra fields: `code`, a stable word such as `database_unavailable`, and `requestId`. The clients choose the Arabic text from `code`; the server sends no text meant for users. An unknown code shows the general message with the `requestId`.
5. **Request ID.** The server makes one for each request, returns it in the `X-Request-Id` header and writes it in every log line. Logs never hold request bodies or personal data.
6. **Time.** Moments travel as ISO 8601 in UTC ending in `Z`, and are stored as `timestamptz`. The clients show them in the `Asia/Damascus` zone, never the phone's own zone. A calendar date without a time stays a plain date.
7. **Identifiers.** UUID version 7, made by the database. A number that people read aloud is a separate field.
8. **Names.** `camelCase` in JSON, `snake_case` in the database.
9. **The contract is a file.** The server's code generates the OpenAPI document, and the TypeScript and Dart clients are generated from it. All three are committed, and the check fails when they differ from what the code would generate. Nobody writes a request by hand.

## Alternatives

| Alternative | Why not |
| --- | --- |
| Version in a header | Invisible in logs and links, and easily forgotten in one client |
| The server sends Arabic error text | The wording could not follow the screen, and other languages (F100) would need server changes. Rule: text lives in the translation files |
| A client written by hand | It drifts from the server without anybody noticing until a phone fails |
| GraphQL or gRPC | More machinery, harder to inspect on a bad network, no benefit for five clients we own |

## Consequences

- Money and seats (M0.4) build on point 3; MON-13 needs nothing more on the wire.
- Compatibility between versions must be tested, not assumed. The clients carry a test that feeds them an answer with an unknown field and an unknown value (S-002 and S-003).
- Point 9 notices forgotten generated files, not a change that breaks point 1. Comparing the contract with the published one is needed before the first store upload ([backlog](../../backlog.md)); until then no phone depends on it.
- When a published version must be retired, a way to tell the user to update is needed. It belongs to the first store release, not here.
