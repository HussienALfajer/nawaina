-- S-012: a ride from the order to the cash (F004, F006, F007, F012, RIDE-1 to RIDE-37). The server decides
-- who may do what; what must never happen, the database refuses by itself.

-- The invented captains that are here already get an invented car. Real ones come in M1.2.
alter table captains
  add column vehicle_type text not null default 'taxi' check (vehicle_type in ('taxi', 'private')),
  add column model text not null default 'كيا ريو' check (model ~ '\S' and length(model) <= 40),
  add column colour text not null default 'أصفر' check (colour ~ '\S' and length(colour) <= 20),
  add column plate text not null default 'حلب 000000' check (plate ~ '\S' and length(plate) <= 20),
  add column is_active boolean not null default true;
alter table captains
  alter column vehicle_type drop default, alter column model drop default,
  alter column colour drop default, alter column plate drop default;

create table photos (
  captain_id uuid primary key references captains,
  -- WebP, small enough for a slow connection.
  picture bytea not null check (
    octet_length(picture) between 13 and 200 * 1024
    and substring(picture from 1 for 4) = 'RIFF' and substring(picture from 9 for 4) = 'WEBP'
  )
);

-- INV-11: what each writing request of a phone did, to recognise it when it arrives again. Without what
-- was asked, which may hold a place or a code: its hash is enough to compare.
create table phone_requests (
  key uuid primary key,
  person_id uuid not null,
  -- Nothing, for an order that was given up before it arrived.
  asked_hash bytea,
  outcome jsonb not null,
  saved_at timestamptz not null default clock_timestamp()
);
create index phone_requests_old on phone_requests (saved_at);

-- RIDE-5: the only definition of a price for the database, the same as fare() in the server. In 3,000ths of
-- a minor unit, which metres and seconds divide without a rest, and rounded once.
create function fare_of(
  opening bigint, km_inside bigint, km_outside bigint, minute bigint, minimum bigint,
  metres_inside integer, metres_outside integer, seconds integer
) returns bigint
language sql immutable set search_path = ''
return greatest(
  minimum,
  (2 * (opening * 3000 + km_inside * metres_inside * 3 + km_outside * metres_outside * 3 + minute * seconds * 50)
    + 3000000) / 6000000 * 1000
);

-- What a customer was shown, with everything it was made of, so that it can be calculated again (MON-5).
create table ride_quotes (
  id uuid primary key default uuidv7(),
  customer_id uuid not null references customers,
  vehicle_type text not null check (vehicle_type in ('taxi', 'private')),
  from_place geography(point, 4326) not null,
  from_name text check (from_name ~ '\S' and length(from_name) <= 80),
  to_place geography(point, 4326) not null,
  to_name text check (to_name ~ '\S' and length(to_name) <= 80),
  tariff_id uuid not null references tariffs,
  period_id uuid not null references tariff_periods,
  city_border_id uuid not null references city_areas,
  service_area_id uuid not null references city_areas,
  opening bigint not null,
  km_inside bigint not null,
  km_outside bigint not null,
  minute bigint not null,
  minimum bigint not null,
  -- The whole way, the driven part of a ride under way included.
  metres_inside integer not null,
  metres_outside integer not null,
  seconds integer not null,
  driven_inside integer not null default 0 check (driven_inside between 0 and metres_inside),
  driven_outside integer not null default 0 check (driven_outside between 0 and metres_outside),
  driven_seconds integer not null default 0 check (driven_seconds between 0 and seconds),
  -- From where the driven part ends.
  line geography(linestring, 4326) not null,
  turns jsonb not null,
  -- What a stop costs along that line, for a phone without internet (RIDE-37).
  price_along jsonb not null,
  price bigint not null check (price > 0),
  -- A new destination of this ride (RIDE-3): made after this price, before or after the start.
  ride_id uuid,
  after_price_id bigint,
  after_start boolean,
  created_at timestamptz not null default clock_timestamp(),
  ends_at timestamptz not null,
  declined_at timestamptz,
  constraint ride_quotes_price_is_the_tariff check (price = fare_of(
    opening, km_inside, km_outside, minute, minimum, metres_inside, metres_outside, seconds
  )),
  constraint ride_quotes_of_a_ride check (num_nonnulls(ride_id, after_price_id, after_start) in (0, 3))
);
create index ride_quotes_old on ride_quotes (ends_at);

