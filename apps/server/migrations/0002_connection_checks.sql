-- Scaffolding: the first slice of M1.1 removes this table (docs/backlog.md).
create table connection_checks (
  id uuid primary key default uuidv7(),
  -- Read aloud by people. Gaps are allowed.
  number integer not null generated always as identity unique,
  -- INV-11: a repeated request finds the record of the first one.
  idempotency_key uuid not null unique,
  app text not null check (app in ('customer', 'captain', 'customer-web', 'office', 'admin')),
  received_at timestamptz not null default now()
);

-- Every migration names the rights the server needs. There is no default on purpose:
-- a ledger must not be updatable because someone forgot to take a right away (ADR-0003).
grant select, insert on connection_checks to nawaina_server;
