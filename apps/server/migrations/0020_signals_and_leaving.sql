-- S-027: signals of fraud, suspended customers, lost phones, and people who delete their account (CAP-22, RIDE-41,
-- MON-12, CAP-25, INV-12; D-066, D-079, D-080).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_signals check (
  case name
    when 'suspendedNumberDays' then is_whole_between(value, 30, 1095)
    when 'signalDrives' then is_whole_between(value, 1, 100)
    when 'signalDriveDays' then is_whole_between(value, 1, 90)
    when 'signalDriveMetres' then is_whole_between(value, 100, 20000)
    when 'signalPairRides' then is_whole_between(value, 2, 100)
    when 'signalPairDays' then is_whole_between(value, 1, 90)
    when 'signalAccounts' then is_whole_between(value, 2, 100)
    when 'signalAccountDays' then is_whole_between(value, 1, 90)
    when 'signalJumps' then is_whole_between(value, 1, 100)
    when 'signalJumpKmh' then is_whole_between(value, 100, 2000)
    when 'signalCancels' then is_whole_between(value, 2, 100)
    when 'signalCancelDays' then is_whole_between(value, 1, 90)
    when 'signalAverageTenths' then is_whole_between(value, 11, 50)
    when 'signalRatings' then is_whole_between(value, 5, 1000)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('suspendedNumberDays', '365', '-infinity', 'Starting value (D-079)'),
  ('signalDrives', '3', '-infinity', 'Starting value (D-082)'),
  ('signalDriveDays', '14', '-infinity', 'Starting value (D-082)'),
  ('signalDriveMetres', '1000', '-infinity', 'Starting value (D-082)'),
  ('signalPairRides', '5', '-infinity', 'Starting value (D-082)'),
  ('signalPairDays', '3', '-infinity', 'Starting value (D-082)'),
  ('signalAccounts', '3', '-infinity', 'Starting value (D-082)'),
  ('signalAccountDays', '7', '-infinity', 'Starting value (D-082)'),
  ('signalJumps', '3', '-infinity', 'Starting value (D-082)'),
  ('signalJumpKmh', '200', '-infinity', 'Starting value (D-082)'),
  ('signalCancels', '5', '-infinity', 'Starting value (D-082)'),
  ('signalCancelDays', '7', '-infinity', 'Starting value (D-082)'),
  ('signalAverageTenths', '40', '-infinity', 'Starting value (D-082)'),
  ('signalRatings', '20', '-infinity', 'Starting value (D-082)');
create function number_setting(name text) returns integer
language sql stable set search_path = ''
return (public.setting_at(name) #>> '{}')::integer;

-- What the patterns are made of ------------------------------------------------------------------------------

-- Of the two patterns that follow a car. Metres, speed and time, and no place at all: how far the car has come towards
-- the destination is written down while it drives, so nothing has to be kept and erased afterwards.
create table signal_facts (
  id bigint generated always as identity primary key,
  pattern text not null check (pattern in ('drives', 'place')),
  captain_id uuid not null references captains,
  ride_id uuid references rides,
  at timestamptz not null default clock_timestamp(),
  -- `drives`: how far it was from the door to the destination, and how much of that the car has driven.
  whole_metres integer check (whole_metres >= 0),
  metres integer check (metres >= 0),
  -- The car is looked at until then, or until it takes another ride or stops working.
  until timestamptz,
  -- `place`: how fast it would have been, or that the system of the phone says a program made the place up.
  kmh integer check (kmh > 0),
  is_faked boolean not null default false,
  constraint signal_facts_what check (case pattern
    when 'drives' then num_nonnulls(ride_id, whole_metres, metres, until) = 4 and kmh is null and not is_faked
    else num_nonnulls(ride_id, whole_metres, metres, until) = 0 and is_faked = (kmh is null) end),
  constraint signal_facts_once_per_ride unique (ride_id, captain_id)
);
create index signal_facts_by_time on signal_facts (at);
create index signal_facts_of_a_captain on signal_facts (captain_id, at);

-- RIDE-41: cancelled within 300 m of the door, by whomever. From then on the metres count for 15 minutes.
create function look_after_a_cancellation() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  near constant integer := 300;
  minutes constant integer := 15;
begin
  if old.state in ('accepted', 'arrived') and (new.state in ('cancelled', 'no_show') or new.captain_id is null) then
    insert into public.signal_facts (pattern, captain_id, ride_id, whole_metres, metres, until)
      select 'drives', old.captain_id, new.id, public.st_distance(old.from_place, old.to_place), 0,
          clock_timestamp() + make_interval(mins => minutes)
        from public.captain_work w
        where w.captain_id = old.captain_id and w.at_work_since is not null
          and public.st_dwithin(w.place, old.from_place, near)
      on conflict do nothing;
  elsif new.state = 'accepted' and old.state = 'searching' then
    -- Towards the next customer nobody is looked after any more.
    update public.signal_facts set until = clock_timestamp()
      where captain_id = new.captain_id and pattern = 'drives' and until > clock_timestamp();
  end if;
  return null;
end
$$;
create trigger rides_cancelled_at_the_door after update of state, captain_id on rides
  for each row when (old.captain_id is distinct from new.captain_id or old.state <> new.state)
  execute function look_after_a_cancellation();

-- Every place that a phone at work sends. It is compared here and kept nowhere but in the work itself.
create function look_at_a_place() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  -- Below that the phone may simply have been wrong, as after a tunnel.
  least_metres constant integer := 500;
  metres double precision;
  kmh double precision;
begin
  update public.signal_facts f
    set metres = greatest(f.metres, f.whole_metres - public.st_distance(new.place, r.to_place)::integer)
    from public.rides r
    where r.id = f.ride_id and f.captain_id = new.captain_id and f.pattern = 'drives'
      and f.until > clock_timestamp() and new.place_at >= f.at;
  if old.at_work_since is null or new.place_at <= old.place_at then return null; end if;
  metres := public.st_distance(old.place, new.place) - coalesce(old.accuracy, 0) - coalesce(new.accuracy, 0);
  if metres < least_metres then return null; end if;
  kmh := metres / greatest(extract(epoch from new.place_at - old.place_at), 1) * 3.6;
  if kmh > public.number_setting('signalJumpKmh') then
    -- A program that jumps all day leaves enough with a few.
    insert into public.signal_facts (pattern, captain_id, at, kmh)
      select 'place', new.captain_id, new.place_at, least(kmh, 100000)::integer
        where (select count(*) from public.signal_facts
          where captain_id = new.captain_id and pattern = 'place' and at > clock_timestamp() - interval '1 hour') < 20;
  end if;
  return null;
end
$$;
create trigger captain_work_looks_at_the_place after update of place on captain_work
  for each row when (new.place is not null and new.at_work_since is not null) execute function look_at_a_place();

-- What is driven off work is nobody's business: whoever stops is not looked after any more, also after coming back.
create function stop_looking_after() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update public.signal_facts set until = clock_timestamp()
    where captain_id = new.captain_id and pattern = 'drives' and until > clock_timestamp();
  return null;
end
$$;
create trigger captain_work_ends_the_look after update of at_work_since on captain_work
  for each row when (old.at_work_since is not null and new.at_work_since is null) execute function stop_looking_after();

-- The system of the phone says so itself. Once in an hour is enough to know it.
create function note_a_faked_place(captain uuid) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into public.signal_facts (pattern, captain_id, is_faked)
    select 'place', captain, true
      where exists (select from public.captain_work where captain_id = captain and at_work_since is not null)
        and not exists (
          select from public.signal_facts where captain_id = captain and is_faked
            and at > clock_timestamp() - interval '1 hour'
        )
$$;
revoke all on function note_a_faked_place(uuid) from public;
grant execute on function note_a_faked_place(uuid) to nawaina_server;

-- Whoever stops working is not looked at any more, and the last place goes with the work.
create or replace function take_the_car() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.at_work_since is null then
    new.car_type := null;
    new.car_plate := null;
    new.place := null;
    new.place_at := null;
    new.accuracy := null;
  elsif tg_op = 'INSERT' or old.at_work_since is null then
    if exists (select from public.suspensions where captain_id = new.captain_id and ended_at is null) then
      raise exception 'suspended' using errcode = 'NW001', detail = 'This captain is suspended';
    end if;
    new.news := null;
    select vehicle_type, public.plate_key(plate) into new.car_type, new.car_plate
      from public.captains where id = new.captain_id;
  end if;
  return new;
end
$$;
update captain_work set place = null, place_at = null, accuracy = null
  where at_work_since is null and place is not null;

-- Which accounts came in on which phone. The mark is calculated with a key of the server, so whoever has only the
-- database cannot tell which phone it is.
create table phone_marks (
  id bigint generated always as identity primary key,
  fingerprint bytea not null check (octet_length(fingerprint) = 32),
  customer_id uuid references customers,
  captain_id uuid references captains,
  first_seen timestamptz not null default clock_timestamp(),
  last_seen timestamptz not null default clock_timestamp(),
  constraint phone_marks_one_person check (num_nonnulls(customer_id, captain_id) = 1),
  constraint phone_marks_once unique nulls not distinct (fingerprint, customer_id, captain_id)
);
create index phone_marks_of_a_customer on phone_marks (customer_id) where customer_id is not null;
create index phone_marks_of_a_captain on phone_marks (captain_id) where captain_id is not null;

-- Whoever applies has no account yet. The mark waits with the code and then with the session, and goes with either.
alter table sign_in_codes add column phone_mark bytea check (octet_length(phone_mark) = 32);
alter table phone_sessions add column phone_mark bytea check (octet_length(phone_mark) = 32),
  add constraint phone_sessions_mark_of_an_application check (phone_mark is null or application_id is not null);
create function hand_over_the_phone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.captain_id is not null and new.ended_at is null then
    insert into public.phone_marks (fingerprint, captain_id) values (old.phone_mark, new.captain_id)
      on conflict on constraint phone_marks_once do nothing;
  end if;
  new.phone_mark := null;
  return new;
end
$$;
create trigger phone_sessions_hand_over_the_phone before update on phone_sessions for each row
  when (old.phone_mark is not null and (new.application_id is null or new.ended_at is not null))
  execute function hand_over_the_phone();

-- Suspended customers ----------------------------------------------------------------------------------------

create table customer_suspensions (
  id uuid primary key default uuidv7(),
  customer_id uuid not null references customers,
  -- As the customer reads it. It never changes.
  reason text not null check (reason ~ '\S' and length(reason) <= 300),
  -- Nobody, when an older suspension came back with its number.
  suspended_by uuid references staff,
  suspended_at timestamptz not null default clock_timestamp(),
  -- Until when an older one still counts (D-079).
  until timestamptz,
  -- Every number that this suspension stays on after a deletion has it, so that whoever gives the account back takes all
  -- of them away. It ends with the suspension.
  chain uuid default gen_random_uuid(),
  ended_by uuid references staff,
  ended_at timestamptz,
  constraint customer_suspensions_by_a_person check ((suspended_by is null) = (until is not null)),
  constraint customer_suspensions_ended check (ended_by is null or ended_at is not null),
  constraint customer_suspensions_chain check ((chain is null) = (ended_at is not null))
);
create unique index customer_suspensions_one_open on customer_suspensions (customer_id) where ended_at is null;
create index customer_suspensions_of_a_customer on customer_suspensions (customer_id, suspended_at desc);

create function is_customer_suspended(customer uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.customer_suspensions
      where customer_id = customer and ended_at is null and (until is null or until > clock_timestamp())
  )
$$;
create function check_a_customer_suspension() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- One that has run out by itself makes room.
    update public.customer_suspensions set ended_at = until
      where customer_id = new.customer_id and ended_at is null and until <= clock_timestamp();
    return new;
  end if;
  if old.ended_at is not null
      or to_jsonb(new) - '{ended_at,ended_by}'::text[] is distinct from to_jsonb(old) - '{ended_at,ended_by}'::text[]
  then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A suspension stays as it was written';
  end if;
  new.ended_at := coalesce(new.ended_at, clock_timestamp());
  new.chain := null;
  return new;
end
$$;
create trigger customer_suspensions_go_their_way before insert or update on customer_suspensions
  for each row execute function check_a_customer_suspension();
create function tell_a_customer() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.customer_id::text);
  return null;
end
$$;
create trigger customer_suspensions_live after insert or update on customer_suspensions
  for each row execute function tell_a_customer();

-- No way into a ride can forget it. Whoever suspends waits for the same lock.
create function lock_customer(customer uuid) returns void
language sql set search_path = ''
return pg_advisory_xact_lock(hashtextextended('customer ' || customer::text, 0));
create function refuse_a_suspended_customer() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.lock_customer(new.customer_id);
  if public.is_customer_suspended(new.customer_id) then
    raise exception 'account_suspended' using errcode = 'NW001', detail = 'This customer is suspended';
  end if;
  return new;
end
$$;
create trigger rides_not_for_the_suspended before insert on rides
  for each row execute function refuse_a_suspended_customer();

-- Signals ----------------------------------------------------------------------------------------------------

create table signals (
  id uuid primary key default uuidv7(),
  -- What the team says: G-12.
  short_number bigint generated always as identity unique,
  pattern text not null check (pattern in ('drives', 'pair', 'phone', 'place', 'cancels', 'average')),
  customer_id uuid references customers,
  captain_id uuid references captains,
  person_id uuid not null generated always as (coalesce(customer_id, captain_id)) stored,
  -- Of `phone`: which one, so that the fourth account on it adds to the signal of the third.
  phone bytea,
  -- One line each, the oldest first: IDs, times, metres, speeds, and never a name. The facts behind it are erased.
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) > 0),
  -- When the last of it happened. A closed signal comes back only with something later.
  newest_at timestamptz not null,
  found_at timestamptz not null default clock_timestamp(),
  state text not null default 'new' check (state in ('new', 'asked', 'warned', 'suspended', 'nothing')),
  asked_by uuid references staff,
  asked_at timestamptz,
  reason text check (reason ~ '\S' and length(reason) <= 500),
  decided_by uuid references staff,
  decided_at timestamptz,
  constraint signals_one_person check (num_nonnulls(customer_id, captain_id) = 1),
  constraint signals_asked check (num_nonnulls(asked_by, asked_at) in (0, 2) and (state <> 'asked' or asked_by is not null)),
  constraint signals_decided check (
    num_nonnulls(reason, decided_by, decided_at) = case when state in ('new', 'asked') then 0 else 3 end
  )
);
create unique index signals_one_open on signals (person_id, pattern) where state in ('new', 'asked') and pattern <> 'phone';
create unique index signals_one_open_per_phone on signals (phone) where state in ('new', 'asked') and phone is not null;
create index signals_of_a_person on signals (person_id, pattern, newest_at desc);
create index signals_by_time on signals (found_at desc);

