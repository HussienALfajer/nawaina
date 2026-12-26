-- The connection check proved the chain from an application to the database (S-001). The sign-in does now.
drop table connection_checks;

-- Customers and captains, how they enter their app with a phone number, and what a customer agreed to
-- (F001, D-047, D-050, D-052). The same number may be a customer and a captain.
create table customers (
  id uuid primary key default uuidv7(),
  number text not null unique check (number ~ '^\+[1-9]\d{6,14}$'),
  first_name text not null check (first_name ~ '\S'),
  last_name text not null check (last_name ~ '\S'),
  gender text not null check (gender in ('man', 'woman')),
  -- Optional, for travel and Umrah.
  birth_date date check (birth_date >= '1900-01-01'),
  created_at timestamptz not null default clock_timestamp()
);
-- The photo and the car come with S-012 and S-014.
create table captains (
  id uuid primary key default uuidv7(),
  number text not null unique check (number ~ '^\+[1-9]\d{6,14}$'),
  first_name text not null check (first_name ~ '\S'),
  last_name text not null check (last_name ~ '\S'),
  created_at timestamptz not null default clock_timestamp()
);

-- Which text somebody agreed to, and when. Nobody rewrites that afterwards (INV-12).
create table consents (
  id bigint generated always as identity primary key,
  customer_id uuid not null references customers,
  version text not null check (version ~ '\S'),
  given_at timestamptz not null default clock_timestamp()
);
create function refuse_to_change_a_consent() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'A consent is never changed or deleted' using errcode = 'insufficient_privilege';
end
$$;
create trigger consents_are_fixed before update or delete or truncate on consents
  for each statement execute function refuse_to_change_a_consent();

create table sign_in_codes (
  id uuid primary key,
  number text not null,
  app text not null check (app in ('customer', 'captain')),
  -- With a key that is not in the database: a million codes are tried in a moment otherwise.
  code_hash bytea not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  -- INV-11: the request that asked for it.
  idempotency_key uuid not null unique,
  tries integer not null default 0 check (tries >= 0),
  -- INV-11: the last wrong try, so that the same one arriving again costs nothing.
  last_key uuid,
  ended_at timestamptz,
  ended_why text check (ended_why in ('used', 'replaced', 'tries')),
  -- INV-11: the request that used it, to recognise it when it arrives again.
  used_key uuid,
  -- What somebody without an account holds until the form about them is filled in.
  sign_up_hash bytea unique,
  sign_up_until timestamptz,
  signed_up_key uuid,
  constraint sign_in_codes_ended check ((ended_at is null) = (ended_why is null)),
  constraint sign_in_codes_used check ((used_key is null) = (ended_why is distinct from 'used')),
  constraint sign_in_codes_sign_up check ((sign_up_hash is null) = (sign_up_until is null)),
  constraint sign_in_codes_signed_up check (signed_up_key is null or sign_up_hash is not null)
);
-- A new code ends the old one, so there is never a second one.
create unique index sign_in_codes_one_open on sign_in_codes (number, app) where ended_at is null;
create index sign_in_codes_by_number on sign_in_codes (number, app, created_at desc);
create index sign_in_codes_old on sign_in_codes (created_at);

-- What the limits count (D-050). Rows older than two days are deleted.
create table sign_in_messages (
  id bigint generated always as identity primary key,
  -- Nothing, when somebody asked for a number that is no captain: that is counted, and not sent.
  number text,
  country_code text not null,
  -- A keyed hash, because an address says where somebody is.
  address_hash bytea not null,
  sent_at timestamptz not null default clock_timestamp()
);
create index sign_in_messages_by_number on sign_in_messages (number, sent_at);
create index sign_in_messages_by_address on sign_in_messages (address_hash, sent_at);
create index sign_in_messages_by_country on sign_in_messages (country_code, sent_at) where number is not null;
create index sign_in_messages_old on sign_in_messages (sent_at);

create table phone_sessions (
  id uuid primary key,
  token_hash bytea not null unique,
  customer_id uuid references customers,
  captain_id uuid references captains,
  created_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  ended_why text check (ended_why in ('other_phone', 'left')),
  -- Whose it is also says which app it is for.
  constraint phone_sessions_one_person check ((customer_id is null) <> (captain_id is null)),
  constraint phone_sessions_ended check ((ended_at is null) = (ended_why is null))
);
create unique index phone_sessions_one_per_customer on phone_sessions (customer_id) where ended_at is null;
create unique index phone_sessions_one_per_captain on phone_sessions (captain_id) where ended_at is null;

create function is_whole_number(value jsonb, lowest integer, highest integer) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(value) = 'number' and value::text ~ '^\d{1,7}$' then value::text::integer between lowest and highest
    else false
  end
$$;
alter table setting_changes
  add constraint setting_changes_sign_in_code_minutes
    check (name <> 'signInCodeMinutes' or is_whole_number(value, 1, 30)),
  add constraint setting_changes_sign_in_code_tries
    check (name <> 'signInCodeTries' or is_whole_number(value, 3, 10)),
  add constraint setting_changes_messages_per_number
    check (name <> 'messagesPerNumberPerDay' or is_whole_number(value, 1, 20)),
  add constraint setting_changes_codes_per_address
    check (name <> 'codesPerAddressPerHour' or is_whole_number(value, 1, 1000)),
  add constraint setting_changes_messages_per_country
    check (name <> 'messagesPerCountryPerDay' or is_whole_number(value, 0, 100000)),
  add constraint setting_changes_messages_to_syria
    check (name <> 'messagesToSyriaPerDay' or is_whole_number(value, 0, 100000));
insert into setting_changes (name, value, effective_at, reason) values
  ('signInCodeMinutes', '5', '-infinity', 'Starting value: 5 minutes (D-050)'),
  ('signInCodeTries', '5', '-infinity', 'Starting value: 5 wrong tries (D-050)'),
  ('messagesPerNumberPerDay', '5', '-infinity', 'Starting value: 5 messages (D-050)'),
  ('codesPerAddressPerHour', '20', '-infinity', 'Starting value: 20 codes, proposed in the spec of M1.1'),
  ('messagesPerCountryPerDay', '50', '-infinity', 'Starting value: 50 messages, proposed in the spec of M1.1'),
  ('messagesToSyriaPerDay', '500', '-infinity', 'Starting value: 500 messages, proposed in the spec of M1.1');

grant execute on function is_whole_number(jsonb, integer, integer) to nawaina_server;
-- Without the clocks: when something happened is the time of the database.
grant select, insert (number, first_name, last_name, gender, birth_date) on customers to nawaina_server;
grant select, insert (number, first_name, last_name) on captains to nawaina_server;
grant select, insert (customer_id, version) on consents to nawaina_server;
grant
  select,
  insert (id, number, app, code_hash, expires_at, idempotency_key),
  update (tries, last_key, ended_at, ended_why, used_key, sign_up_hash, sign_up_until, signed_up_key),
  delete
  on sign_in_codes to nawaina_server;
grant select, insert (number, country_code, address_hash), delete on sign_in_messages to nawaina_server;
grant select, insert (id, token_hash, customer_id, captain_id), update (ended_at, ended_why)
  on phone_sessions to nawaina_server;
