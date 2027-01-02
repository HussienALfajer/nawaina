-- S-029: one published price between Azaz and Aleppo, and the doors of big places (RIDE-43, RIDE-44; D-087 to D-096).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_aleppo check (
  case name
    when 'aleppoPickupMaxMetres' then is_whole_between(value, 500, 20000)
    when 'aleppoOfferSeconds' then is_whole_between(value, 15, 120)
    when 'aleppoSearchSeconds' then is_whole_between(value, 60, 900)
    when 'aleppoStopRestPercent' then is_whole_between(value, 0, 100)
    when 'nearbyQuestionsPerMinute' then is_whole_between(value, 1, 60)
    when 'nearbyQuestionsPerDay' then is_whole_between(value, 6, 1000)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('aleppoPickupMaxMetres', '6000', '-infinity', 'Starting value: 6 km by road (D-096)'),
  ('aleppoOfferSeconds', '30', '-infinity', 'Starting value: 30 seconds (D-096)'),
  ('aleppoSearchSeconds', '180', '-infinity', 'Starting value: 180 seconds (D-096)'),
  ('aleppoStopRestPercent', '50', '-infinity', 'Starting value: half of the rest (D-098)'),
  ('nearbyQuestionsPerMinute', '6', '-infinity', 'Starting value: 6 questions (D-096)'),
  ('nearbyQuestionsPerDay', '40', '-infinity', 'Proposed starting value: 40 questions');

-- «حدود حلب» -----------------------------------------------------------------------------------------------

alter table city_areas drop constraint city_areas_kind_check,
  add constraint city_areas_kind_check check (kind in ('cityBorder', 'serviceArea', 'aleppo'));

-- Where the area of Aleppo and the service area would touch, if this one counted from `start` until the next one of its
-- kind. Otherwise one ride could have two prices. Nothing when they stay apart.
create function area_touches(which_city text, which_kind text, new_area geometry, start timestamptz)
returns geometry
language plpgsql stable set search_path = 'public' as $$
declare
  other_kind text := case which_kind when 'aleppo' then 'serviceArea' when 'serviceArea' then 'aleppo' end;
  until timestamptz := (
    select min(starts_at) from city_areas where city = which_city and kind = which_kind and starts_at > start
  );
  moment timestamptz;
  other geometry;
begin
  if other_kind is null then return null; end if;
  for moment in
    select start union
    select starts_at from city_areas
      where city = which_city and kind = other_kind and starts_at > start and starts_at < coalesce(until, 'infinity')
  loop
    other := (select area::geometry from city_areas where id = area_at(which_city, other_kind, moment));
    if st_intersects(new_area, other) then return st_pointonsurface(st_intersection(new_area, other)); end if;
  end loop;
  return null;
end
$$;

create or replace function check_area() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if new.kind <> 'aleppo' and area_leaves(new.city, new.kind, new.area::geometry, new.starts_at) is not null then
    raise exception 'The border of the city leaves the service area'
      using errcode = 'check_violation', constraint = 'city_areas_border_inside';
  end if;
  if area_touches(new.city, new.kind, new.area::geometry, new.starts_at) is not null then
    raise exception 'The area of Aleppo touches the service area'
      using errcode = 'check_violation', constraint = 'city_areas_apart';
  end if;
  return null;
end
$$;

-- Places in Aleppo, and doors ------------------------------------------------------------------------------

alter table landmarks drop constraint landmarks_city_check,
  add constraint landmarks_city_check check (city in ('azaz', 'aleppo'));

create table landmark_doors (
  id uuid primary key default uuidv7(),
  -- The first one that is not hidden is the main entrance.
  number bigint generated always as identity unique,
  landmark_id uuid not null references landmarks,
  name text not null check (name ~ '\S' and length(name) <= 30),
  place geography(point, 4326) not null,
  is_hidden boolean not null default false
);
create unique index landmark_doors_one_name on landmark_doors (landmark_id, name) where not is_hidden;
create index landmark_doors_of_a_place on landmark_doors (landmark_id, number);

-- At the end of a transaction, because the page saves a place and its doors together.
create function check_the_doors() returns trigger
language plpgsql set search_path = 'public' as $$
declare
  whole uuid := case tg_table_name when 'landmarks' then new.id else (to_jsonb(new) ->> 'landmark_id')::uuid end;
begin
  if (select count(*) > 8 from landmark_doors where landmark_id = whole and not is_hidden) then
    raise exception 'A place has up to eight doors'
      using errcode = 'check_violation', constraint = 'landmark_doors_most';
  end if;
  if exists (
    select from landmark_doors d join landmarks l on l.id = d.landmark_id
    where l.id = whole and not d.is_hidden and not st_dwithin(d.place, l.place, 500)
  ) then
    raise exception 'A door lies within 500 m of its place'
      using errcode = 'check_violation', constraint = 'landmark_doors_near';
  end if;
  return null;
end
$$;
create constraint trigger landmark_doors_checked after insert or update on landmark_doors
  deferrable initially deferred for each row execute function check_the_doors();
create constraint trigger landmarks_near_their_doors after update of place on landmarks
  deferrable initially deferred for each row execute function check_the_doors();

-- Two people who add a door at the same moment wait for each other, so that the second one counts both.
create function hold_the_place() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if tg_op = 'UPDATE' and new.landmark_id <> old.landmark_id then
    raise exception 'A door stays at its place' using errcode = 'insufficient_privilege';
  end if;
  perform from landmarks where id = new.landmark_id for update;
  return new;
end
$$;
create trigger landmark_doors_hold_the_place before insert or update on landmark_doors
  for each row execute function hold_the_place();

-- The prices to Aleppo -------------------------------------------------------------------------------------

-- Counts from its start until another one starts. Of two with the same start the later one.
create table aleppo_tables (
  id uuid primary key default uuidv7(),
  number bigint generated always as identity unique,
  -- From where every way is measured, so that each door in Azaz costs the same (D-090).
  middle geography(point, 4326) not null,
  -- In minor units (MON-2). The upper limits only keep a typing error out.
  further_km bigint not null check (further_km between 0 and 100000000),
  penalty bigint not null check (penalty between 1000 and 100000000 and penalty % 1000 = 0),
  saved_at timestamptz not null default statement_timestamp(),
  starts_at timestamptz not null default statement_timestamp(),
  made_by uuid not null references staff,
  constraint aleppo_tables_not_in_the_past check (starts_at >= saved_at)
);
create index aleppo_tables_in_effect on aleppo_tables (starts_at desc, number desc);

-- Name and place as they were: whoever renames or moves the landmark later changes no price.
create table aleppo_points (
  table_id uuid not null references aleppo_tables,
  position integer not null check (position between 0 and 19),
  landmark_id uuid not null references landmarks,
  name text not null check (name ~ '\S' and length(name) <= 80),
  place geography(point, 4326) not null,
  -- By road from the middle of Azaz.
  metres integer not null check (metres > 0),
  taxi bigint not null check (taxi between 1000 and 100000000 and taxi % 1000 = 0),
  private bigint not null check (private between 1000 and 100000000 and private % 1000 = 0),
  primary key (table_id, position),
  unique (table_id, landmark_id)
);

create function aleppo_at(moment timestamptz) returns uuid
language sql stable set search_path = ''
return (
  select id from public.aleppo_tables where starts_at <= moment order by starts_at desc, number desc limit 1
);

create function check_an_aleppo_point() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if not exists (select from aleppo_tables where id = new.table_id and xmin = pg_current_xact_id()::xid) then
    raise exception 'A table is saved as a whole' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select from landmarks where id = new.landmark_id and city = 'aleppo') then
    raise exception 'A point of the table is a place in Aleppo'
      using errcode = 'check_violation', constraint = 'aleppo_points_in_aleppo';
  end if;
  return new;
