-- S-010: the places, borders and prices of a city, and who set them (F077, INV-8, MON-5).

-- INV-11: what each writing request of the panel asked for and got, to answer it the same when it
-- arrives again.
create table admin_requests (
  key uuid primary key,
  staff_id uuid not null references staff,
  asked jsonb not null,
  answer jsonb not null,
  saved_at timestamptz not null default clock_timestamp()
);

-- The names on the map and in the search. They come from OpenStreetMap once, and from then on from us.
create table landmarks (
  id uuid primary key default uuidv7(),
  -- The order of the review: the middle of the town first.
  number bigint generated always as identity unique,
  city text not null default 'azaz' check (city in ('azaz')),
  -- Its ID in the extract, such as node/123. Empty when the owner added it.
  osm_id text unique,
  name text not null check (name ~ '\S' and length(name) <= 80),
  nicknames text[] not null default '{}' check (cardinality(nicknames) <= 10),
  -- What packages/brand has a picture for (D-022).
  type text not null check (type in (
    'bus_station', 'airport', 'landmark', 'public_office', 'university', 'school', 'hospital', 'pharmacy',
    'mosque', 'church', 'park', 'market', 'restaurant', 'hotel', 'street', 'unknown'
  )),
  place geography(point, 4326) not null,
  -- Only `shown` reaches anybody outside the panel.
  state text not null check (state in ('to_review', 'shown', 'hidden'))
);

-- A tariff counts from its start until another one starts. Of two with the same start the later one.
create table tariffs (
  id uuid primary key default uuidv7(),
  number bigint generated always as identity unique,
  city text not null default 'azaz' check (city in ('azaz')),
  -- Both the same moment when it starts now.
  saved_at timestamptz not null default statement_timestamp(),
  starts_at timestamptz not null default statement_timestamp(),
  made_by uuid not null references staff,
  constraint tariffs_not_in_the_past check (starts_at >= saved_at)
);
create index tariffs_in_effect on tariffs (city, starts_at desc, number desc);

create table tariff_periods (
  id uuid primary key default uuidv7(),
  tariff_id uuid not null references tariffs,
  position integer not null,
  name text not null check (name ~ '\S' and length(name) <= 40),
  -- One day only, which then wins over the periods of every day.
  on_date date,
  -- Minutes since midnight in Syria. Every day, 22:00 to 06:00 goes over midnight.
  from_minute integer not null check (from_minute between 0 and 1439),
  to_minute integer not null check (to_minute between 1 and 1440),
  constraint tariff_periods_has_minutes
    check (case when on_date is null then from_minute <> to_minute else from_minute < to_minute end),
  constraint tariff_periods_one_price_on_a_date
    exclude using gist (tariff_id with =, on_date with =, int4range(from_minute, greatest(from_minute, to_minute)) with &&)
    where (on_date is not null),
  unique (tariff_id, position)
);

-- In minor units (MON-2). The upper limit only keeps a typing error out.
create table tariff_rates (
  period_id uuid not null references tariff_periods,
  vehicle_type text not null check (vehicle_type in ('taxi', 'private')),
  opening bigint not null check (opening between 0 and 100000000),
  km_inside bigint not null check (km_inside between 0 and 100000000),
  km_outside bigint not null check (km_outside between 0 and 100000000),
  minute bigint not null check (minute between 0 and 100000000),
  -- MON-3: 10 SYP is the smallest banknote.
  minimum bigint not null check (minimum between 1000 and 100000000 and minimum % 1000 = 0),
  primary key (period_id, vehicle_type)
);

create table city_areas (
  id uuid primary key default uuidv7(),
  number bigint generated always as identity unique,
  city text not null default 'azaz' check (city in ('azaz')),
  kind text not null check (kind in ('cityBorder', 'serviceArea')),
  -- One closed line that does not cross itself, without holes.
  area geography(polygon, 4326) not null
    check (st_isvalid(area::geometry) and st_numinteriorrings(area::geometry) = 0),
  saved_at timestamptz not null default statement_timestamp(),
  starts_at timestamptz not null default statement_timestamp(),
  made_by uuid not null references staff,
  constraint city_areas_not_in_the_past check (starts_at >= saved_at)
);
create index city_areas_in_effect on city_areas (city, kind, starts_at desc, number desc);