create function check_a_signal() returns trigger
language plpgsql set search_path = '' as $$
declare
  decided constant text[] := '{warned,suspended,nothing}';
begin
  if public.is_emptying(to_jsonb(old) - 'person_id', to_jsonb(new) - 'person_id',
    coalesce(old.customer_id, old.captain_id), '{phone}') then return new; end if;
  if old.state = any (decided) and new is distinct from old then
    raise exception 'signal_closed' using errcode = 'NW001', detail = 'Somebody has decided this signal already';
  end if;
  if old.state = 'asked' and new.state = 'new' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This person was asked already';
  end if;
  if new.state = 'asked' and old.state = 'new' then new.asked_at := clock_timestamp(); end if;
  if new.state = any (decided) then new.decided_at := clock_timestamp(); end if;
  return new;
end
$$;
create trigger signals_go_their_way before update on signals for each row execute function check_a_signal();

create index ride_events_given_up on ride_events (happened_at) where kind in ('cancelled', 'withdrew');
create index rides_completed on rides (state_since) where state = 'completed';

-- Every hour. It writes signals and nothing else: no request, no order of offers and no account depends on one.
create function look_for_signals() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  now constant timestamptz := clock_timestamp();
  found record;
  open_one uuid;
  written integer := 0;
begin
  -- Two servers that look at once would find the same twice.
  if not pg_try_advisory_xact_lock(hashtextextended('look for signals', 0)) then return 0; end if;
  for found in
    with drives as (
      select 'drives' as pattern, null::uuid as customer_id, captain_id, null::bytea as phone, max(at) as newest_at,
          jsonb_agg(jsonb_build_object('at', at, 'rideId', ride_id, 'metres', metres) order by at) as evidence
        from public.signal_facts
        where pattern = 'drives' and until <= now
          and at > now - make_interval(days => public.number_setting('signalDriveDays'))
          and metres >= public.number_setting('signalDriveMetres')
        group by captain_id having count(*) >= public.number_setting('signalDrives')
    ), places as (
      select 'place', null::uuid, captain_id, null::bytea, max(at),
          jsonb_agg(jsonb_build_object('at', at, 'kmh', kmh, 'isFaked', is_faked) order by at)
        from public.signal_facts
        where pattern = 'place' and at > now - interval '2 hours'
        group by captain_id
        having bool_or(is_faked) or exists (
          -- So many within one hour, whenever this runs.
          select from public.signal_facts a where a.captain_id = signal_facts.captain_id and a.pattern = 'place'
            and a.at > now - interval '2 hours' and (
              select count(*) from public.signal_facts b where b.captain_id = a.captain_id and b.pattern = 'place'
                and b.at between a.at and a.at + interval '1 hour'
            ) >= public.number_setting('signalJumps')
        )
    ), pairs as (
      -- With every customer who passes the number, so that none of them hides behind another one.
      select 'pair', null::uuid, captain_id, null::bytea, max(state_since),
          jsonb_agg(jsonb_build_object('at', state_since, 'rideId', id, 'otherId', customer_id) order by state_since)
        from (
          select id, captain_id, customer_id, state_since, count(*) over (partition by captain_id, customer_id) as together
            from public.rides where state = 'completed'
              and state_since > now - make_interval(days => public.number_setting('signalPairDays'))
        ) as rides
        where together >= public.number_setting('signalPairRides')
        group by captain_id
    ), given_up as (
      select 'cancels', case made_by when 'customer' then r.customer_id end,
          case made_by when 'captain' then e.captain_id end, null::bytea, max(e.happened_at),
          jsonb_agg(jsonb_build_object('at', e.happened_at, 'rideId', e.ride_id, 'why', e.details -> 'reason')
            order by e.happened_at)
        from public.ride_events e join public.rides r on r.id = e.ride_id
        where e.happened_at > now - make_interval(days => public.number_setting('signalCancelDays'))
          and e.from_state in ('accepted', 'arrived')
          and (e.kind = 'cancelled' and e.made_by = 'customer'
            or e.kind = 'withdrew' and e.details ->> 'reason' is distinct from 'unsafe_area')
        group by 2, 3 having count(*) >= public.number_setting('signalCancels')
    ), averages as (
      select 'average', c.id, k.id, null::bytea, a.changed_on::timestamp at time zone 'Asia/Damascus',
          jsonb_build_array(jsonb_build_object('at', null, 'average', a.average, 'counted', a.counted))
        from public.rating_averages a
          left join public.customers c on c.id = a.person_id left join public.captains k on k.id = a.person_id
        where a.average < public.number_setting('signalAverageTenths') / 10.0
          and a.counted >= public.number_setting('signalRatings') and num_nonnulls(c.id, k.id) = 1
    ), accounts as (
      select m.fingerprint, m.customer_id, m.captain_id, m.first_seen, m.last_seen,
          coalesce(c.number, k.number) as number,
          s.at is not null as is_suspended,
          -- Whoever decided about this phone afterwards saw it on the page.
          case when s.at > coalesce((select max(g.decided_at) from public.signals g where g.phone = m.fingerprint),
            '-infinity') then s.at end as suspended_since
        from public.phone_marks m
          left join public.customers c on c.id = m.customer_id left join public.captains k on k.id = m.captain_id
          cross join lateral (
            select max(suspended_at) as at from (
              select suspended_at from public.customer_suspensions
                where customer_id = m.customer_id and ended_at is null and (until is null or until > now)
              union all select suspended_at from public.suspensions where captain_id = m.captain_id and ended_at is null
            ) as one
          ) as s
    ), phones as (
      select fingerprint, greatest(max(first_seen), max(suspended_since)) as newest_at,
          jsonb_agg(jsonb_build_object('at', first_seen, 'personId', coalesce(customer_id, captain_id),
            'side', case when customer_id is null then 'captain' else 'customer' end) order by first_seen) as evidence,
          -- Whoever came last and may still do something.
          (array_agg(customer_id order by first_seen desc) filter (where not is_suspended))[1] as customer_id,
          (array_agg(captain_id order by first_seen desc) filter (where not is_suspended))[1] as captain_id
        from accounts group by fingerprint
        having count(distinct number) filter (
            where last_seen > now - make_interval(days => public.number_setting('signalAccountDays'))
          ) >= public.number_setting('signalAccounts')
          or (count(distinct number) >= 2 and bool_or(is_suspended) and not bool_and(is_suspended))
    )
    select * from drives union all select * from places union all select * from pairs
      union all select * from given_up union all select * from averages
      union all select 'phone', customer_id, captain_id, fingerprint, newest_at, evidence from phones
  loop
    if num_nonnulls(found.customer_id, found.captain_id) <> 1 then continue; end if;
    -- Nobody can be asked or suspended any more.
    if public.is_gone(coalesce(found.customer_id, found.captain_id)) then continue; end if;
    -- Whoever is suspended was decided about.
    if found.customer_id is not null and public.is_customer_suspended(found.customer_id) or exists (
      select from public.suspensions where captain_id = found.captain_id and ended_at is null
    ) then continue; end if;
    select id into open_one from public.signals
      where state in ('new', 'asked') and pattern = found.pattern
        and case when found.phone is null then person_id = coalesce(found.customer_id, found.captain_id)
          else phone = found.phone end
      order by found_at limit 1;
    if open_one is not null then
      update public.signals set evidence = found.evidence, newest_at = found.newest_at
        where id = open_one and newest_at < found.newest_at;
    elsif not exists (
      select from public.signals where pattern = found.pattern and newest_at >= found.newest_at
        and case when found.phone is null then person_id = coalesce(found.customer_id, found.captain_id)
          else phone = found.phone end
    ) then
      insert into public.signals (pattern, customer_id, captain_id, phone, evidence, newest_at)
        values (found.pattern, found.customer_id, found.captain_id, found.phone, found.evidence, found.newest_at);
      written := written + 1;
    end if;
  end loop;
  -- What did not become a drive says nothing about anybody, and the rest has served its time.
  delete from public.signal_facts
    where at < now - make_interval(days => public.number_setting('signalDriveDays'))
      or pattern = 'drives' and until <= now and metres < public.number_setting('signalDriveMetres')
      or pattern = 'place' and at < now - interval '2 hours';
  return written;