end
$$;
create trigger aleppo_points_with_their_table before insert on aleppo_points
  for each row execute function check_an_aleppo_point();
create function check_an_aleppo_table() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if not exists (select from aleppo_points where table_id = new.id) then
    raise exception 'A table needs a point'
      using errcode = 'check_violation', constraint = 'aleppo_tables_have_points';
  end if;
  return null;
end
$$;
create constraint trigger aleppo_tables_checked after insert on aleppo_tables deferrable initially deferred
  for each row execute function check_an_aleppo_table();
create trigger aleppo_tables_are_fixed before update or delete or truncate on aleppo_tables
  for each statement execute function refuse_to_change_a_version();
create trigger aleppo_points_are_fixed before update or delete or truncate on aleppo_points
  for each statement execute function refuse_to_change_a_version();

-- The point and every further kilometre, to the nearest 10 SYP, a half upwards (MON-3). Multiplied first, divided once.
create function aleppo_price(point_price bigint, further_metres integer, further_km bigint) returns bigint
language sql immutable set search_path = ''
return point_price + (2 * further_metres * further_km + 1000000) / 2000000 * 1000;

-- What a price was made of, now of two kinds ---------------------------------------------------------------

alter table ride_quotes
  add column kind text not null default 'azaz' check (kind in ('azaz', 'aleppo')),
  add column from_aleppo boolean not null default false,
  add column aleppo_area_id uuid references city_areas,
  add column table_id uuid,
  add column point_position integer,
  add column further_metres integer check (further_metres >= 0),
  -- These are written by the database itself: two out of the table, what a running ride costs already, and the part of
  -- the rest that getting out on the road costs (D-098).
  add column point_price bigint,
  add column further_km bigint,
  add column agreed_price bigint,
  add column stop_rest_percent integer,
  -- The door, where the car drives. The price is measured to the place.
  add column from_stop geography(point, 4326),
  add column to_stop geography(point, 4326),
  add constraint ride_quotes_point foreign key (table_id, point_position) references aleppo_points,
  alter column tariff_id drop not null,
  alter column period_id drop not null,
  alter column city_border_id drop not null,
  alter column opening drop not null,
  alter column km_inside drop not null,
  alter column km_outside drop not null,
  alter column minute drop not null,
  drop constraint ride_quotes_price_is_the_tariff,
  add constraint ride_quotes_made_of check (case kind
    when 'azaz' then num_nulls(tariff_id, period_id, city_border_id, opening, km_inside, km_outside, minute) = 0
      and num_nonnulls(aleppo_area_id, table_id, point_position, further_metres, point_price, further_km, agreed_price, stop_rest_percent) = 0
      and not from_aleppo
    -- The border says where the car has left Azaz. Without one it is the service area (D-098).
    else num_nonnulls(tariff_id, period_id, opening, km_inside, km_outside, minute) = 0
      and num_nulls(aleppo_area_id, table_id, point_position, further_metres, point_price, further_km, stop_rest_percent) = 0
      and (agreed_price is null) = (ride_id is null)
  end),
  add constraint ride_quotes_price_is_right check (price = case kind
    when 'azaz' then fare_of(
      opening, km_inside, km_outside, minute, minimum, metres_inside, metres_outside, seconds
    )
    else greatest(aleppo_price(point_price, further_metres, further_km), coalesce(agreed_price, 0))
  end),
  -- The name of a place, and of its door before it.
  drop constraint ride_quotes_from_name_check,
  drop constraint ride_quotes_to_name_check,
  add constraint ride_quotes_from_name_check check (from_name ~ '\S' and length(from_name) <= 120),
  add constraint ride_quotes_to_name_check check (to_name ~ '\S' and length(to_name) <= 120);

