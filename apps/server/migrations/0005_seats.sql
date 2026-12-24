-- The seat record (ADR-0002): one seat of a departure has one owner at a time, for each segment.

-- Lets the constraint below compare IDs and texts together with ranges.
create extension if not exists btree_gist;

-- **P** in docs/domain/coach.md: a starting value to test, not a decision.
alter table setting_changes add constraint setting_changes_seat_hold_minutes check (
  name <> 'seatHoldMinutes' or (jsonb_typeof(value) = 'number' and value::text ~ '^[1-9]\d{0,3}$')
);
insert into setting_changes (name, value, effective_at, reason)
values ('seatHoldMinutes', '10', '-infinity', 'Starting value: 10 minutes (proposed, COACH-2)');

-- M2.1 adds the company, line, coach and time.
create table departures (
  id uuid primary key default uuidv7(),
  -- Aleppo, Homs, Damascus has two: 1 and 2 (COACH-14).
  segment_count integer not null check (segment_count >= 1)
);

-- The real map of the coach (COACH-7).
create table departure_seats (
  departure_id uuid not null references departures,
  -- As it is written on the seat.
  seat text not null check (seat ~ '\S'),
  -- Holds nothing. PostgreSQL lets a role lock a row only when it may update one of its columns, and
  -- the server must never be able to rename a seat.
  for_locking boolean,
  primary key (departure_id, seat)
);

-- INV-11: what each request asked for, to recognise it when it arrives again.
create table seat_requests (
  key uuid primary key,
  asked jsonb not null check (jsonb_typeof(asked) = 'object'),
  saved_at timestamptz not null default clock_timestamp()
);

create table seat_claims (
  id uuid primary key default uuidv7(),
  departure_id uuid not null,
  seat text not null,
  -- Aleppo to Homs is [1,2).
  segments int4range not null check (coalesce(lower(segments) >= 1, false) and not upper_inf(segments)),
  -- `available` is not stored: it means that no claim is valid now.
  state text not null
    check (state in ('held', 'awaiting_payment', 'payment_submitted', 'sold', 'blocked', 'allotted')),
  channel text not null check (channel in ('app', 'counter', 'phone', 'device')),
  holder_type text not null check (holder_type in ('customer', 'office', 'device')),
  -- Never a name (Q-19).
  holder_id uuid not null,
  -- From the claim to its end. A claim that ran out simply lies in the past, and nothing has to clean up.
  valid tstzrange not null,
  released_at timestamptz,
  request_key uuid not null references seat_requests,
  foreign key (departure_id, seat) references departure_seats,
  -- COACH-1. The server locks the seats and looks first; this is for code that forgets it.
  constraint seat_claims_one_owner
    exclude using gist (departure_id with =, seat with =, segments with &&, valid with &&),
  -- COACH-3: time ends only what is unpaid. The rest ends when somebody releases it, at that moment:
  -- a release dated in the future would be an end by time.
  constraint seat_claims_end check (
    coalesce(isempty(valid) or isfinite(lower(valid)), false) and
    coalesce(released_at <= clock_timestamp(), true) and
    case
      when released_at is not null then isempty(valid) or coalesce(upper(valid) = released_at, false)
      when state in ('held', 'awaiting_payment', 'blocked') then coalesce(isfinite(upper(valid)), false)
      else upper_inf(valid)
    end
  ),
  constraint seat_claims_allotted_to_a_device check (state <> 'allotted' or holder_type = 'device')
);
create index seat_claims_request on seat_claims (request_key);

-- INV-9. Running out leaves no line: it follows from the end that was set.
create table seat_claim_changes (
  number bigint generated always as identity primary key,
  claim_id uuid not null references seat_claims,
  request_key uuid not null references seat_requests,
  from_state text not null check (
    from_state in ('available', 'held', 'awaiting_payment', 'payment_submitted', 'sold', 'blocked', 'allotted')),
  to_state text not null check (
    to_state in ('available', 'held', 'awaiting_payment', 'payment_submitted', 'sold', 'blocked', 'allotted')),
  changed_at timestamptz not null default clock_timestamp(),
  maker_type text not null check (maker_type in ('customer', 'employee', 'device', 'system')),
  maker_id uuid,
  channel text not null check (channel in ('app', 'counter', 'phone', 'device')),
  reason text,
  unique (request_key, claim_id),
  constraint seat_claim_changes_maker check ((maker_type = 'system') = (maker_id is null)),
  -- COACH-11: a block has a name and a reason.
  constraint seat_claim_changes_block
    check (to_state <> 'blocked' or (maker_type = 'employee' and coalesce(reason ~ '\S', false))),
  constraint seat_claim_changes_reason check (
    not (to_state = 'available' and maker_type = 'employee') or coalesce(reason ~ '\S', false))
);
create index seat_claim_changes_of_claim on seat_claim_changes (claim_id, number);

-- Departures and maps are made in M2.1, which brings the right to add them.
grant select on departures, departure_seats, seat_requests, seat_claims, seat_claim_changes to nawaina_server;
grant update (for_locking) on departure_seats to nawaina_server;
grant insert (key, asked) on seat_requests to nawaina_server;
grant insert (departure_id, seat, segments, state, channel, holder_type, holder_id, valid, request_key)
  on seat_claims to nawaina_server;
grant update (state, valid, released_at) on seat_claims to nawaina_server;
-- Without changed_at: when it happened is the clock of the database.
grant insert (claim_id, request_key, from_state, to_state, maker_type, maker_id, channel, reason)
  on seat_claim_changes to nawaina_server;