create table rides (
  id uuid primary key default uuidv7(),
  -- What people say on the phone: N-1041.
  number bigint generated always as identity (start with 1001) unique,
  customer_id uuid not null references customers,
  captain_id uuid references captains,
  -- The one that the order used (sentence 12 of the spec: never twice).
  quote_id uuid not null unique references ride_quotes,
  vehicle_type text not null check (vehicle_type in ('taxi', 'private')),
  from_place geography(point, 4326) not null,
  from_name text,
  to_place geography(point, 4326) not null,
  to_name text,
  note text check (note ~ '\S' and length(note) <= 200),
  state text not null default 'searching' check (state in (
    'searching', 'accepted', 'arrived', 'in_progress', 'completed', 'no_car', 'no_show', 'cancelled'
  )),
  -- Since when, by the time at which it happened.
  state_since timestamptz not null default clock_timestamp(),
  -- Rises with everything a phone can see, so that a phone ignores an older answer.
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  -- The search for a captain. A withdrawal starts a new one.
  search integer not null default 1,
  search_ends_at timestamptz not null,
  round integer not null default 0,
  -- When a server has to look at this ride again. In the database, so that a restart forgets nothing.
  next_step_at timestamptz,
  -- Encrypted: the customer's phone shows it again after a restart, and a copy of the database does not.
  start_code bytea,
  code_tries integer not null default 0 check (code_tries >= 0),
  -- After a code died nothing is looked at for a moment, or many tries at once would eat many codes.
  code_waits_until timestamptz,
  arrival_seconds integer check (arrival_seconds >= 0),
  arrival_asked_at timestamptz,
  -- «هل أنت في سيارته؟»
  question text check (question in ('in_his_car')),
  stop_reason text check (stop_reason in ('customer_wants_out', 'car_broken')),
  is_stop_disputed boolean not null default false,
  received bigint check (received between 0 and 100000000000),
  ended_by text check (ended_by in ('customer', 'captain', 'system')),
  -- What the staff should look at.
  marks text[] not null default '{}',
  constraint rides_captain check (case
    when state in ('accepted', 'arrived', 'in_progress', 'completed', 'no_show') then captain_id is not null
    when state in ('searching', 'no_car') then captain_id is null
    else true end),
  constraint rides_start_code check ((start_code is not null) = (state in ('accepted', 'arrived'))),
  constraint rides_received check ((received is not null) = (state = 'completed')),
  constraint rides_searching check ((next_step_at is not null) = (state = 'searching')),
  constraint rides_ended check (
    (ended_by is not null) = (state in ('completed', 'no_car', 'no_show', 'cancelled'))
  ),
  constraint rides_dispute check (stop_reason is not null or not is_stop_disputed),
  -- Also after the end: the start and the end of a phone without internet may arrive together.
  constraint rides_question check (question is null or state in ('in_progress', 'completed'))
);
-- INV-1 for a car and its driver: nobody is in two rides.
create unique index rides_one_active_per_customer on rides (customer_id)
  where state in ('searching', 'accepted', 'arrived', 'in_progress');
create unique index rides_one_active_per_captain on rides (captain_id)
  where state in ('accepted', 'arrived', 'in_progress');
create index rides_of_a_customer on rides (customer_id, created_at desc);
create index rides_of_a_captain on rides (captain_id, created_at desc);
create index rides_by_time on rides (created_at desc);
create index rides_next_step on rides (next_step_at) where next_step_at is not null;
alter table ride_quotes add constraint ride_quotes_ride foreign key (ride_id) references rides;
create index ride_quotes_of_a_ride on ride_quotes (ride_id) where ride_id is not null;

create function check_ride_step() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- What may still be written beside a ride that has ended.
  beside constant text[] := '{version,marks,is_stop_disputed,question}';
begin
  if tg_op = 'INSERT' then
    if new.state <> 'searching' then
      raise exception 'A ride begins with the search' using errcode = 'check_violation', constraint = 'rides_step';
    end if;
    return new;
  end if;
  if old.state in ('completed', 'no_car', 'no_show', 'cancelled')
    and to_jsonb(new) - beside is distinct from to_jsonb(old) - beside then
    raise exception 'A ride that has ended stays as it ended'
      using errcode = 'check_violation', constraint = 'rides_step';
  end if;
  if new.state <> old.state and (old.state, new.state) not in (
    ('searching', 'accepted'), ('searching', 'no_car'), ('searching', 'cancelled'),
    ('accepted', 'arrived'), ('accepted', 'searching'), ('accepted', 'cancelled'),
    ('arrived', 'in_progress'), ('arrived', 'no_show'), ('arrived', 'searching'), ('arrived', 'cancelled'),
    ('in_progress', 'completed'), ('in_progress', 'cancelled')
  ) then
    raise exception 'A ride does not go from % to %', old.state, new.state
      using errcode = 'check_violation', constraint = 'rides_step';
  end if;
  if (new.customer_id, new.quote_id, new.number, new.created_at)
    is distinct from (old.customer_id, old.quote_id, old.number, old.created_at) then
    raise exception 'A ride keeps its customer and its quote'
      using errcode = 'check_violation', constraint = 'rides_step';
  end if;
  return new;
