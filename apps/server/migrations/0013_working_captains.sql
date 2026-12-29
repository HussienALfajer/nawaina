-- S-018: a paper ends, a car or a portrait changes, and a captain is suspended with a reason and answered
-- (F047, CAP-3, CAP-6, CAP-8, CAP-20, CAP-24). What must never happen, the database refuses by itself.

-- A ride keeps the car it was accepted with ---------------------------------------------------------------

alter table rides
  add column car_type text,
  add column car_model text,
  add column car_colour text,
  add column car_plate text;
-- A ride that has ended is never changed, but for this once, and no phone has to hear of it.
alter table rides disable trigger user;
update rides r set car_type = k.vehicle_type, car_model = k.model, car_colour = k.colour, car_plate = k.plate
  from captains k where k.id = r.captain_id;
alter table rides enable trigger user;
alter table rides add constraint rides_car check (
  num_nonnulls(car_type, car_model, car_colour, car_plate) = case when captain_id is null then 0 else 4 end
);

create function take_the_car_along() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.captain_id is distinct from old.captain_id then
    select k.vehicle_type, k.model, k.colour, k.plate
      into new.car_type, new.car_model, new.car_colour, new.car_plate
      from (select new.captain_id as id) as whose left join public.captains k on k.id = whose.id;
  elsif (new.car_type, new.car_model, new.car_colour, new.car_plate)
    is distinct from (old.car_type, old.car_model, old.car_colour, old.car_plate) then
    raise exception 'A ride keeps its car' using errcode = 'check_violation', constraint = 'rides_step';
  end if;
  return new;
end
$$;
create trigger rides_car before insert or update on rides for each row execute function take_the_car_along();

-- Suspended, and by whom ----------------------------------------------------------------------------------

create table suspensions (
  id uuid primary key default uuidv7(),
  captain_id uuid not null references captains,
  -- As the captain reads it. It never changes.
  reason text not null check (reason ~ '\S' and length(reason) <= 300),
  -- The paper that ended, when it was for one. Its kind and not its row, which goes when a newer one is accepted.
  paper text check (paper in (
    'portrait', 'criminalRecord', 'identityCard', 'drivingLicence', 'carPapers', 'carPhotos', 'insurance',
    'transportPermit', 'ownerConsent', 'ownerIdentityCard'
  )),
  suspended_by uuid references staff,
  suspended_at timestamptz not null default clock_timestamp(),
  -- Only what this migration made has nobody who did it. The server cannot write this column.
  is_from_before boolean not null default false,
  ended_by uuid references staff,
  ended_at timestamptz,
  version integer not null default 1,
  constraint suspensions_by_a_person check ((suspended_by is null) = is_from_before),
  constraint suspensions_ended check ((ended_by is null) = (ended_at is null))
);
create unique index suspensions_one_open on suspensions (captain_id) where ended_at is null;
create index suspensions_of_a_captain on suspensions (captain_id, suspended_at desc);

create table appeals (
  id uuid primary key default uuidv7(),
  suspension_id uuid not null references suspensions,
  words text not null check (words ~ '\S' and length(words) <= 1000),
  -- Encrypted like the picture of a paper, and bound to this row.
  picture bytea check (octet_length(picture) <= 600 * 1024 + 28),
  created_at timestamptz not null default clock_timestamp(),
  -- As the captain reads it, when the suspension stays.
  answer text check (answer ~ '\S' and length(answer) <= 1000),
  outcome text check (outcome in ('kept', 'lifted')),
  answered_by uuid references staff,
  answered_at timestamptz,
  constraint appeals_answered check (num_nonnulls(outcome, answered_by, answered_at) in (0, 3)),
  constraint appeals_kept_with_words check ((answer is not null) = (outcome is not distinct from 'kept'))
);
create unique index appeals_one_waits on appeals (suspension_id) where answered_at is null;
create index appeals_of_a_suspension on appeals (suspension_id, created_at desc);