-- The only definitions of "the one that counts at this moment".
create function tariff_at(which_city text, moment timestamptz) returns uuid
language sql stable set search_path = ''
return (
  select id from public.tariffs where city = which_city and starts_at <= moment
  order by starts_at desc, number desc limit 1
);
create function area_at(which_city text, which_kind text, moment timestamptz) returns uuid
language sql stable set search_path = ''
return (
  select id from public.city_areas where city = which_city and kind = which_kind and starts_at <= moment
  order by starts_at desc, number desc limit 1
);

-- Where the border of the city would leave the service area, if this area counted from `start` until
-- the next one of its kind. Nothing when it stays inside. Without a service area all of it is outside.
create function area_leaves(which_city text, which_kind text, new_area geometry, start timestamptz)
returns geometry
language plpgsql stable set search_path = 'public' as $$
declare
  other_kind text := case which_kind when 'cityBorder' then 'serviceArea' else 'cityBorder' end;
  until timestamptz := (
    select min(starts_at) from city_areas where city = which_city and kind = which_kind and starts_at > start
  );
  moment timestamptz;
  other geometry;
  border geometry;
  service geometry;
begin
  for moment in
    select start union
    select starts_at from city_areas
      where city = which_city and kind = other_kind and starts_at > start and starts_at < coalesce(until, 'infinity')
  loop
    other := (select area::geometry from city_areas where id = area_at(which_city, other_kind, moment));
    if which_kind = 'cityBorder' then
      border := new_area;
      service := coalesce(other, st_geomfromtext('polygon empty', 4326));
    else
      border := other;
      service := new_area;
    end if;
    if border is not null and not st_covers(service, border) then
      return coalesce(st_pointonsurface(st_difference(border, service)), st_pointn(st_exteriorring(border), 1));
    end if;
  end loop;
  return null;
end
$$;

create function check_area() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if area_leaves(new.city, new.kind, new.area::geometry, new.starts_at) is not null then
    raise exception 'The border of the city leaves the service area'
      using errcode = 'check_violation', constraint = 'city_areas_border_inside';
  end if;
  return null;
end
$$;
create trigger city_areas_border_inside after insert on city_areas for each row execute function check_area();

-- AC-13. A tariff is checked as a whole when its transaction ends: every minute of the day has one
-- price, and every period one for each type of vehicle.
create function check_tariff() returns trigger
language plpgsql set search_path = 'public' as $$
begin
  if (
    with parts as (
      select int4range(from_minute, case when to_minute > from_minute then to_minute else 1440 end) as part
        from tariff_periods where tariff_id = new.id and on_date is null
      union all
      select int4range(0, to_minute) from tariff_periods
        where tariff_id = new.id and on_date is null and to_minute < from_minute
    )
    select range_agg(part) is distinct from '{[0,1440)}'::int4multirange or sum(upper(part) - lower(part)) <> 1440
    from parts
  ) then
    raise exception 'Every minute of the day needs exactly one price'
      using errcode = 'check_violation', constraint = 'tariffs_whole_day';
  end if;
  if exists (
    select from tariff_periods p left join tariff_rates r on r.period_id = p.id
    where p.tariff_id = new.id group by p.id having count(r.vehicle_type) <> 2
  ) then
    raise exception 'Every period needs a price for each type of vehicle'
      using errcode = 'check_violation', constraint = 'tariffs_every_vehicle';
  end if;
  return null;
end
$$;
create constraint trigger tariffs_checked after insert on tariffs deferrable initially deferred
  for each row execute function check_tariff();

-- What was checked stays as it was: nothing joins a tariff after its own transaction.
create function refuse_late_part() returns trigger
language plpgsql set search_path = 'public' as $$
declare
  whole uuid := case tg_table_name
    when 'tariff_periods' then (to_jsonb(new) ->> 'tariff_id')::uuid
    else (select tariff_id from tariff_periods where id = (to_jsonb(new) ->> 'period_id')::uuid)
  end;
begin
  if not exists (select from tariffs where id = whole and xmin = pg_current_xact_id()::xid) then
    raise exception 'A tariff is saved as a whole' using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;
create trigger tariff_periods_with_their_tariff before insert on tariff_periods
  for each row execute function refuse_late_part();
create trigger tariff_rates_with_their_tariff before insert on tariff_rates
  for each row execute function refuse_late_part();

-- The rights below already refuse the server. This also stops the hand of the owner of the tables.
create function refuse_to_change_a_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'A version of prices or borders is never changed or deleted. Approve a new one'
    using errcode = 'insufficient_privilege';