end
$$;
create trigger rides_step before insert or update on rides for each row execute function check_ride_step();

-- What the customer owes, the last one counts. INV-2: it rises only with a quote that the customer agreed to.
create table ride_prices (
  id bigint generated always as identity primary key,
  ride_id uuid not null references rides,
  why text not null check (why in ('order', 'destination', 'stopped')),
  price bigint not null check (price >= 0 and price % 1000 = 0),
  quote_id uuid unique references ride_quotes,
  created_at timestamptz not null default clock_timestamp(),
  constraint ride_prices_quote check ((quote_id is null) = (why = 'stopped'))
);
create index ride_prices_of_a_ride on ride_prices (ride_id, id desc);
create unique index ride_prices_one_order on ride_prices (ride_id) where why = 'order';

create function check_ride_price() returns trigger
language plpgsql set search_path = 'public' as $$
declare
  last_price bigint := (select price from ride_prices where ride_id = new.ride_id order by id desc limit 1);
  is_right boolean;
begin
  is_right := case new.why
    when 'order' then last_price is null and exists (
      select from rides r join ride_quotes q on q.id = r.quote_id
      where r.id = new.ride_id and q.id = new.quote_id and q.price = new.price)
    when 'destination' then last_price is not null and exists (
      select from ride_quotes q
      where q.id = new.quote_id and q.ride_id = new.ride_id and q.price = new.price and q.declined_at is null)
    else new.price <= last_price
  end;
  if is_right is not true then
    raise exception 'The customer has not agreed to this price'
      using errcode = 'check_violation', constraint = 'ride_prices_agreed';
  end if;
  return new;
end
$$;
create trigger ride_prices_agreed before insert on ride_prices
  for each row execute function check_ride_price();

-- One line for everything that happened, by the time at which it did and the one at which we heard of it.
create table ride_events (
  id bigint generated always as identity primary key,
  ride_id uuid not null references rides,
  kind text not null check (kind ~ '^[a-z_]+$'),
  -- Both only when the state changed. The first one comes from nowhere.
  from_state text,
  to_state text,
  made_by text not null check (made_by in ('customer', 'captain', 'system')),
  captain_id uuid references captains,
  happened_at timestamptz not null default clock_timestamp(),
  received_at timestamptz not null default clock_timestamp(),
  place geography(point, 4326),
  accuracy real,
  -- Never a code, a name or a phone number.
  details jsonb not null default '{}'
);
create index ride_events_of_a_ride on ride_events (ride_id, id);

create table ride_offers (
  id uuid primary key default uuidv7(),
  ride_id uuid not null references rides,
  search integer not null,
  round integer not null,
  captain_id uuid not null references captains,
  sent_at timestamptz not null default clock_timestamp(),
  ends_at timestamptz not null,
  -- By road to the customer, as it was then.
  metres integer not null check (metres >= 0),
  seconds integer not null check (seconds >= 0),
  answer text check (answer in ('accepted', 'refused', 'missed', 'taken', 'cancelled')),
  answered_at timestamptz,
  -- Accepted, and gave the ride back. Whoever did is not asked for it again.
  withdrew boolean not null default false,
  constraint ride_offers_ends check (ends_at > sent_at),
  constraint ride_offers_answered check ((answer is null) = (answered_at is null)),
  constraint ride_offers_withdrew check (not withdrew or answer = 'accepted'),
  constraint ride_offers_once_per_search unique (ride_id, search, captain_id)
);
create unique index ride_offers_one_open_per_captain on ride_offers (captain_id) where answer is null;
create index ride_offers_of_a_captain on ride_offers (captain_id, sent_at desc);