-- A ride keeps its kind, its table and its rule for getting out. The captain left for the agreed price, so another door
-- never costs less (D-098).
create function fill_in_the_table() returns trigger
language plpgsql set search_path = '' as $$
declare
  ordered public.ride_quotes;
begin
  if new.ride_id is not null then
    select q.* into ordered from public.rides r join public.ride_quotes q on q.id = r.quote_id where r.id = new.ride_id;
    if (new.kind, new.from_aleppo, new.table_id) is distinct from (ordered.kind, ordered.from_aleppo, ordered.table_id) then
      raise exception 'other_kind_of_ride' using errcode = 'NW001', detail = 'This is another ride';
    end if;
  end if;
  new.point_price := null;
  new.further_km := null;
  new.agreed_price := null;
  new.stop_rest_percent := null;
  if new.kind <> 'aleppo' then return new; end if;
  -- Not coming, and getting out before the car has left the first city, cost the same at least.
  select t.further_km, t.penalty, case new.vehicle_type when 'taxi' then p.taxi else p.private end
    into new.further_km, new.minimum, new.point_price
    from public.aleppo_points p join public.aleppo_tables t on t.id = p.table_id
    where p.table_id = new.table_id and p.position = new.point_position;
  if new.ride_id is null then
    new.stop_rest_percent := public.number_setting('aleppoStopRestPercent');
  else
    new.stop_rest_percent := ordered.stop_rest_percent;
    select price - waiting into new.agreed_price
      from public.ride_prices where id = new.after_price_id and ride_id = new.ride_id;
  end if;
  return new;