end
$$;
create trigger tariffs_are_fixed before update or delete or truncate on tariffs
  for each statement execute function refuse_to_change_a_version();
create trigger tariff_periods_are_fixed before update or delete or truncate on tariff_periods
  for each statement execute function refuse_to_change_a_version();
create trigger tariff_rates_are_fixed before update or delete or truncate on tariff_rates
  for each statement execute function refuse_to_change_a_version();
create trigger city_areas_are_fixed before update or delete or truncate on city_areas
  for each statement execute function refuse_to_change_a_version();

-- The settings of the page (spec M1.1, Settings). The ranges are proposed, not decided.
create function is_whole_between(value jsonb, lowest integer, highest integer) returns boolean
language sql immutable set search_path = ''
return case
  when jsonb_typeof(value) = 'number' and value::text ~ '^\d{1,6}$' then value::text::integer between lowest and highest
  else false
end;
alter table setting_changes add constraint setting_changes_of_the_city check (
  case name
    when 'captainsPerRound' then is_whole_between(value, 1, 9)
    when 'offerSeconds' then is_whole_between(value, 5, 60)
    when 'searchSeconds' then is_whole_between(value, 60, 600)
    when 'pickupMaxMetres' then is_whole_between(value, 500, 20000)
    when 'noShowMinutes' then is_whole_between(value, 1, 30)
    when 'startCodeTries' then is_whole_between(value, 3, 10)
    when 'signInCodeMinutes' then is_whole_between(value, 2, 15)
    when 'signInCodeTries' then is_whole_between(value, 3, 10)
    when 'messagesPerNumberPerDay' then is_whole_between(value, 2, 20)
    when 'priceWarningPercent' then is_whole_between(value, 5, 100)
    when 'roadWithinMetres' then is_whole_between(value, 50, 1000)
    when 'supportPhone' then value = 'null' or coalesce(value #>> '{}' ~ '^\+?\d{3,15}$', false)
    when 'announcement' then value = 'null'
      or coalesce(value ->> 'text' ~ '\S' and length(value ->> 'text') <= 90 and value ? 'until', false)
    when 'ordersPaused' then value = 'null'
      or coalesce(value ->> 'reason' in ('repair', 'roads_unsafe', 'storm'), false)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('captainsPerRound', '3', '-infinity', 'Starting value: the three nearest (D-046)'),
  ('offerSeconds', '15', '-infinity', 'Starting value: 15 seconds (D-046)'),
  ('searchSeconds', '90', '-infinity', 'Starting value: 90 seconds (D-046)'),
  ('pickupMaxMetres', '3000', '-infinity', 'Starting value: 3 km by road (D-055)'),
  ('noShowMinutes', '5', '-infinity', 'Starting value: 5 minutes (D-055)'),
  ('startCodeTries', '5', '-infinity', 'Starting value: 5 tries (D-053)'),
  ('signInCodeMinutes', '5', '-infinity', 'Starting value: 5 minutes (D-055)'),
  ('signInCodeTries', '5', '-infinity', 'Starting value: 5 tries (D-055)'),
  ('messagesPerNumberPerDay', '5', '-infinity', 'Starting value: 5 messages (D-055)'),
  ('priceWarningPercent', '30', '-infinity', 'Starting value: 30% (D-055)'),
  ('roadWithinMetres', '200', '-infinity', 'Starting value: 200 m (D-055)'),
  ('supportPhone', 'null', '-infinity', 'Starting value: none'),
  ('announcement', 'null', '-infinity', 'Starting value: none'),
  ('ordersPaused', 'null', '-infinity', 'Starting value: orders are taken');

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
    else false
  end
);

-- Without the clocks and the numbers. A start is the server's to choose, and never in the past.
grant select, insert (key, staff_id, asked, answer) on admin_requests to nawaina_server;
grant select, insert (city, osm_id, name, nicknames, type, place, state), update (name, nicknames, type, state)
  on landmarks to nawaina_server;
grant select, insert (city, starts_at, made_by) on tariffs to nawaina_server;
grant select, insert (tariff_id, position, name, on_date, from_minute, to_minute) on tariff_periods to nawaina_server;
grant select, insert on tariff_rates to nawaina_server;
grant select, insert (city, kind, area, starts_at, made_by) on city_areas to nawaina_server;