end
$$;
revoke all on function look_for_signals() from public;
grant execute on function look_for_signals() to nawaina_server;

-- A warning also comes from a signal --------------------------------------------------------------------------

alter table warnings alter column complaint_id drop not null, add column signal_id uuid references signals,
  add constraint warnings_from_one check (num_nonnulls(complaint_id, signal_id) = 1);
create index warnings_of_a_signal on warnings (signal_id) where signal_id is not null;
create or replace function check_a_warning() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- To the captain about whom somebody complained or whom the signal is about, and never to one who complained.
    if new.complaint_id is not null then
      select captain_id into new.captain_id from public.complaints
        where id = new.complaint_id and side = 'customer';
    else
      select captain_id into new.captain_id from public.signals
        where id = new.signal_id and captain_id is not null and state in ('new', 'asked');
    end if;
    if not found then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'There is nothing to warn this captain of';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' or to_jsonb(new) - 'read_at' is distinct from to_jsonb(old) - 'read_at' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A warning stays as it was sent';
  end if;
  new.read_at := coalesce(old.read_at, clock_timestamp());
  return new;
end
$$;

-- Sessions ---------------------------------------------------------------------------------------------------

-- `lost`: the team ended it, because the phone is not with its owner any more.
alter table phone_sessions drop constraint phone_sessions_ended_why_check,
  add constraint phone_sessions_ended_why_check check (ended_why in ('other_phone', 'left', 'over', 'lost', 'deleted'));

