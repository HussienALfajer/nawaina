-- S-023: the family follows a ride, and the emergency button reaches somebody (M1.4).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_safety check (
  case name
    when 'policePhone' then value = 'null' or coalesce(value #>> '{}' ~ '^\+?\d{3,15}$', false)
    when 'alarmEscalateSeconds' then value::text ~ '^\d{2,3}$' and (value #>> '{}')::int between 15 and 300
    when 'shareAfterArrivalMinutes' then value::text ~ '^\d{1,4}$' and (value #>> '{}')::int between 0 and 1440
    when 'alarmDays' then value::text ~ '^\d{2,4}$' and (value #>> '{}')::int between 30 and 1095
    when 'trackDays' then value::text ~ '^\d{2,4}$' and (value #>> '{}')::int between 30 and 1095
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('policePhone', 'null', '-infinity', 'Starting value: none, so nobody sees the button'),
  ('alarmEscalateSeconds', '60', '-infinity', 'Starting value (D-076)'),
  ('shareAfterArrivalMinutes', '120', '-infinity', 'Starting value (D-078)'),
  ('alarmDays', '365', '-infinity', 'Starting value until L-09'),
  ('trackDays', '90', '-infinity', 'Starting value until L-09');

-- The family follows (F009) --------------------------------------------------------------------------------

create table share_links (
  id uuid primary key default uuidv7(),
  ride_id uuid not null references rides,
  -- 128 random bits. A copy of the database opens no ride: the second one is encrypted, for the phone of the customer.
  token_hash bytea not null unique,
  token bytea not null,
  made_at timestamptz not null default clock_timestamp(),
  stopped_at timestamptz
);
create unique index share_links_one_living on share_links (ride_id) where stopped_at is null;

-- Panels that are open, and who is on duty -----------------------------------------------------------------

create table staff_presence (
  -- Made by the page. Two windows of one person are two panels.
  id uuid primary key,
  staff_id uuid not null references staff,
  seen_at timestamptz not null default clock_timestamp(),
  -- A browser plays nothing before somebody has touched the page.
  has_sound boolean not null,
  -- The page said that it was closed.
  left_at timestamptz,
  -- «جرّب الجرس»
  bell_at timestamptz
);
create index staff_presence_of_a_person on staff_presence (staff_id, seen_at desc);

create table duty_hours (
  id uuid primary key default uuidv7(),
  -- A night across midnight is two rows, and one line for people.
  shift uuid not null,
  staff_id uuid not null references staff,
  -- As PostgreSQL counts: 0 is Sunday.
  weekday smallint not null check (weekday between 0 and 6),
  first_hour smallint not null check (first_hour between 0 and 23),
  end_hour smallint not null check (end_hour <= 24),
  constraint duty_hours_end check (end_hour > first_hour),
  constraint duty_hours_once exclude using gist (
    staff_id with =, weekday with =, int4range(first_hour, end_hour) with &&
  )
);
create index duty_hours_of_a_shift on duty_hours (shift);

-- Who may follow alarms: the owner always, the others as the owner has switched it.
create function who_follows_alarms() returns setof uuid
language sql stable set search_path = '' as $$
  select s.id from public.staff s
  where s.stopped_at is null and (s.role = 'owner' or exists (
    select from public.role_permissions p where p.role = s.role and p.permission = 'followAlarms' and p.is_on
  ))
$$;
create function who_is_on_duty() returns setof uuid
language sql stable set search_path = '' as $$
  select distinct d.staff_id
  from public.duty_hours d, (select clock_timestamp() at time zone 'Asia/Damascus' as at) as syria
  where d.weekday = extract(dow from syria.at)
    and extract(hour from syria.at) >= d.first_hour and extract(hour from syria.at) < d.end_hour
    and d.staff_id in (select public.who_follows_alarms())
$$;
-- Open means a sign of life within the last 15 seconds (M1.4). With sound where somebody has to hear it.
create function is_panel_open(person uuid, loud boolean) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.staff_presence p
    where p.staff_id = person and p.left_at is null and p.seen_at > clock_timestamp() - interval '15 seconds'
      and (p.has_sound or not loud)
  )
$$;

-- Alarms (F010, F046) --------------------------------------------------------------------------------------

create table alarms (
  id uuid primary key default uuidv7(),
  -- Who pressed. The other one is there when it happened on a ride.
  side text not null check (side in ('customer', 'captain')),
  customer_id uuid references customers,
  captain_id uuid references captains,
  person_id uuid not null generated always as (case side when 'customer' then customer_id else captain_id end) stored,
  ride_id uuid references rides,
  -- The car of the moment of the press: the ride may get another one.
  car_type text,
  car_model text,
  car_colour text,
  car_plate text,
  pressed_at timestamptz not null,
  received_at timestamptz not null default clock_timestamp(),
  state text not null default 'ringing' check (state in ('ringing', 'followed', 'closed')),
  -- From when on it rings at everybody, and why.
  everybody_at timestamptz,
  everybody_why text check (everybody_why in ('nobody_on_duty', 'no_answer', 'follower_gone')),
  follower_id uuid references staff,
  followed_at timestamptz,
  -- Whose panel was away for too long, until somebody else follows.
  lost_follower_id uuid references staff,
  -- «أنا بخير». It closes nothing.
  fine_at timestamptz,
  -- Why there is no place. Empty with the first one.
  no_place text check (no_place in ('refused', 'unknown')),
  reason text,
  closed_at timestamptz,
  constraint alarms_ride check (
    (ride_id is null and num_nonnulls(customer_id, captain_id) = 1
      and num_nonnulls(car_type, car_model, car_colour, car_plate) = 0)
    or (ride_id is not null and num_nonnulls(customer_id, captain_id) = 2
      and num_nonnulls(car_type, car_model, car_colour, car_plate) = 4)
  ),
  constraint alarms_everybody check ((everybody_at is null) = (everybody_why is null)),
  constraint alarms_follower check (
    (state = 'ringing' and follower_id is null and followed_at is null)
    or (state <> 'ringing' and follower_id is not null and followed_at is not null)
  ),
  -- Only after somebody followed, and never without a word about it.
  constraint alarms_closed check (
    (state = 'closed') = (closed_at is not null) and (state = 'closed') = (reason is not null)
    and (reason is null or length(btrim(reason)) between 4 and 200)
  )
);
create unique index alarms_one_open on alarms (person_id) where state <> 'closed';
create index alarms_open on alarms (received_at) where state <> 'closed';
create index alarms_closed_ones on alarms (received_at desc);

create function check_alarm_change() returns trigger
language plpgsql set search_path = '' as $$
begin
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
create trigger alarms_step before update on alarms for each row execute function check_alarm_change();

create table alarm_places (
  id bigint generated always as identity primary key,
  alarm_id uuid not null references alarms on delete cascade,
  place geography(point, 4326) not null,
  accuracy real,
  happened_at timestamptz not null,
  received_at timestamptz not null default clock_timestamp()
);
create index alarm_places_of_an_alarm on alarm_places (alarm_id, id desc);

create table alarm_events (
  id bigint generated always as identity primary key,
  alarm_id uuid not null references alarms on delete cascade,
  kind text not null check (kind in ('pressed', 'rang', 'followed', 'given_up', 'fine', 'called', 'closed')),
  staff_id uuid references staff,
  -- At whom it rang and why, or whom somebody called.
  details jsonb not null default '{}',
  happened_at timestamptz not null default clock_timestamp()
);
create index alarm_events_of_an_alarm on alarm_events (alarm_id, id);

-- Fixed, until the alarm itself is erased by time (INV-12). Its rows go with it and never alone.
create function refuse_to_change_an_alarm_line() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and not exists (select from public.alarms where id = old.alarm_id) then return old; end if;
  raise exception 'What happened in an alarm is never changed or deleted'
    using errcode = 'insufficient_privilege';
end
$$;
create trigger alarm_places_are_fixed before update or delete on alarm_places
  for each row execute function refuse_to_change_an_alarm_line();
create trigger alarm_events_are_fixed before update or delete on alarm_events
  for each row execute function refuse_to_change_an_alarm_line();

-- Erases what is older than its days. The server itself may delete nothing here.
create function erase_old_alarms() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  erased integer;
begin
  delete from public.alarms where state = 'closed'
    and closed_at < clock_timestamp() - make_interval(days => (public.setting_at('alarmDays') #>> '{}')::int);
  get diagnostics erased = row_count;
  return erased;
end
$$;
-- The driven route of a ride that ended long ago. What the ride cost and how it ended stays.
create function erase_old_tracks() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  erased integer;
begin
  delete from public.ride_track t using public.rides r
    where r.id = t.ride_id and r.ended_by is not null
      and r.state_since < clock_timestamp() - make_interval(days => (public.setting_at('trackDays') #>> '{}')::int);
  get diagnostics erased = row_count;
  return erased;
end
$$;
revoke all on function erase_old_alarms(), erase_old_tracks() from public;
grant execute on function erase_old_alarms(), erase_old_tracks() to nawaina_server;

-- Every open panel looks again. No phone hears of it here: the one that pressed asks by itself, and nothing may reach
-- the other side (AC-8).
create function tell_about_an_alarm() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', 'alarms');
  return null;
end
$$;
create trigger alarms_are_told after insert or update on alarms for each row execute function tell_about_an_alarm();

-- Who may, and the log -------------------------------------------------------------------------------------

alter table role_permissions drop constraint role_permissions_permission_check,
  add constraint role_permissions_permission_check check (
    permission in (
      'readRides', 'readCaptains', 'reviewCaptains', 'changePlaces', 'readMoney', 'changeMoney', 'correctBalances',
      'followAlarms'
    )
  );
insert into role_permissions (role, permission, is_on)
  values ('support', 'followAlarms', true), ('phoneAgent', 'followAlarms', true);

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
    when 'alarm_closed' then kind = 'people' and staff_id is not null and subject is not null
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

grant select, insert (ride_id, token_hash, token), update (stopped_at), delete on share_links to nawaina_server;
grant select, insert (id, staff_id, has_sound), update (seen_at, has_sound, left_at, bell_at), delete
  on staff_presence to nawaina_server;
grant select, insert (shift, staff_id, weekday, first_hour, end_hour), delete on duty_hours to nawaina_server;
grant
  select,
  insert (side, customer_id, captain_id, ride_id, car_type, car_model, car_colour, car_plate, pressed_at, no_place),
  update (
    state, everybody_at, everybody_why, follower_id, followed_at, lost_follower_id, fine_at, no_place, reason, closed_at
  )
  on alarms to nawaina_server;
grant select, insert (alarm_id, place, accuracy, happened_at) on alarm_places to nawaina_server;
grant select, insert (alarm_id, kind, staff_id, details) on alarm_events to nawaina_server;