-- CAP-24: until when somebody of the reviewers may answer.
create function answer_by(asked timestamptz) returns timestamptz
language sql stable set search_path = ''
return asked + make_interval(hours => (public.setting_at('appealHours', asked))::text::integer);
-- Whether one appeal of this suspension has waited too long. Nothing has to run for it, so a server that stood
-- still changes nothing. What has come to the owner stays there, later appeals included.
create function is_with_owner(suspension uuid) returns boolean
language sql volatile set search_path = '' as $$
  select exists (
    select from public.appeals a where a.suspension_id = suspension
      and coalesce(a.answered_at, clock_timestamp()) >= public.answer_by(a.created_at)
  )
$$;
create function refuse_who_is_late(suspension uuid, person uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if public.is_with_owner(suspension)
    and not exists (select from public.staff where id = person and role = 'owner') then
    raise exception 'appeal_with_owner' using errcode = 'NW001', detail = 'Only the owner answers this now';
  end if;
end
$$;

create function check_a_suspension() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.id, new.captain_id, new.reason, new.paper, new.suspended_by, new.is_from_before)
    is distinct from (old.id, old.captain_id, old.reason, old.paper, old.suspended_by, old.is_from_before)
    or old.ended_at is not null then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A suspension stays as it was written';
  end if;
  if new.ended_at is not null then perform public.refuse_who_is_late(old.id, new.ended_by); end if;
  return new;
end
$$;
create trigger suspensions_stay before update on suspensions for each row execute function check_a_suspension();

create function check_an_appeal() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if exists (select from public.suspensions where id = new.suspension_id and ended_at is not null) then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'This suspension is over';
    end if;
    return new;
  end if;
  if (new.id, new.suspension_id, new.words, new.picture) is distinct from
      (old.id, old.suspension_id, old.words, old.picture)
    or old.answered_at is not null
      and (new.answer, new.outcome, new.answered_by) is distinct from (old.answer, old.outcome, old.answered_by) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'An appeal stays as it was written';
  end if;
  if old.answered_at is null and new.answered_at is not null then
    perform public.refuse_who_is_late(old.suspension_id, new.answered_by);
  end if;
  return new;
end
$$;
create trigger appeals_stay before insert or update on appeals for each row execute function check_an_appeal();

-- What the page of the captain says when they come back, or were taken off work without a word of theirs.
alter table captain_work add column news text check (news in ('back', 'car_busy'));
alter table captain_work add constraint captain_work_news check (news is null or at_work_since is null);

-- Whoever begins to work, by whichever way, takes the car with them, and leaves it with the work.
create or replace function take_the_car() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.at_work_since is null then
    new.car_type := null;
    new.car_plate := null;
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

-- Neither accepted nor refused nor missed: we took it back.
alter table ride_offers drop constraint ride_offers_answer_check, add constraint ride_offers_answer_check
  check (answer in ('accepted', 'refused', 'missed', 'taken', 'cancelled', 'called_back'));
create function refuse_an_offer_to_the_suspended() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select from public.suspensions where captain_id = new.captain_id and ended_at is null) then
    raise exception 'suspended' using errcode = 'NW001', detail = 'This captain is suspended';
  end if;
  return new;
end
$$;
create trigger ride_offers_not_to_the_suspended before insert on ride_offers
  for each row execute function refuse_an_offer_to_the_suspended();

-- An open offer goes to the next one at once. Whoever calls holds the ride of that offer, and then the work of
-- the captain, in this order like everybody.
create function call_back_the_offer(captain uuid) returns void
language sql set search_path = '' as $$
  with closed as (
    update public.ride_offers set answer = 'called_back', answered_at = clock_timestamp()
      where captain_id = captain and answer is null returning ride_id
  )
  update public.rides set next_step_at = clock_timestamp()
    where id in (select ride_id from closed) and state = 'searching'