-- Who may, and the log ----------------------------------------------------------------------------------------

alter table role_permissions drop constraint role_permissions_permission_check,
  add constraint role_permissions_permission_check check (
    permission in (
      'readRides', 'readCaptains', 'reviewCaptains', 'changePlaces', 'readMoney', 'changeMoney', 'correctBalances',
      'followAlarms', 'answerPeople', 'decideComplaints', 'readSignals', 'suspendCustomers'
    )
  );
insert into role_permissions (role, permission, is_on) values
  ('support', 'readSignals', true), ('captainReviewer', 'readSignals', true), ('support', 'suspendCustomers', true);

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

-- Somebody who deletes the account (F018) ----------------------------------------------------------------------

-- The row stays and is emptied: rides, ratings and the ledger point to it, and nobody belongs to it any more.
alter table customers add column gone_at timestamptz,
  alter column number drop not null, alter column gender drop not null,
  drop constraint customers_last_name_check,
  add constraint customers_gone check (
    case when gone_at is null then num_nulls(number, gender) = 0 and last_name ~ '\S'
      else num_nonnulls(number, gender, birth_date) = 0 and first_name = 'زبون سابق' and last_name = '' end
  );
alter table captains add column gone_at timestamptz,
  alter column number drop not null,
  drop constraint captains_last_name_check, drop constraint captains_model_check,
  drop constraint captains_colour_check, drop constraint captains_plate_check,
  add constraint captains_gone check (
    case when gone_at is null then number is not null and last_name ~ '\S'
        and model ~ '\S' and length(model) <= 40 and colour ~ '\S' and length(colour) <= 20
        and plate ~ '\S' and length(plate) <= 20
      else number is null and first_name = 'كابتن سابق' and last_name = '' and model = '' and colour = ''
        and plate = '' end
  );
-- The number of somebody who was suspended and left. Without the key of the server nobody finds the number by trying
-- all of them (D-079).
create table suspended_numbers (
  fingerprint bytea not null check (octet_length(fingerprint) = 32),
  app text not null check (app in ('customer', 'captain')),
  -- As it was written when the account was suspended.
  reason text not null check (reason ~ '\S' and length(reason) <= 300),
  until timestamptz not null,
  -- The same for all numbers of one suspension.
  chain uuid not null default gen_random_uuid(),
  primary key (fingerprint, app)
);
create index suspended_numbers_of_one_chain on suspended_numbers (chain);

-- The first date stays, however often somebody comes back and leaves again (D-079). Also called before a suspended
-- customer changes the number: with the old one they would otherwise begin anew after a deletion.
create function keep_the_suspended_number(person uuid, mark bytea) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into public.suspended_numbers as s (fingerprint, app, reason, until, chain)
    select mark, 'customer', reason, coalesce(until, clock_timestamp()
        + make_interval(days => public.number_setting('suspendedNumberDays'))), chain
      from public.customer_suspensions
      where customer_id = person and ended_at is null and (until is null or until > clock_timestamp())
    on conflict on constraint suspended_numbers_pkey
      do update set reason = excluded.reason, until = excluded.until, chain = excluded.chain
      -- Another suspension that lasts longer counts for itself.
      where s.until <= clock_timestamp() or s.chain <> excluded.chain and s.until < excluded.until;
$$;
revoke all on function keep_the_suspended_number(uuid, bytea) from public;
grant execute on function keep_the_suspended_number(uuid, bytea) to nawaina_server;

create function is_gone(person uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from public.customers where id = person and gone_at is not null)
    or exists (select from public.captains where id = person and gone_at is not null)
$$;
-- What stands where somebody had written, so that nothing that shows such a text has to know about it.
create function words_of_the_gone() returns text
language sql immutable set search_path = '' return 'حُذف النص مع الحساب.';

-- Whether nothing happens but that some of these columns lose what somebody who is gone had left there. Everything
-- that is fixed lets this through, and only this.
create function is_emptying(before jsonb, after jsonb, person uuid, columns text[]) returns boolean
language sql stable set search_path = '' as $$
  select before - columns = after - columns
    and not exists (
      select from unnest(columns) as name where after -> name is distinct from before -> name
        and coalesce(after ->> name, '') not in ('', public.words_of_the_gone())
    )
    and public.is_gone(person)
$$;

drop trigger rides_step on rides;
create trigger rides_step before insert on rides for each row execute function check_ride_step();
create trigger rides_step_on before update on rides for each row
  when (case when old.ended_by is null then true else not (
    is_emptying(to_jsonb(old), to_jsonb(new), old.customer_id, '{note,from_name,to_name}')
    or is_emptying(to_jsonb(old), to_jsonb(new), old.captain_id, '{car_model,car_colour,car_plate}')
  ) end) execute function check_ride_step();
drop trigger rides_car on rides;
create trigger rides_car before insert on rides for each row execute function take_the_car_along();
create trigger rides_car_on before update on rides for each row
  when (case when old.ended_by is null then true else
    not is_emptying(to_jsonb(old), to_jsonb(new), old.captain_id, '{car_model,car_colour,car_plate}')
  end) execute function take_the_car_along();
drop trigger ride_quotes_are_fixed on ride_quotes;
create trigger ride_quotes_are_fixed before update on ride_quotes for each row
  when (not is_emptying(to_jsonb(old), to_jsonb(new), old.customer_id, '{from_name,to_name}'))
  execute function check_quote_change();
-- As in 0017, with the first lines about somebody who is gone.
create or replace function check_alarm_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_emptying(to_jsonb(old) - 'person_id', to_jsonb(new) - 'person_id', old.captain_id,
    '{car_model,car_colour,car_plate}') then return new; end if;
  if old.state = 'closed' then
    raise exception 'A closed alarm stays as it is' using errcode = 'check_violation', constraint = 'alarms_step';
  end if;
  if (new.id, new.side, new.pressed_at, new.received_at) is distinct from
      (old.id, old.side, old.pressed_at, old.received_at)
    or (new.customer_id, new.captain_id, new.ride_id, new.car_plate) is distinct from
      (old.customer_id, old.captain_id, old.ride_id, old.car_plate) then
    raise exception 'Who pressed, when and on which ride stays' using errcode = 'check_violation',
      constraint = 'alarms_step';
  end if;
  -- Back to ringing only when the panel of the follower is gone, and closed only by a follower.
  if new.state <> old.state and not (
    (old.state, new.state) in (('ringing', 'followed'), ('followed', 'closed'))
    or (old.state = 'followed' and new.state = 'ringing' and new.lost_follower_id = old.follower_id
      and new.everybody_at is not null)
  ) then
    raise exception 'An alarm does not go from % to %', old.state, new.state
      using errcode = 'check_violation', constraint = 'alarms_step';
  end if;
  if new.state = old.state and new.follower_id is distinct from old.follower_id then
    raise exception 'Nobody takes an alarm from somebody else' using errcode = 'check_violation',
      constraint = 'alarms_step';
  end if;
  return new;
end
$$;
drop trigger complaints_go_their_way on complaints;
create trigger complaints_go_their_way before insert or delete on complaints
  for each row execute function check_a_complaint();
create trigger complaints_go_on before update on complaints for each row
  when (not (
    is_emptying(to_jsonb(old), to_jsonb(new), case old.side when 'customer' then old.customer_id else old.captain_id end,
      '{words}')
    or is_emptying(to_jsonb(old), to_jsonb(new),
      case old.side when 'customer' then old.captain_id else old.customer_id end, '{answer}')
  )) execute function check_a_complaint();
drop trigger lost_items_go_their_way on lost_items;
create trigger lost_items_go_their_way before insert or delete on lost_items
  for each row execute function check_a_lost_item();
create trigger lost_items_go_on before update on lost_items for each row
  when (not is_emptying(to_jsonb(old), to_jsonb(new), old.customer_id, '{words}'))
  execute function check_a_lost_item();