create table captain_work (
  captain_id uuid primary key references captains,
  -- Nothing while off work.
  at_work_since timestamptz,
  place geography(point, 4326),
  accuracy real,
  -- When the phone was there, by our clock.
  place_at timestamptz,
  -- The last time this phone sent anything.
  heard_at timestamptz not null default clock_timestamp(),
  -- Offers in a row without any answer, and since when «هل ما زلت هنا؟» is asked.
  missed integer not null default 0,
  asked_at timestamptz,
  constraint captain_work_place check (num_nonnulls(place, place_at) in (0, 2)),
  constraint captain_work_asked check (asked_at is null or at_work_since is not null)
);
create index captain_work_places on captain_work using gist (place) where at_work_since is not null;
create index captain_work_asked_at on captain_work (asked_at) where asked_at is not null;

-- When the phone of the captain was heard during a ride, and where it was.
create table ride_track (
  id bigint generated always as identity primary key,
  ride_id uuid not null references rides,
  captain_id uuid not null references captains,
  place geography(point, 4326),
  accuracy real,
  happened_at timestamptz not null default clock_timestamp(),
  received_at timestamptz not null default clock_timestamp()
);
create index ride_track_of_a_ride on ride_track (ride_id, id);
create function check_ride_track() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if not exists (
    select from rides where id = new.ride_id and captain_id = new.captain_id
      and state in ('accepted', 'arrived', 'in_progress')
  ) then
    raise exception 'Nobody is followed outside a ride'
      using errcode = 'check_violation', constraint = 'ride_track_active';
  end if;
  return new;
end
$$;
create trigger ride_track_active before insert on ride_track for each row execute function check_ride_track();

-- The rights below already refuse the server. This also stops the hand of the owner of the tables.
create function refuse_to_change_a_ride_line() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'What happened on a ride, and what it costs, is never changed or deleted'
    using errcode = 'insufficient_privilege';
end
$$;
create trigger ride_prices_are_fixed before update or delete or truncate on ride_prices
  for each statement execute function refuse_to_change_a_ride_line();
create trigger ride_events_are_fixed before update or delete or truncate on ride_events
  for each statement execute function refuse_to_change_a_ride_line();
create function check_quote_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if to_jsonb(new) - 'declined_at' is distinct from to_jsonb(old) - 'declined_at' or old.declined_at is not null then
    raise exception 'A quote is never changed' using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;
create trigger ride_quotes_are_fixed before update on ride_quotes
  for each row execute function check_quote_change();

-- Every server hears whose phone has something new to see (live.ts). The database says so itself, so that
-- no change can forget it. Only the ID of a person, no word about what happened.
create function tell_about_a_ride() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- What a captain does not have to hear about their own phone.
  own constant text[] := '{version,arrival_seconds,arrival_asked_at,next_step_at}';
begin
  if tg_op = 'UPDATE' and new.version = old.version then return null; end if;
  perform pg_notify('live', new.customer_id::text);
  if tg_op = 'UPDATE' and to_jsonb(new) - own is distinct from to_jsonb(old) - own then
    perform pg_notify('live', captain::text)
      from (select new.captain_id union select old.captain_id) as both_captains (captain)
      where captain is not null;
  end if;
  return null;
end
$$;
create trigger rides_live after insert or update on rides for each row execute function tell_about_a_ride();
create function tell_about_an_offer() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.captain_id::text);
  return null;
end
$$;
create trigger ride_offers_live after insert or update on ride_offers
  for each row execute function tell_about_an_offer();
create trigger captain_work_live after update on captain_work for each row
  when ((old.at_work_since is null) <> (new.at_work_since is null) or (old.asked_at is null) <> (new.asked_at is null))
  execute function tell_about_an_offer();
create function tell_about_a_session() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', coalesce(new.customer_id, new.captain_id)::text);
  return null;
end
$$;
create trigger phone_sessions_live after update on phone_sessions
  for each row execute function tell_about_a_session();