$$;
create function take_off_work(captain uuid, why text default null) returns void
language sql set search_path = '' as $$
  select public.call_back_the_offer(captain);
  update public.captain_work set at_work_since = null, asked_at = null, missed = 0, news = why
    where captain_id = captain
$$;

-- Every captain who was switched off by hand is suspended now, and nobody is said to have done it.
insert into suspensions (captain_id, reason, is_from_before)
  select id, 'حساب أُوقف قبل نظام الإيقاف', true from captains where not is_active;
update captain_work w set at_work_since = null, asked_at = null, missed = 0
  where at_work_since is not null
    and exists (select from suspensions s where s.captain_id = w.captain_id)
    and not exists (
      select from rides r where r.captain_id = w.captain_id and r.state in ('accepted', 'arrived', 'in_progress')
    );
alter table captains drop column is_active;

-- Another car ---------------------------------------------------------------------------------------------

create function is_car_paper(kind text) returns boolean
language sql immutable parallel safe set search_path = ''
return kind in ('carPapers', 'carPhotos', 'insurance', 'transportPermit', 'ownerConsent', 'ownerIdentityCard');
-- What `papers_needed` asks for because of the car alone, in the same order.
create function car_papers_needed(vehicle_type text, is_own_car boolean) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select array_agg(kind order by place)
    from unnest(public.papers_needed(vehicle_type, is_own_car)) with ordinality as need (kind, place)
    where public.is_car_paper(kind)
$$;

create table car_changes (
  id uuid primary key default uuidv7(),
  captain_id uuid not null references captains,
  state text not null default 'draft' check (state in ('draft', 'sent', 'accepted', 'rejected', 'erased')),
  vehicle_type text check (vehicle_type in ('taxi', 'private')),
  model text check (model ~ '\S' and length(model) <= 40),
  colour text check (colour ~ '\S' and length(colour) <= 20),
  plate text check (plate ~ '\S' and length(plate) <= 20),
  is_own_car boolean,
  sent_at timestamptz,
  car_checked_by uuid references staff,
  car_checked_at timestamptz,
  decided_by uuid references staff,
  decided_at timestamptz,
  -- Why not, as the captain reads it.
  reason text check (reason ~ '\S' and length(reason) <= 300),
  -- When the captain began to drive it. An accepted one waits for the end of a ride.
  applied_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  changed_at timestamptz not null default clock_timestamp(),
  constraint car_changes_about check (
    num_nonnulls(vehicle_type, model, colour, plate, is_own_car) = case when state = 'erased' then 0 else 5 end
  ),
  constraint car_changes_sent check (state in ('draft', 'erased') or sent_at is not null),
  constraint car_changes_checked check ((car_checked_by is null) = (car_checked_at is null)),
  constraint car_changes_decided check (state not in ('accepted', 'rejected') or num_nulls(decided_by, decided_at) = 0),
  constraint car_changes_reason check ((reason is not null) = (state = 'rejected')),
  constraint car_changes_applied check (applied_at is null or state = 'accepted')
);
create unique index car_changes_one_open on car_changes (captain_id)
  where state in ('draft', 'sent') or state = 'accepted' and applied_at is null;
create index car_changes_of_a_captain on car_changes (captain_id, created_at desc);
create index car_changes_of_a_state on car_changes (state, changed_at);

alter table documents
  add column car_change_id uuid references car_changes,
  drop constraint documents_one_holder,
  add constraint documents_one_holder check (num_nonnulls(application_id, captain_id, car_change_id) = 1),
  add constraint documents_of_a_car_change check (car_change_id is null or is_car_paper(kind));
drop index documents_one_accepted;
drop index documents_one_open;
create unique index documents_one_accepted on documents (coalesce(application_id, captain_id, car_change_id), kind)
  where state = 'accepted';
create unique index documents_one_open on documents (coalesce(application_id, captain_id, car_change_id), kind)
  where state <> 'accepted';