create function whose_suspension(suspension uuid) returns uuid
language sql stable set search_path = '' return (select captain_id from public.suspensions where id = suspension);
drop trigger appeals_stay on appeals;
create trigger appeals_stay before insert on appeals for each row execute function check_an_appeal();
create trigger appeals_go_on before update on appeals for each row
  when (not is_emptying(to_jsonb(old), to_jsonb(new), whose_suspension(old.suspension_id), '{words,picture}'))
  execute function check_an_appeal();
drop trigger applications_go_their_way on applications;
create trigger applications_go_their_way before insert on applications
  for each row execute function check_an_application();
-- One that became a captain was over for good until now.
create trigger applications_go_on before update on applications for each row
  when (not (old.state = 'activated' and new.state = 'erased' and is_gone(old.captain_id)))
  execute function check_an_application();
create or replace function refuse_to_change_a_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and (
    public.is_message_over(old) or public.is_gone(old.writer_id) or exists (
      -- With the team all of it goes, also what the team wrote to somebody by name.
      select from public.conversations c where c.id = old.conversation_id and c.ride_id is null
        and public.is_gone(coalesce(c.customer_id, c.captain_id))
    )
  ) then return old; end if;
  raise exception 'A message is never changed, and erased only when its days are over or its writer is gone'
    using errcode = 'insufficient_privilege';
end
$$;
create or replace function refuse_to_change_an_alarm_line() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and (
    not exists (select from public.alarms where id = old.alarm_id)
    or tg_table_name = 'alarm_places' and exists (
      select from public.alarms where id = old.alarm_id and state = 'closed' and public.is_gone(person_id)
    )
  ) then return old; end if;
  raise exception 'What happened in an alarm is never changed or deleted'
    using errcode = 'insufficient_privilege';
end
$$;

-- A request that was on its way when the account went waits here for the end of the deletion, and then writes nothing.
-- The first argument says whose row it is. The second one is there when somebody else writes it: they are not signed out.
create function refuse_who_is_gone() returns trigger
language plpgsql set search_path = '' as $$
declare
  person uuid;
  gone timestamptz;
begin
  execute 'select ' || tg_argv[0] into person using new;
  if person is null then return new; end if;
  select gone_at into gone from public.customers where id = person for key share;
  if not found then
    select gone_at into gone from public.captains where id = person for key share;
  end if;
  if gone is null then return new; end if;
  if tg_nargs > 1 then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This person has deleted the account';
  end if;
  raise exception 'signed_out' using errcode = 'NW001', detail = 'This account was deleted', hint = 'account_deleted';
end
$$;
create function keep_who_is_gone() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- The version of a captain rises with their papers, also when those are deleted.
  if to_jsonb(new) - 'version' is distinct from to_jsonb(old) - 'version' then
    raise exception 'signed_out' using errcode = 'NW001', detail = 'This account was deleted', hint = 'account_deleted';
  end if;
  return new;
end
$$;
create trigger customers_stay_gone before update on customers for each row
  when (old.gone_at is not null) execute function keep_who_is_gone();
create trigger captains_stay_gone before update on captains for each row
  when (old.gone_at is not null) execute function keep_who_is_gone();
do $$
declare
  one record;
begin
  -- The names come after those of the triggers that fill in whose row it is, and that take the lock of a customer.
  for one in select * from (values
    ('saved_places', '$1.customer_id'), ('customer_photos', '$1.customer_id'), ('consents', '$1.customer_id'),
    ('ride_quotes', '$1.customer_id'), ('rides', '$1.customer_id'), ('lost_items', '$1.customer_id'),
    ('phone_marks', 'coalesce($1.customer_id, $1.captain_id)'),
    ('phone_sessions', 'coalesce($1.customer_id, $1.captain_id)'),
    ('photos', '$1.captain_id'), ('car_changes', '$1.captain_id'), ('non_payment_reports', '$1.captain_id'),
    ('documents', 'coalesce($1.captain_id, (select captain_id from public.car_changes where id = $1.car_change_id))'),
    ('appeals', 'public.whose_suspension($1.suspension_id)'),
    ('complaints', 'case $1.side when ''customer'' then $1.customer_id else $1.captain_id end'),
    ('ratings', 'case $1.side when ''customer'' then $1.customer_id else $1.captain_id end'),
    ('alarms', 'case $1.side when ''customer'' then $1.customer_id else $1.captain_id end'),
    ('conversations', 'case when $1.ride_id is null then coalesce($1.customer_id, $1.captain_id) end')
  ) as mine (name, whose) loop
    execute format('create trigger %I before insert on %I for each row execute function refuse_who_is_gone(%L)',
      one.name || '_not_of_the_gone', one.name, one.whose);
  end loop;
  for one in select * from (values
    ('customer_suspensions', '$1.customer_id'), ('suspensions', '$1.captain_id'), ('warnings', '$1.captain_id'),
    ('cash_handovers', '$1.captain_id'), ('ride_offers', '$1.captain_id'),
    -- Nothing is added to an account that nobody has any more. What an agent owes can still be put right.
    ('corrections', 'case when $1.kind in (''amount'', ''commission'') then $1.captain_id end')
  ) as theirs (name, whose) loop
    execute format('create trigger %I before insert on %I for each row execute function refuse_who_is_gone(%L, ''by others'')',
      one.name || '_not_of_the_gone', one.name, one.whose);
  end loop;
end
$$;
create trigger captain_work_not_of_the_gone before insert or update of at_work_since on captain_work for each row
  when (new.at_work_since is not null) execute function refuse_who_is_gone('$1.captain_id');

-- What is left of a discount goes with the account. It is money that we do not owe any more, and it stays visible.
alter table ledger_accounts drop constraint ledger_accounts_kind_and_owner,
  add constraint ledger_accounts_kind_and_owner check (
    case
      when kind in ('captain_balance', 'top_up_agent', 'company_receivable', 'customer_discount')
        then owner_id is not null
      when kind in ('commission_earned', 'cash_received', 'support_cost', 'agent_shares', 'lapsed_discounts')
        then owner_id is null
      else false
    end
  );
insert into ledger_accounts (kind) values ('lapsed_discounts');
alter table ledger_entries drop constraint ledger_entries_kind_check, add constraint ledger_entries_kind_check
  check (kind in (
    'top_up', 'commission', 'settlement', 'manual_adjustment', 'reversal', 'agent_share', 'payout',
    'discount_granted', 'discount_used', 'discount_lapsed'
  ));
alter table ledger_entries drop constraint ledger_entries_source_type_check,
  add constraint ledger_entries_source_type_check check (
    source_type in ('ride', 'seat_booking', 'top_up', 'settlement', 'support_case', 'payout', 'deletion')
  );
alter table ledger_entries drop constraint ledger_entries_who_makes_what,
  add constraint ledger_entries_who_makes_what check (
    case kind
      when 'commission' then maker_type = 'system'
      when 'agent_share' then maker_type = 'system'
      when 'discount_used' then maker_type = 'system' and source_type = 'ride'
      when 'discount_granted' then maker_type = 'support' and source_type = 'support_case'
      when 'discount_lapsed' then maker_type = 'system' and source_type = 'deletion'
      when 'manual_adjustment' then maker_type = 'support'
      when 'payout' then maker_type = 'support'
      when 'top_up' then maker_type = 'top_up_agent'
      else maker_type <> 'top_up_agent'
    end and (kind = 'discount_lapsed') = (source_type = 'deletion')
  );
-- As in 0019, with the line about 'discount_lapsed'.
create or replace function post_ledger_entry(entry jsonb) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  wanted public.ledger_entries;
  first public.ledger_entries;
  reversed public.ledger_entries;
  lines jsonb := entry -> 'lines';
  line record;
  account uuid;
  accounts uuid[] := '{}';
  amounts bigint[] := '{}';
  manual_limit bigint;
  only_what_is_owed boolean := coalesce((entry ->> 'only_what_is_owed')::boolean, false);
  new_id uuid;