end
$$;
create trigger ride_quotes_made_of before insert on ride_quotes
  for each row execute function fill_in_the_table();

-- As in 0022. On the road to Aleppo the table says what not coming costs.
create or replace function promise_with_the_price() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.ride_id is not null then
    new.free_minutes := null;
    new.waiting_price := null;
    new.waiting_minutes := null;
    new.penalty := null;
    new.owed := null;
    return new;
  end if;
  new.free_minutes := public.number_setting('noShowMinutes');
  new.waiting_price := public.number_setting('waitingMinutePrice');
  new.waiting_minutes := public.number_setting('waitingMostMinutes');
  new.penalty := case new.kind
    when 'aleppo' then (select penalty from public.aleppo_tables where id = new.table_id)
    else public.penalty_of(new.opening)
  end;
  new.owed := public.owed_penalties_of(new.customer_id);
  return new;
end
$$;

-- As in 0022, and what getting out on the road to Aleppo costs (D-098).
create or replace function terms_of(quote uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('freeMinutes', q.free_minutes, 'minutePrice', q.waiting_price, 'mostMinutes', q.waiting_minutes,
    'mostWaiting', public.waiting_of(0, q.waiting_price, q.waiting_minutes, q.waiting_minutes * 60),
    'freeCancelMinutes', public.setting_at('freeCancelMinutes', q.created_at),
    'lateMinutes', public.setting_at('captainLateMinutes', q.created_at), 'penalty', q.penalty)
    || case when q.kind = 'aleppo' then jsonb_build_object('stopRestPercent', q.stop_rest_percent) else '{}' end
  from public.ride_quotes q where q.id = quote and q.penalty is not null
$$;

-- «هل يوجد كابتن قربك؟» -------------------------------------------------------------------------------------

-- So that nobody finds the captains by asking from many places. Kept for a day.
create table near_questions (
  customer_id uuid not null references customers,
  asked_at timestamptz not null default clock_timestamp()
);
create index near_questions_of_a_customer on near_questions (customer_id, asked_at);
-- Nothing of them outlives the account (INV-12).
create trigger near_questions_not_of_the_gone before insert on near_questions
  for each row execute function refuse_who_is_gone('$1.customer_id');
create function forget_near_questions() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.near_questions where customer_id = new.id;
  return null;
end
$$;
create trigger customers_leave_no_questions after update of gone_at on customers for each row
  when (new.gone_at is not null) execute function forget_near_questions();
-- Counts this question, or says from when on the next one is answered. An order is one too, but whoever was just told
-- that a captain is near can still order when that was the last question of the day.
create function count_a_near_question(customer uuid, is_order boolean) returns timestamptz
language plpgsql set search_path = '' as $$
declare
  now_is timestamptz;
  waits_until timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('near ' || customer, 0));
  now_is := clock_timestamp();
  select max(one.opens_at) into waits_until
    from (values ('nearbyQuestionsPerMinute', interval '1 minute'), ('nearbyQuestionsPerDay', interval '1 day'))
      as most (setting, during)
    cross join lateral (
      select asked_at + most.during as opens_at from public.near_questions
      where customer_id = customer and asked_at > now_is - most.during
      order by asked_at desc offset public.number_setting(most.setting) - 1
        + case when is_order and most.setting = 'nearbyQuestionsPerDay'
            then public.number_setting('nearbyQuestionsPerMinute') else 0 end
      limit 1) as one;
  if waits_until is null then insert into public.near_questions (customer_id) values (customer); end if;
  return waits_until;
end
$$;