alter table setting_changes add constraint setting_changes_of_the_rides check (
  case name
    when 'positionFreshSeconds' then is_whole_between(value, 10, 300)
    when 'offerGraceSeconds' then is_whole_between(value, 0, 10)
    when 'shortestOfferSeconds' then is_whole_between(value, 1, 30)
    when 'missedOffersBeforeAsking' then is_whole_between(value, 1, 20)
    when 'stillHereMinutes' then is_whole_between(value, 1, 30)
    when 'nearMetres' then is_whole_between(value, 30, 1000)
    when 'quoteMinutes' then is_whole_between(value, 1, 30)
    when 'destinationQuoteSeconds' then is_whole_between(value, 20, 300)
    when 'resendOrderMinutes' then is_whole_between(value, 1, 15)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('positionFreshSeconds', '30', '-infinity', 'Starting value: 30 seconds (D-055)'),
  ('offerGraceSeconds', '2', '-infinity', 'Starting value: 2 seconds (D-055)'),
  ('shortestOfferSeconds', '5', '-infinity', 'Starting value: 5 seconds (D-055)'),
  ('missedOffersBeforeAsking', '2', '-infinity', 'Starting value: 2 offers (D-055)'),
  ('stillHereMinutes', '2', '-infinity', 'Starting value: 2 minutes (D-055)'),
  ('nearMetres', '150', '-infinity', 'Starting value: 150 m (D-055)'),
  ('quoteMinutes', '5', '-infinity', 'Starting value: 5 minutes (D-055)'),
  ('destinationQuoteSeconds', '60', '-infinity', 'Starting value: 60 seconds (proposed in S-012)'),
  ('resendOrderMinutes', '2', '-infinity', 'Starting value: 2 minutes (D-055)');

alter table audit_log drop constraint audit_log_what, add constraint audit_log_what check (
  case action
    when 'signed_in' then kind = 'access' and staff_id is not null
    when 'signed_out' then kind = 'access' and staff_id is not null
    when 'link_made' then kind = 'access' and subject is not null
    when 'refused' then kind = 'access' and staff_id is not null and subject is not null
    -- On the page the owner sees both values and says no reason. A command asks for one.
    when 'setting_changed' then kind = 'settings' and staff_id is not null and subject is not null
      and old is not null and new is not null and (channel = 'panel' or coalesce(reason ~ '\S', false))
    when 'landmark_added' then kind = 'city' and staff_id is not null and subject is not null and new is not null
    when 'landmark_confirmed' then
      kind = 'city' and staff_id is not null and subject is not null and old is not null and new is not null
    when 'landmark_renamed' then
      kind = 'city' and staff_id is not null and subject is not null and old is not null and new is not null
    when 'landmark_changed' then
      kind = 'city' and staff_id is not null and subject is not null and old is not null and new is not null
    when 'landmark_hidden' then
      kind = 'city' and staff_id is not null and subject is not null and old is not null and new is not null
    when 'tariff_approved' then kind = 'city' and staff_id is not null and subject is not null and new is not null
    when 'area_approved' then kind = 'city' and staff_id is not null and subject is not null and new is not null
    -- Whose number, and on which ride. Never the number, and no name that would outlive the account.
    when 'number_shown' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    else false
  end
);

-- Without the clocks and the numbers: when something was saved is the time of the database.
grant insert (vehicle_type, model, colour, plate) on captains to nawaina_server;
grant select, insert on photos to nawaina_server;
grant select, insert (key, person_id, asked_hash, outcome), delete on phone_requests to nawaina_server;
grant
  select,
  insert (
    customer_id, vehicle_type, from_place, from_name, to_place, to_name, tariff_id, period_id, city_border_id,
    service_area_id, opening, km_inside, km_outside, minute, minimum, metres_inside, metres_outside, seconds,
    driven_inside, driven_outside, driven_seconds, line, turns, price_along, price, ride_id, after_price_id,
    after_start, ends_at
  ),
  update (declined_at),
  delete
  on ride_quotes to nawaina_server;
grant
  select,
  insert (
    customer_id, quote_id, vehicle_type, from_place, from_name, to_place, to_name, note, search_ends_at, next_step_at
  ),
  update (
    captain_id, to_place, to_name, state, state_since, version, search, search_ends_at, round, next_step_at,
    start_code, code_tries, code_waits_until, arrival_seconds, arrival_asked_at, question, stop_reason,
    is_stop_disputed, received, ended_by, marks
  )
  on rides to nawaina_server;
grant select, insert (ride_id, why, price, quote_id) on ride_prices to nawaina_server;
grant select, insert (ride_id, kind, from_state, to_state, made_by, captain_id, happened_at, place, accuracy, details)
  on ride_events to nawaina_server;
grant
  select,
  insert (ride_id, search, round, captain_id, ends_at, metres, seconds),
  update (answer, answered_at, withdrew)
  on ride_offers to nawaina_server;
grant
  select, insert (captain_id),
  update (at_work_since, place, accuracy, place_at, heard_at, missed, asked_at)
  on captain_work to nawaina_server;
grant select, insert (ride_id, captain_id, place, accuracy, happened_at) on ride_track to nawaina_server;