begin
  -- A misspelt name must not pass as a value that is missing.
  if exists (
    select from jsonb_object_keys(entry) as field where field <> all (array[
      'idempotency_key', 'position', 'kind', 'source_type', 'source_id', 'maker_type', 'maker_id',
      'approver_id', 'reason', 'used_values', 'reverses_entry_id', 'occurred_at', 'lines',
      'only_what_is_owed'])
  ) then
    raise exception using errcode = 'NW001', message = 'validation_failed', detail = 'Unknown field';
  end if;
  wanted := jsonb_populate_record(null::public.ledger_entries, entry - 'lines' - 'only_what_is_owed');
  if only_what_is_owed and wanted.kind is distinct from 'settlement' then
    raise exception using errcode = 'NW001', message = 'validation_failed',
      detail = 'Only a settlement is compared with what is owed';
  end if;

  if wanted.kind = 'reversal' then
    if lines is not null then
      raise exception using errcode = 'NW001', message = 'validation_failed',
        detail = 'The lines of a reversal follow from its entry';
    end if;
    select * into reversed from public.ledger_entries where id = wanted.reverses_entry_id;
    if not found then
      raise exception using errcode = 'NW001', message = 'validation_failed',
        detail = 'There is no entry to reverse';
    end if;
    select jsonb_agg(jsonb_build_object(
      'kind', a.kind, 'owner_id', a.owner_id, 'amount', -l.amount, 'currency', a.currency)) into lines
    from public.ledger_lines l join public.ledger_accounts a on a.id = l.account_id
    where l.entry_id = reversed.id;
  end if;

  -- Always in the same order, or two entries could wait for each other (AC-7). Everything that follows
  -- happens after the locks, so that it sees what the entry before this one did.
  for line in
    select * from jsonb_to_recordset(lines) as l (kind text, owner_id uuid, amount bigint, currency text)
    order by l.kind, l.owner_id
  loop
    if line.owner_id is null then
      select id into account from public.ledger_accounts where kind = line.kind and owner_id is null;
    else
      insert into public.ledger_accounts (kind, owner_id) values (line.kind, line.owner_id)
        on conflict (kind, owner_id) do nothing;
      select id into account from public.ledger_accounts where kind = line.kind and owner_id = line.owner_id;
      insert into public.ledger_balances (account_id) values (account) on conflict do nothing;
      perform from public.ledger_balances where account_id = account for update;
    end if;
    if account is null or line.currency is distinct from 'SYP' then
      raise exception using errcode = 'NW001', message = 'validation_failed',
        detail = 'Unknown account or currency';
    end if;
    accounts := accounts || account;
    amounts := amounts || line.amount;
  end loop;

  loop
    select * into first from public.ledger_entries
    where idempotency_key = wanted.idempotency_key and position = wanted.position;
    if found then
      if row(first.kind, first.source_type, first.source_id, first.reverses_entry_id, first.maker_type,
             first.maker_id, first.approver_id, first.reason, first.used_values)
        is not distinct from
         row(wanted.kind, wanted.source_type, wanted.source_id, wanted.reverses_entry_id, wanted.maker_type,
             wanted.maker_id, wanted.approver_id, wanted.reason, wanted.used_values)
        and (select jsonb_object_agg(l.account_id, l.amount) from public.ledger_lines l
             where l.entry_id = first.id)
          = (select jsonb_object_agg(l.account_id, l.amount) from unnest(accounts, amounts) as l (account_id, amount))
      then
        return first.id;
      end if;
      raise exception using errcode = 'NW001', message = 'idempotency_key_reused',
        detail = 'This key was used for another entry';
    end if;

    if wanted.kind = 'reversal' then
      if reversed.kind = 'reversal' then
        raise exception using errcode = 'NW001', message = 'not_reversible',
          detail = 'A reversal cannot be reversed';
      end if;
      if exists (select from public.ledger_entries where reverses_entry_id = reversed.id) then
        raise exception using errcode = 'NW001', message = 'already_reversed',
          detail = 'This entry was reversed before';
      end if;
      -- That cash is in the hand of the captain. Whoever finds the top-up wrong takes the payout back first.
      if reversed.kind = 'top_up' and exists (
        select from public.ledger_lines paid join public.ledger_entries e on e.id = paid.entry_id and e.kind = 'payout'
        join public.ledger_lines cash on cash.entry_id = reversed.id and cash.account_id = paid.account_id
        where paid.number > cash.number
          and not exists (select from public.ledger_entries b where b.reverses_entry_id = e.id)
      ) then
        raise exception using errcode = 'NW001', message = 'not_reversible',
          detail = 'It was paid out since';
      end if;
    end if;

    if (select count(*) < 2 or count(*) <> count(distinct l.account_id) or coalesce(sum(l.amount) <> 0, true)
        from unnest(accounts, amounts) as l (account_id, amount)) then
      raise exception using errcode = 'NW001', message = 'validation_failed',
        detail = 'An entry has at least two lines on different accounts, which add up to zero';
    end if;
    -- Or a person could credit a captain without limit by calling it a settlement (MON-15).
    if exists (
      select from public.ledger_accounts a where a.id = any (accounts) and not case wanted.kind
        when 'top_up' then a.kind in ('top_up_agent', 'captain_balance')
        when 'commission' then a.kind in ('captain_balance', 'company_receivable', 'commission_earned')
        when 'settlement' then a.kind in ('top_up_agent', 'cash_received')
        when 'payout' then a.kind in ('captain_balance', 'cash_received')
        when 'agent_share' then a.kind in ('top_up_agent', 'agent_shares')
        when 'discount_granted' then a.kind in ('captain_balance', 'customer_discount')
        when 'discount_used' then a.kind in ('captain_balance', 'customer_discount')
        when 'discount_lapsed' then a.kind in ('customer_discount', 'lapsed_discounts')
        when 'manual_adjustment' then a.owner_id is not null and a.kind <> 'customer_discount' or a.kind = 'support_cost'
        else true
      end
    ) then
      raise exception using errcode = 'NW001', message = 'validation_failed',
        detail = 'This kind of entry does not touch such an account';
    end if;

    -- Here and not before the call: the balance is locked now, so nobody can make it smaller any more.
    if only_what_is_owed and exists (
      select from unnest(accounts, amounts) as l (account_id, amount)
      join public.ledger_balances b on b.account_id = l.account_id
      where b.amount + l.amount < 0
    ) then
      raise exception using errcode = 'NW001', message = 'more_than_owed',
        detail = 'The agent owes less than this';
    end if;

    -- Never by a word of the caller, and behind the same lock.
    if wanted.kind = 'payout' and exists (
      select from unnest(accounts, amounts) as l (account_id, amount)
      join public.ledger_accounts a on a.id = l.account_id and a.kind = 'captain_balance'
      where l.amount <= 0 or l.amount > public.refundable(a.owner_id)
    ) then
      raise exception using errcode = 'NW001', message = 'more_than_refundable',
        detail = 'The captain has less that was paid in and not used';
    end if;

    wanted.posted_at := clock_timestamp();

    if wanted.approver_id is null
      and (wanted.kind in ('manual_adjustment', 'discount_granted') or (wanted.kind = 'reversal' and wanted.maker_type <> 'system'))
    then
      manual_limit := (public.setting_at('manualEntryLimit', wanted.posted_at) #>> '{}')::bigint;
      if manual_limit is null then
        raise exception 'The setting manualEntryLimit has no value';
      end if;
      if exists (
        select from unnest(accounts, amounts) as new (account_id, amount)
        join public.ledger_accounts a on a.id = new.account_id and a.owner_id is not null
          and a.kind <> 'customer_discount'
        where abs(new.amount) + (
          select coalesce(sum(abs(l.amount)), 0)
          from public.ledger_entries e join public.ledger_lines l on l.entry_id = e.id
          where l.account_id = new.account_id
            and e.kind in ('manual_adjustment', 'discount_granted', 'reversal') and e.maker_type = 'support'
            and e.approver_id is null and e.maker_id = wanted.maker_id
            and e.posted_at >= date_trunc('day', wanted.posted_at, 'Asia/Damascus')
        ) > manual_limit
      ) then
        raise exception using errcode = 'NW001', message = 'second_person_required',
          detail = 'Above the limit of one person for this account and day';
      end if;
    end if;

    -- A conflict means that the same key, or another reversal, was saved a moment ago on accounts that
    -- did not make us wait. The next round finds it.
    insert into public.ledger_entries (
      idempotency_key, position, kind, source_type, source_id, maker_type, maker_id, approver_id, reason,
      used_values, reverses_entry_id, occurred_at, posted_at)
    values (
      wanted.idempotency_key, wanted.position, wanted.kind, wanted.source_type, wanted.source_id,
      wanted.maker_type, wanted.maker_id, wanted.approver_id, wanted.reason, wanted.used_values,
      wanted.reverses_entry_id, coalesce(wanted.occurred_at, wanted.posted_at), wanted.posted_at)
    on conflict do nothing
    returning id into new_id;
    exit when found;
  end loop;

  insert into public.ledger_lines (entry_id, account_id, amount)
  select new_id, l.account_id, l.amount from unnest(accounts, amounts) as l (account_id, amount);
  update public.ledger_balances b set amount = b.amount + l.amount
  from unnest(accounts, amounts) as l (account_id, amount) where b.account_id = l.account_id;
  return new_id;
end;
$$;

-- Whoever is gone has no discount when the transaction ends, and gets none afterwards.
create function check_a_discount_of_the_gone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select from public.ledger_accounts a join public.ledger_balances b on b.account_id = a.id
    join public.customers c on c.id = a.owner_id and c.gone_at is not null
    where a.kind = 'customer_discount' and b.amount <> 0
      and (tg_table_name = 'customers' and c.id = (to_jsonb(new) ->> 'id')::uuid
        or tg_table_name = 'ledger_balances' and a.id = (to_jsonb(new) ->> 'account_id')::uuid)
  ) then
    raise exception 'Somebody who is gone has a discount' using errcode = 'check_violation',
      constraint = 'customer_discount_of_the_gone';
  end if;
  return null;
