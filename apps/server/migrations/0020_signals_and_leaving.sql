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
  if old.place is null or old.at_work_since is null or new.place_at <= old.place_at then return null; end if;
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
  ended_by uuid references staff,
  ended_at timestamptz,
  constraint customer_suspensions_by_a_person check ((suspended_by is null) = (until is not null)),
  constraint customer_suspensions_ended check (ended_by is null or ended_at is not null)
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
create unique index signals_one_open on signals (person_id, pattern) where state in ('new', 'asked');
create unique index signals_one_open_per_phone on signals (phone) where state in ('new', 'asked') and phone is not null;
create index signals_of_a_person on signals (person_id, pattern, newest_at desc);
create index signals_by_time on signals (found_at desc);

create function check_a_signal() returns trigger
language plpgsql set search_path = '' as $$
declare
  decided constant text[] := '{warned,suspended,nothing}';
begin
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
      select 'pair', null::uuid, captain_id, null::bytea, max(state_since),
          jsonb_agg(jsonb_build_object('at', state_since, 'rideId', id, 'otherId', customer_id) order by state_since)
        from public.rides
        where state = 'completed' and state_since > now - make_interval(days => public.number_setting('signalPairDays'))
        group by captain_id, customer_id having count(*) >= public.number_setting('signalPairRides')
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
          case when m.customer_id is not null then public.is_customer_suspended(m.customer_id)
            else exists (select from public.suspensions s where s.captain_id = m.captain_id and s.ended_at is null)
          end as is_suspended
        from public.phone_marks m
          left join public.customers c on c.id = m.customer_id left join public.captains k on k.id = m.captain_id
    ), phones as (
      select fingerprint, max(first_seen) as newest_at,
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
    select * from drives union all select * from places
      -- The captain with the most of them, when there are several customers.
      union all select * from (select distinct on (captain_id) * from pairs order by captain_id, 5 desc) as one
      union all select * from given_up union all select * from averages
      union all select 'phone', customer_id, captain_id, fingerprint, newest_at, evidence from phones
  loop
    if num_nonnulls(found.customer_id, found.captain_id) <> 1 then continue; end if;
    -- Whoever is suspended was decided about.
    if found.customer_id is not null and public.is_customer_suspended(found.customer_id) or exists (
      select from public.suspensions where captain_id = found.captain_id and ended_at is null
    ) then continue; end if;
    select id into open_one from public.signals
      where state in ('new', 'asked') and pattern = found.pattern
        and (person_id = coalesce(found.customer_id, found.captain_id) or phone = found.phone)
      order by found_at limit 1;
    if open_one is not null then
      update public.signals set evidence = found.evidence, newest_at = found.newest_at
        where id = open_one and newest_at < found.newest_at;
    elsif not exists (
      select from public.signals where pattern = found.pattern and newest_at >= found.newest_at
        and (person_id = coalesce(found.customer_id, found.captain_id) or phone = found.phone)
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
  add constraint phone_sessions_ended_why_check check (ended_why in ('other_phone', 'left', 'over', 'lost'));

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

-- Without the clocks: the database writes those.
grant select on signal_facts to nawaina_server;
grant select, insert (fingerprint, customer_id, captain_id), update (last_seen) on phone_marks to nawaina_server;
grant
  select,
  insert (customer_id, reason, suspended_by, until),
  update (ended_by, ended_at)
  on customer_suspensions to nawaina_server;
grant select, update (state, asked_by, reason, decided_by) on signals to nawaina_server;
grant insert (signal_id) on warnings to nawaina_server;