-- The log and the rights -----------------------------------------------------------------------------------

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
    when 'aleppo_approved' then kind = 'city' and staff_id is not null and subject is not null and new is not null
    -- The subject is the place, also for a door of it.
    when 'landmark_moved' then
      kind = 'city' and staff_id is not null and subject is not null and old is not null and new is not null
    when 'door_added' then kind = 'city' and staff_id is not null and subject is not null and new is not null
    when 'door_changed' then
      kind = 'city' and staff_id is not null and subject is not null and old is not null and new is not null
    -- Whose number, and on which ride. Never the number, and no name that would outlive the account.
    when 'number_shown' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'alarm_number_shown' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    -- Of which ride and from which alarm or complaint, and never what stood there.
    when 'ride_chat_read' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'alarm_closed' then kind = 'people' and staff_id is not null and subject is not null
    -- The subject is the ride. What people wrote and what the team answered stands with the complaint.
    when 'complaint_asked' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'complaint_closed' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'captain_warned' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'lost_item_answered' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'lost_item_returned' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    -- Why stands with the signal and with the suspension, and here too: both ends of a suspension are looked up here.
    when 'signal_asked' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'signal_closed' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'customer_suspended' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'customer_restored' then
      kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'phone_lost' then kind = 'people' and staff_id is not null and subject is not null
    -- The subject is the ride, or the customer who may order once more.
    when 'ride_cancelled' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'penalty_asked' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'penalty_kept' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'penalty_waived' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'order_allowed' then kind = 'people' and staff_id is not null and subject is not null and new is not null
    when 'order_allowance_ended' then kind = 'people' and staff_id is not null and subject is not null
    -- Whose week of duty changed.
    when 'duty_changed' then kind = 'team' and staff_id is not null and subject is not null and new is not null
    -- Whom it was about, and never what they are called: the panel puts the names to the IDs.
    when 'staff_invited' then kind = 'team' and staff_id is not null and subject is not null and new is not null
    when 'staff_role_changed' then
      kind = 'team' and staff_id is not null and subject is not null and old is not null and new is not null
    when 'staff_new_phone' then kind = 'team' and staff_id is not null and subject is not null
    when 'staff_stopped' then kind = 'team' and staff_id is not null and subject is not null
    when 'staff_returned' then kind = 'team' and staff_id is not null and subject is not null
    when 'permission_changed' then
      kind = 'team' and staff_id is not null and subject is not null and old is not null and new is not null
    -- The subject is the application, or the captain it became.
    else case when action in (
        'application_opened', 'application_corrected', 'application_erased', 'application_activated',
        'application_rejected', 'applicant_number_shown', 'captain_number_shown', 'criminal_record_read',
        'interview_set', 'captain_suspended', 'captain_restored', 'car_changed', 'car_change_rejected'
      ) then kind = 'people' and staff_id is not null and subject is not null
      -- What was opened or decided, or whether a tick was set or taken away.
      when action in (
        'document_opened', 'document_photographed', 'document_accepted', 'document_sent_back', 'face_matched',
        'car_checked', 'appeal_opened', 'appeal_answered', 'portrait_changed'
      ) then kind = 'people' and staff_id is not null and subject is not null and new is not null
      -- The subject is the agent, and never what the shop is called: that would outlive it.
      when action in ('agent_added', 'agent_stopped', 'agent_returned', 'top_ups_opened', 'top_ups_closed')
        then kind = 'money' and staff_id is not null and subject is not null
      when action in ('agent_changed', 'settlement_written', 'settlement_cancelled')
        then kind = 'money' and staff_id is not null and subject is not null and new is not null
      -- What we take from captains, before and after.
      when action in ('terms_announced', 'terms_free_until', 'terms_taken_back')
        then kind = 'money' and staff_id is not null and subject is not null and old is not null and new is not null
      -- The subject is the captain, or the agent of a settlement. Which correction, report or payout: the reason and
      -- the amount stand there, and whoever reads the log gets them from there.
      when action in (
        'correction_made', 'correction_asked', 'correction_approved', 'correction_refused', 'correction_withdrawn',
        'report_accepted', 'report_refused', 'payout_written', 'payout_cancelled'
      ) then kind = 'money' and staff_id is not null and subject is not null and new is not null
      else false
    end
  end
);

grant update (place, city) on landmarks to nawaina_server;
grant select, insert (landmark_id, name, place, is_hidden), update (place, is_hidden) on landmark_doors to nawaina_server;
grant select, insert (middle, further_km, penalty, starts_at, made_by) on aleppo_tables to nawaina_server;
grant select, insert on aleppo_points to nawaina_server;
grant select, insert (customer_id), delete on near_questions to nawaina_server;
grant
  insert (kind, from_aleppo, aleppo_area_id, table_id, point_position, further_metres, from_stop, to_stop)
  on ride_quotes to nawaina_server;