end
$$;
create constraint trigger customers_leave_no_discount after update on customers
  deferrable initially deferred for each row when (old.gone_at is null and new.gone_at is not null)
  execute function check_a_discount_of_the_gone();
create constraint trigger ledger_balances_not_of_the_gone after insert or update on ledger_balances
  deferrable initially deferred for each row when (new.amount < 0)
  execute function check_a_discount_of_the_gone();

-- As `refundable` in 0019, before it is rounded: the sheet has to say what happens to the rest of the captain's own cash.
create function paid_in_left(captain uuid) returns bigint
language plpgsql stable set search_path = '' as $$
declare
  line record;
  paid_in bigint := 0;
  given bigint := 0;
  debt bigint := 0;
  part bigint;
begin
  for line in
    select e.kind, abs(l.amount) as amount, l.amount < 0 as comes_in
    from public.ledger_accounts a
    join public.ledger_lines l on l.account_id = a.id
    join public.ledger_entries e on e.id = l.entry_id
    where a.kind = 'captain_balance' and a.owner_id = captain and e.kind <> 'reversal'
      and not exists (select from public.ledger_entries b where b.reverses_entry_id = e.id)
    order by l.number
  loop
    if line.comes_in then
      part := least(debt, line.amount);
      debt := debt - part;
      if line.kind in ('top_up', 'discount_used') then
        paid_in := paid_in + line.amount - part;
      else
        given := given + line.amount - part;
      end if;
    else
      if line.kind = 'payout' then
        part := least(paid_in, line.amount);
        paid_in := paid_in - part;
        line.amount := line.amount - part;
      end if;
      part := least(given, line.amount);
      given := given - part;
      line.amount := line.amount - part;
      part := least(paid_in, line.amount);
      paid_in := paid_in - part;
      debt := debt + line.amount - part;
    end if;
  end loop;
  return paid_in;
end
$$;
create or replace function refundable(captain uuid) returns bigint
language sql stable set search_path = '' as $$ select public.paid_in_left(captain) / 1000 * 1000 $$;