-- The same check as at the activation, for what belongs to the car (CAP-7).
create function check_a_car_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  lacking text;
begin
  if tg_op = 'INSERT' then
    if new.state <> 'draft' then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'A change of car begins as a draft';
    end if;
    return new;
  end if;
  if new.captain_id <> old.captain_id or old.state in ('accepted', 'rejected') and new.state = old.state
    and (new.vehicle_type, new.model, new.colour, new.plate, new.reason, new.decided_by)
      is distinct from (old.vehicle_type, old.model, old.colour, old.plate, old.reason, old.decided_by) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This change of car was decided';
  end if;
  if new.state = old.state then return new; end if;
  if not (case old.state
    when 'draft' then new.state in ('sent', 'erased')
    when 'sent' then new.state in ('accepted', 'rejected', 'erased')
    when 'rejected' then new.state = 'erased'
    else false
  end) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This change of car was decided';
  end if;
  if new.state = 'accepted' then
    select string_agg(kind, ', ') into lacking
      from unnest(public.car_papers_needed(old.vehicle_type, old.is_own_car)) as kind
      where not exists (
        select from public.documents d
        where d.car_change_id = old.id and d.kind = kind.kind and d.state = 'accepted'
          and public.is_paper_valid(d.kind, d.printed_date)
      );
    if lacking is not null or new.car_checked_at is null then
      raise exception 'transition_refused' using errcode = 'NW001',
        detail = concat_ws(', ', 'Missing: ' || lacking, case when new.car_checked_at is null then 'car' end);
    end if;
  end if;
  return new;
end
$$;
create trigger car_changes_go_their_way before insert or update on car_changes
  for each row execute function check_a_car_change();

/*
  The only way from one car to another. The server may not write the car of a captain itself. Whoever calls holds
  the work of the captain and the ride of an open offer. During a ride nothing happens: the end of the ride calls it.
*/
create function use_the_new_car(captain uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  change public.car_changes;
begin
  if exists (
    select from public.rides where captain_id = captain and state in ('accepted', 'arrived', 'in_progress')
  ) then return; end if;
  -- The captain before what belongs to them, like everybody.
  perform from public.captains where id = captain for no key update;
  select * into change from public.car_changes
    where captain_id = captain and state = 'accepted' and applied_at is null for update;
  if not found then return; end if;
  -- An offer was made for the old car.
  perform public.call_back_the_offer(captain);
  update public.captains
    set vehicle_type = change.vehicle_type, model = change.model, colour = change.colour, plate = change.plate
    where id = captain;
  delete from public.documents where captain_id = captain and public.is_car_paper(kind);
  update public.documents set captain_id = captain, car_change_id = null where car_change_id = change.id;
  update public.car_changes set applied_at = clock_timestamp() where id = change.id;
  begin
    update public.captain_work
      set car_type = change.vehicle_type, car_plate = public.plate_key(change.plate)
      where captain_id = captain and at_work_since is not null;
  exception when unique_violation then
    -- CAP-8: another captain is at work with it.
    perform public.take_off_work(captain, 'car_busy');
  end;
end
$$;
revoke all on function use_the_new_car(uuid) from public;

-- A ride ends in many ways. Here none of them can be forgotten: what waited for its end happens now.
create function do_what_waited_for_the_ride() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform from public.captain_work where captain_id = old.captain_id for update;
  if exists (select from public.suspensions where captain_id = old.captain_id and ended_at is null) then
    perform public.take_off_work(old.captain_id);
  end if;
  perform public.use_the_new_car(old.captain_id);
  return null;
end
$$;
create trigger rides_let_the_captain_go after update on rides for each row
  when (
    old.state in ('accepted', 'arrived', 'in_progress')
    and (new.state not in ('accepted', 'arrived', 'in_progress') or new.captain_id is distinct from old.captain_id)
  )
  execute function do_what_waited_for_the_ride();

-- What the app has shown ----------------------------------------------------------------------------------

create table document_reminders (
  document_id uuid not null references documents on delete cascade,
  -- 30, 7 or 1: the step, and not the day on which it was seen.
  days integer not null check (days between 1 and 90),
  shown_at timestamptz not null default clock_timestamp(),
  primary key (document_id, days)
);

-- What a phone hears --------------------------------------------------------------------------------------

-- Rises with everything about the account that the app shows: papers, car, suspension, appeal. The app asks for
-- the papers again when it has.
alter table captains add column version integer not null default 1;
create function raise_the_captain() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end
$$;
create trigger captains_version before update on captains for each row execute function raise_the_captain();
create function tell_a_captain() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.id::text);
  return null;