-- What stands in the way of a deletion, the first of it, or null. The sheet and the deletion both ask here.
create function what_blocks_a_deletion(app text, person uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  now constant timestamptz := clock_timestamp();
  one record;
  -- A customer may still complain about a ride of this captain until then (RIDE-37).
  helped_until timestamptz;
  a_day constant interval := interval '24 hours';
  quiet_until timestamptz;
begin
  select r.id, r.number into one from public.rides r
    where case app when 'customer' then r.customer_id else r.captain_id end = person and r.ended_by is null limit 1;
  if found then
    return jsonb_build_object('reason', 'ride', 'rideId', one.id, 'ride', 'N-' || one.number);
  end if;
  if exists (select from public.alarms where side = app and person_id = person and state <> 'closed') then
    return jsonb_build_object('reason', 'alarm');
  end if;
  if app = 'captain' then
    select max(public.can_be_helped_until(o.ride_id)) into helped_until from public.ride_offers o
      where o.captain_id = person and o.answer = 'accepted' and public.last_captain_of(o.ride_id) = person;
    select h.id into one from public.cash_handovers h
      where h.captain_id = person and public.handover_state(h.state, h.ends_at) = 'waiting' limit 1;
    if found then return jsonb_build_object('reason', 'handover', 'caseId', one.id); end if;
  end if;
  select x.*, r.number as ride into one from public.complaints x join public.rides r on r.id = x.ride_id
    where case app when 'customer' then x.customer_id else x.captain_id end = person and x.closed_at is null
    order by x.due_at limit 1;
  if found then
    return jsonb_build_object('reason', 'complaint', 'caseId', one.id, 'case', 'S-' || one.number,
      'rideId', one.ride_id, 'ride', 'N-' || one.ride, 'isMine', one.side = app, 'answerBy', one.due_at,
      'canAnswer', one.side <> app and one.answer is null and coalesce(one.answer_until > now, false),
      'from', case when helped_until > now then helped_until end);
  end if;
  if exists (
    select from public.corrections c left join public.complaints x on x.id = c.complaint_id
    where c.state = 'waiting' and case app when 'customer' then x.customer_id else c.captain_id end = person
  ) or app = 'captain' and exists (
    select from public.non_payment_reports where captain_id = person and state in ('sent', 'waiting')
  ) then
    return jsonb_build_object('reason', 'correction');
  end if;
  if helped_until > now then
    return jsonb_build_object('reason', 'recent_ride', 'from', helped_until,
      'rideAt', helped_until - make_interval(days => public.number_setting('complaintDays')));
  end if;
  -- The other side may have pressed the button, and our team then needs this number. Everybody waits a day, whether
  -- somebody pressed or not, and an open alarm changes nothing: or the answer would say who asked for help (D-086).
  if app = 'customer' then
    select max(e.received_at) + a_day into quiet_until
      from public.rides r join public.ride_events e on e.ride_id = r.id and e.to_state = r.state
      where r.customer_id = person
        and exists (select from public.ride_offers o where o.ride_id = r.id and o.answer = 'accepted');
  else
    -- Also after a ride that they gave back and another captain drove.
    select max(e.received_at) + a_day into quiet_until
      from public.ride_offers o join public.ride_events e on e.ride_id = o.ride_id and e.captain_id = person
      where o.captain_id = person and o.answer = 'accepted';
  end if;
  if quiet_until > now then return jsonb_build_object('reason', 'recent_ride', 'from', quiet_until); end if;
  if app = 'captain' and public.refundable(person) > 0 then return jsonb_build_object('reason', 'balance'); end if;
  return null;
end
$$;

-- All of it or nothing. The server holds the rides, the work and the row of the person before it calls this.
-- `mark` is the fingerprint of `known`, which the server has read without a lock.
create function delete_account(app text, person uuid, known text, mark bytea) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  now timestamptz;
  blocked jsonb;
  its_number text;
  why text;
  discount bigint;
  own_names text[];
  its_applications uuid[];
begin
  if app is null or app not in ('customer', 'captain') then raise exception 'Unknown app'; end if;
  -- In the order of everybody: the rides, and then the person. Whoever holds a conversation waits for no person.
  perform from public.rides where case app when 'customer' then customer_id else captain_id end = person
    order by id for update;
  if app = 'customer' then perform public.lock_customer(person); end if;
  if app = 'customer' then
    select number into its_number from public.customers where id = person and gone_at is null for update;
  else
    select number into its_number from public.captains where id = person and gone_at is null for update;
  end if;
  if not found then
    raise exception 'signed_out' using errcode = 'NW001', detail = 'This account was deleted', hint = 'account_deleted';
  end if;
  -- They have changed the number at this moment. The server tries again.
  if its_number <> known then
    raise exception 'The number has changed' using errcode = 'serialization_failure';
  end if;
  blocked := public.what_blocks_a_deletion(app, person);
  if blocked is not null then
    raise exception 'deletion_blocked' using errcode = 'NW001', detail = 'Something has to end first',
      hint = blocked ->> 'reason';
  end if;
  now := clock_timestamp();

  if app = 'customer' then
    perform public.keep_the_suspended_number(person, mark);
  else
    select reason into why from public.suspensions where captain_id = person and ended_at is null
      order by suspended_at limit 1;
  end if;
  if why is not null then
    insert into public.suspended_numbers as s (fingerprint, app, reason, until)
      values (mark, app, why, now + make_interval(days => public.number_setting('suspendedNumberDays')))
      on conflict on constraint suspended_numbers_pkey do update set reason = excluded.reason, until = excluded.until
        where s.until <= now;
  end if;

  if app = 'customer' then
    update public.customers set gone_at = now, number = null, first_name = 'زبون سابق', last_name = '',
      gender = null, birth_date = null where id = person;
    discount := public.discount_of(person);
    if discount > 0 then
      perform public.post_ledger_entry(jsonb_build_object(
        'idempotency_key', person, 'position', 1, 'kind', 'discount_lapsed', 'source_type', 'deletion',
        'source_id', person, 'maker_type', 'system', 'used_values', '{}'::jsonb, 'lines', jsonb_build_array(
          jsonb_build_object('kind', 'customer_discount', 'owner_id', person, 'amount', discount, 'currency', 'SYP'),
          jsonb_build_object('kind', 'lapsed_discounts', 'owner_id', null, 'amount', -discount, 'currency', 'SYP'))));
    end if;
    -- The places of a ride stay, because the receipt of the captain shows them. What this customer called one does not;
    -- the landmark beside it is everybody's.
    select coalesce(array_agg(n), '{}') into own_names
      from (select name from public.saved_places where customer_id = person and name is not null) as mine (n);
    delete from public.ride_quotes q where q.customer_id = person
      and not exists (select from public.rides where quote_id = q.id)
      and not exists (select from public.ride_prices where quote_id = q.id);
    update public.ride_quotes set
        from_name = case when from_name <> all (own_names) then from_name end,
        to_name = case when to_name <> all (own_names) then to_name end
      where customer_id = person and (from_name = any (own_names) or to_name = any (own_names));
    update public.rides set
        note = null,
        from_name = case when from_name <> all (own_names) then from_name end,
        to_name = case when to_name <> all (own_names) then to_name end
      where customer_id = person
        and (note is not null or from_name = any (own_names) or to_name = any (own_names));
    delete from public.share_links where ride_id in (select id from public.rides where customer_id = person);
    update public.lost_items set words = public.words_of_the_gone() where customer_id = person;
    delete from public.saved_places where customer_id = person;
    delete from public.customer_photos where customer_id = person;
    delete from public.customer_suspensions where customer_id = person;
  else
    perform public.take_off_work(person);
    update public.captains set gone_at = now, number = null, first_name = 'كابتن سابق', last_name = '', model = '',
      colour = '', plate = '' where id = person;
    update public.rides set car_model = '', car_colour = '', car_plate = '' where captain_id = person;
    update public.alarms set car_model = '', car_colour = '', car_plate = ''
      where captain_id = person and car_plate is not null;
    with recursive its (id, previous_id) as (
      select id, previous_id from public.applications where captain_id = person or phone = its_number
      union select a.id, a.previous_id from public.applications a join its on its.previous_id = a.id
    ) select coalesce(array_agg(id), '{}') into its_applications from its;
    delete from public.documents where captain_id = person or application_id = any (its_applications)
      or car_change_id in (select id from public.car_changes where captain_id = person);
    delete from public.car_changes where captain_id = person;
    delete from public.photos where captain_id = person;
    delete from public.phone_sessions where application_id = any (its_applications);
    update public.applications set state = 'erased', captain_id = null, phone = null, first_name = null,
        last_name = null, vehicle_type = null, model = null, colour = null, plate = null, is_own_car = null,
        interview_note = null, reason = null, changed_at = now, version = version + 1
      where id = any (its_applications) and state <> 'erased';
    update public.appeals set words = public.words_of_the_gone(), picture = null
      where suspension_id in (select id from public.suspensions where captain_id = person);
    -- An agent who looked for the number, and only a hash of it stands there. Everybody can calculate that one.
    delete from public.phone_requests where outcome ->> 'captainId' = person::text;
  end if;

  delete from public.alarm_places where alarm_id in (
    select id from public.alarms where side = app and person_id = person);
  update public.complaints set words = public.words_of_the_gone()
    where side = app and words is not null
      and case app when 'customer' then customer_id else captain_id end = person;
  update public.complaints set answer = public.words_of_the_gone()
    where side <> app and answer is not null
      and case app when 'customer' then customer_id else captain_id end = person;
  delete from public.messages m using public.conversations c where c.id = m.conversation_id
    and case app when 'customer' then c.customer_id else c.captain_id end = person
    and (m.writer_id = person or c.ride_id is null);
  delete from public.conversations
    where ride_id is null and case app when 'customer' then customer_id else captain_id end = person;
  update public.signals set phone = null where person_id = person and phone is not null;
  delete from public.phone_marks where coalesce(customer_id, captain_id) = person;
  -- An old code opened an old session. Sent once more, it may not open the account that comes after this one.
  update public.sign_in_codes set ended_why = 'replaced', used_key = null, sign_up_hash = null, sign_up_until = null,
      signed_up_key = null, phone_mark = null
    where number = its_number and sign_in_codes.app = delete_account.app and ended_why = 'used';
  delete from public.phone_requests where person_id = person;
  -- The phone that asked may not hear the answer. It asks again, and reads from its session that the account is gone.
  delete from public.phone_sessions where coalesce(customer_id, captain_id) = person and ended_at is not null;
  update public.phone_sessions set ended_at = now, ended_why = 'deleted'
    where coalesce(customer_id, captain_id) = person;
end
$$;
revoke all on function delete_account(text, uuid, text, bytea) from public;
grant execute on function delete_account(text, uuid, text, bytea) to nawaina_server;

-- What remains of a deletion by time: the kept numbers after their year, and the ended sessions after 30 days.
create function erase_what_is_left_of_the_gone() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  erased integer;
begin
  delete from public.phone_sessions
    where ended_why = 'deleted' and ended_at < clock_timestamp() - interval '30 days';
  update public.customer_suspensions set ended_at = until where ended_at is null and until <= clock_timestamp();
  delete from public.suspended_numbers where until <= clock_timestamp();
  get diagnostics erased = row_count;
  return erased;
end
$$;
revoke all on function erase_what_is_left_of_the_gone() from public;
grant execute on function erase_what_is_left_of_the_gone() to nawaina_server;

-- Without the clocks: the database writes those.
grant select on signal_facts to nawaina_server;
grant select, insert (fingerprint, customer_id, captain_id), update (last_seen) on phone_marks to nawaina_server;
grant update (phone_mark) on sign_in_codes to nawaina_server;
grant insert (phone_mark), update (phone_mark) on phone_sessions to nawaina_server;
grant
  select,
  insert (customer_id, reason, suspended_by, until, chain),
  update (ended_by, ended_at)
  on customer_suspensions to nawaina_server;
grant select, update (state, asked_by, reason, decided_by) on signals to nawaina_server;
grant insert (signal_id) on warnings to nawaina_server;
-- A mark is written by the deletion alone. The team takes one away when it gives the account back.
grant select, delete on suspended_numbers to nawaina_server;