end
$$;
create trigger captains_live after update on captains for each row execute function tell_a_captain();

-- With the expression that finds the captain of a row.
create function touch_the_captain() returns trigger
language plpgsql set search_path = '' as $$
declare
  captain uuid;
begin
  if tg_op = 'DELETE' then execute 'select ' || tg_argv[0] into captain using old;
  else execute 'select ' || tg_argv[0] into captain using new;
  end if;
  update public.captains set version = version where id = captain;
  return null;
end
$$;
create trigger suspensions_live after insert or update on suspensions
  for each row execute function touch_the_captain('$1.captain_id');
create trigger car_changes_live after insert or update on car_changes
  for each row execute function touch_the_captain('$1.captain_id');
create trigger appeals_live after insert or update on appeals for each row
  execute function touch_the_captain('captain_id from public.suspensions where id = $1.suspension_id');
create trigger documents_live after insert or update or delete on documents for each row
  execute function touch_the_captain(
    'coalesce($1.captain_id, (select captain_id from public.car_changes where id = $1.car_change_id))'
  );

-- Settings and log ----------------------------------------------------------------------------------------

create function are_falling_days(value jsonb) returns boolean
language sql immutable set search_path = ''
return case
  when jsonb_typeof(value) = 'array' and jsonb_array_length(value) = 3
    and public.is_whole_between(value -> 0, 1, 90) and public.is_whole_between(value -> 1, 1, 90)
    and public.is_whole_between(value -> 2, 1, 90)
  then (value ->> 0)::integer > (value ->> 1)::integer and (value ->> 1)::integer > (value ->> 2)::integer
  else false
end;
alter table setting_changes add constraint setting_changes_of_the_working_captains check (
  case name
    when 'documentWarningDays' then are_falling_days(value)
    when 'appealHours' then is_whole_between(value, 1, 48)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('documentWarningDays', '[30, 7, 1]', '-infinity', 'Starting value: 30, 7 and 1 days (CAP-6)'),
  ('appealHours', '48', '-infinity', 'Starting value: 48 hours (CAP-20)');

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
      else false
    end
  end
);


-- Without the clocks: when something happened is the time of the database.
grant select, insert (captain_id, reason, paper, suspended_by), update (ended_by, ended_at, version)
  on suspensions to nawaina_server;
grant
  select,
  insert (id, suspension_id, words, picture),
  update (answer, outcome, answered_by, answered_at)
  on appeals to nawaina_server;
grant
  select,
  insert (captain_id, vehicle_type, model, colour, plate, is_own_car),
  update (
    state, vehicle_type, model, colour, plate, is_own_car, sent_at, car_checked_by, car_checked_at, decided_by,
    decided_at, reason, version, changed_at
  )
  on car_changes to nawaina_server;
grant insert (captain_id, car_change_id) on documents to nawaina_server;
grant select, insert (document_id, days) on document_reminders to nawaina_server;
grant update (version) on captains to nawaina_server;
grant update (news) on captain_work to nawaina_server;
grant update (picture) on photos to nawaina_server;
grant execute on function use_the_new_car(uuid) to nawaina_server;
