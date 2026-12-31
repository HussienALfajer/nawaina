-- S-024: customer, captain and team write to each other, and both sides rate (M1.4).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_writing_and_rating check (
  case name
    when 'chatDays' then value::text ~ '^\d{1,3}$' and (value #>> '{}')::int between 1 and 365
    when 'teamChatDays' then value::text ~ '^\d{2,4}$' and (value #>> '{}')::int between 30 and 1095
    when 'ratingDays' then value::text ~ '^\d{1,2}$' and (value #>> '{}')::int between 1 and 30
    when 'ratingsForAverage' then value::text ~ '^\d{2,4}$' and (value #>> '{}')::int between 10 and 1000
    when 'ratingsShownFrom' then value::text ~ '^\d{1,2}$' and (value #>> '{}')::int between 1 and 20
    when 'ratingsPerChange' then value::text ~ '^\d{1,2}$' and (value #>> '{}')::int between 1 and 20
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('chatDays', '30', '-infinity', 'Starting value (D-077)'),
  ('teamChatDays', '365', '-infinity', 'Starting value until L-09'),
  ('ratingDays', '7', '-infinity', 'Starting value'),
  ('ratingsForAverage', '100', '-infinity', 'Starting value'),
  ('ratingsShownFrom', '5', '-infinity', 'Starting value'),
  ('ratingsPerChange', '3', '-infinity', 'Starting value');

-- Writing (F011) -------------------------------------------------------------------------------------------

create table conversations (
  id uuid primary key default uuidv7(),
  -- With a ride: its customer and one captain of it. Without: one person and the team, for good.
  ride_id uuid references rides,
  customer_id uuid references customers,
  captain_id uuid references captains,
  opened_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  -- The number of the last message. It rises with each one in the same transaction, so there is never a gap.
  last_number integer not null default 0,
  last_at timestamptz,
  -- Up to which message each of them has read. The team has no such mark: it answers or it does not.
  customer_read integer not null default 0,
  captain_read integer not null default 0,
  -- With the team: since when somebody waits for an answer.
  waits_since timestamptz,
  constraint conversations_who check (
    case when ride_id is null then num_nonnulls(customer_id, captain_id) = 1 and closed_at is null
      else num_nonnulls(customer_id, captain_id) = 2 and waits_since is null end
  )
);
-- The next captain of a ride gets one of their own (AC-2).
create unique index conversations_of_a_ride on conversations (ride_id, captain_id) where ride_id is not null;
create unique index conversations_of_a_customer on conversations (customer_id) where ride_id is null;
create unique index conversations_of_a_captain on conversations (captain_id) where ride_id is null;
create index conversations_waiting on conversations (waits_since) where waits_since is not null;
create index conversations_closed on conversations (closed_at) where closed_at is not null;

create table messages (
  conversation_id uuid not null references conversations,
  number integer not null,
  writer text not null check (writer in ('customer', 'captain', 'staff')),
  writer_id uuid not null,
  -- Made by the phone or the page, so that a message arrives once however often it is sent (INV-11).
  key uuid not null,
  text text not null constraint messages_text check (length(text) between 1 and 500 and text ~ '\S'),
  made_at timestamptz not null default clock_timestamp(),
  primary key (conversation_id, number),
  constraint messages_once unique (writer_id, key)
);
create index messages_by_time on messages (made_at);

-- The row of the conversation is locked here: that gives the order, and decides whether the end came first.
create function number_a_message() returns trigger
language plpgsql set search_path = '' as $$
declare
  conversation public.conversations;
begin
  update public.conversations set
      last_number = last_number + 1,
      last_at = clock_timestamp(),
      waits_since = case when ride_id is null and new.writer <> 'staff'
        then coalesce(waits_since, clock_timestamp()) end
    where id = new.conversation_id and closed_at is null
    returning * into conversation;
  if not found then
    raise exception 'chat_closed' using errcode = 'NW001', detail = 'This conversation is closed';
  end if;
  if not coalesce(case new.writer
      when 'customer' then new.writer_id = conversation.customer_id
      when 'captain' then new.writer_id = conversation.captain_id
      -- The team reads the chat of a ride from an alarm, and writes into none.
      else conversation.ride_id is null
    end, false) then
    raise exception 'Nobody writes into the conversation of others' using errcode = 'check_violation',
      constraint = 'messages_writer';
  end if;
  new.number := conversation.last_number;
  new.made_at := conversation.last_at;
  return new;
end
$$;
create trigger messages_are_numbered before insert on messages for each row execute function number_a_message();

-- Both of a ride hear of it at once. With the team the phones and the panel ask by themselves.
create function tell_about_a_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', person::text)
    from public.conversations c, unnest(array[c.customer_id, c.captain_id]) as person
    where c.id = new.conversation_id and c.ride_id is not null;
  return null;
end
$$;
create trigger messages_are_told after insert on messages for each row execute function tell_about_a_message();

-- Fixed until its time is over, also for whoever works on the database (INV-12).
create function is_message_over(message messages) returns boolean
language sql stable set search_path = '' as $$
  select case when c.ride_id is null
      then message.made_at < clock_timestamp()
        - make_interval(days => (public.setting_at('teamChatDays') #>> '{}')::int)
      else coalesce(c.closed_at < clock_timestamp()
        - make_interval(days => (public.setting_at('chatDays') #>> '{}')::int), false) end
  from public.conversations c where c.id = message.conversation_id
$$;
create function refuse_to_change_a_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and public.is_message_over(old) then return old; end if;
  raise exception 'A message is never changed, and erased only when its days are over'
    using errcode = 'insufficient_privilege';
end
$$;
create trigger messages_are_fixed before update or delete on messages
  for each row execute function refuse_to_change_a_message();

-- The server itself may delete no message.
create function erase_old_messages() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  erased integer;
begin
  -- By the settings of this moment, looked up once and not for every message.
  with days as materialized (
    select clock_timestamp() - make_interval(days => (public.setting_at('chatDays') #>> '{}')::int) as of_rides,
      clock_timestamp() - make_interval(days => (public.setting_at('teamChatDays') #>> '{}')::int) as of_team
  )
  delete from public.messages m using public.conversations c, days
    where c.id = m.conversation_id
      and case when c.ride_id is null then m.made_at < days.of_team else c.closed_at < days.of_rides end;
  get diagnostics erased = row_count;
  return erased;
end
$$;

-- The conversation of a ride begins with the acceptance and ends when this captain no longer drives it, whichever step
-- does that. It hangs on the row of the ride, so no step can forget it.
create function open_and_close_a_chat() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  driven constant text[] := array['accepted', 'arrived', 'in_progress'];
  was_driven boolean := tg_op = 'UPDATE' and old.captain_id is not null and old.state = any (driven);
  is_driven boolean := new.captain_id is not null and new.state = any (driven);
begin
  if was_driven and not (is_driven and new.captain_id = old.captain_id) then
    update public.conversations set closed_at = clock_timestamp()
      where ride_id = new.id and captain_id = old.captain_id and closed_at is null;
  end if;
  if is_driven and not (was_driven and new.captain_id = old.captain_id) then
    insert into public.conversations (ride_id, customer_id, captain_id)
      values (new.id, new.customer_id, new.captain_id)
      on conflict (ride_id, captain_id) where ride_id is not null do update set closed_at = null;
  end if;
  return null;
end
$$;
create trigger rides_open_and_close_a_chat after insert or update of state, captain_id on rides
  for each row execute function open_and_close_a_chat();
insert into conversations (ride_id, customer_id, captain_id)
  select id, customer_id, captain_id from rides
  where captain_id is not null and state in ('accepted', 'arrived', 'in_progress');

-- Rating (F016, F046) --------------------------------------------------------------------------------------

create table ratings (
  ride_id uuid not null references rides,
  -- Who gave it.
  side text not null check (side in ('customer', 'captain')),
  customer_id uuid not null references customers,
  captain_id uuid not null references captains,
  rated_id uuid not null generated always as (case side when 'customer' then captain_id else customer_id end) stored,
  stars smallint not null check (stars between 1 and 5),
  tags text[] not null default '{}',
  given_at timestamptz not null default clock_timestamp(),
  primary key (ride_id, side),
  constraint ratings_tags check (
    case side
      when 'customer' then tags <@ array[
        'clean_car', 'calm_driving', 'polite', 'on_time', 'late', 'fast_driving', 'dirty_car', 'asked_for_more', 'unkind'
      ]
      else tags <@ array[
        'polite', 'was_ready', 'clear_address', 'kept_waiting', 'did_not_pay_all', 'unkind', 'wrong_address'
      ]
    end
  )
);
create index ratings_of_a_person on ratings (rated_id, given_at desc);

-- Until when a ride can be rated, or null when it cannot.
create function can_be_rated_until(ride uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select max(received_at) + make_interval(days => (public.setting_at('ratingDays') #>> '{}')::int)
  from public.ride_events where ride_id = ride and to_state = 'completed'
$$;
create function check_a_rating() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'A rating is never changed or deleted' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select from public.rides r where r.id = new.ride_id and r.state = 'completed'
      and r.customer_id = new.customer_id and r.captain_id = new.captain_id
  ) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This ride was not completed';
  end if;
  if coalesce(public.can_be_rated_until(new.ride_id) <= clock_timestamp(), true) then
    raise exception 'rating_closed' using errcode = 'NW001', detail = 'This ride ended too long ago';
  end if;
  return new;
end
$$;
create trigger ratings_are_checked before insert or update or delete on ratings
  for each row execute function check_a_rating();

-- What others and they themselves read of a person. Only `renew_rating_averages` writes it.
create table rating_averages (
  person_id uuid primary key,
  -- Null until there are enough. Then everybody reads «جديد».
  average numeric(2, 1),
  -- [{"tag": "polite", "count": 7}], the most frequent first.
  tags jsonb not null default '[]',
  -- How many ratings there were at the last change, and at the last midnight for whoever has no average yet.
  counted integer not null,
  changed_on date not null,
  constraint rating_averages_range check (average between 1 and 5)
);

-- Counts what came in before the last midnight in Syria, so it does not matter when it runs, how often, or whether the
-- server was off at that moment. A rating of today moves nothing today, or its effect would tell who gave it.
create function renew_rating_averages() returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  today constant date := (clock_timestamp() at time zone 'Asia/Damascus')::date;
  midnight constant timestamptz := today::timestamp at time zone 'Asia/Damascus';
  latest constant int := (public.setting_at('ratingsForAverage') #>> '{}')::int;
  shown_from constant int := (public.setting_at('ratingsShownFrom') #>> '{}')::int;
  per_change constant int := (public.setting_at('ratingsPerChange') #>> '{}')::int;
  changed integer;
begin
  with everybody as (
    select rated_id, count(*)::int as total from public.ratings where given_at < midnight group by rated_id
  ), due as (
    select e.rated_id, e.total, e.total >= shown_from as is_shown
    from everybody e left join public.rating_averages a on a.person_id = e.rated_id
    where a.person_id is null
      or (a.average is null and e.total > a.counted)
      or (a.average is not null and e.total >= a.counted + per_change)
  )
  insert into public.rating_averages as a (person_id, average, tags, counted, changed_on)
    select d.rated_id,
      case when d.is_shown then l.average end, case when d.is_shown then l.tags else '[]' end, d.total, today
    from due d cross join lateral (
      with last_ones as (
        select stars, tags from public.ratings
        where rated_id = d.rated_id and given_at < midnight order by given_at desc, ride_id desc limit latest
      )
      select (select round(avg(stars), 1) from last_ones) as average,
        coalesce((
          select jsonb_agg(jsonb_build_object('tag', t.tag, 'count', t.count) order by t.count desc, t.tag)
          from (select tag, count(*)::int from last_ones, unnest(last_ones.tags) as tag group by tag) t
        ), '[]') as tags
    ) l
  on conflict (person_id) do update
    set average = excluded.average, tags = excluded.tags, counted = excluded.counted, changed_on = excluded.changed_on;
  get diagnostics changed = row_count;
  return changed;
end
$$;
revoke all on function erase_old_messages(), renew_rating_averages(), open_and_close_a_chat() from public;
grant execute on function erase_old_messages(), renew_rating_averages() to nawaina_server;

-- Who may, and the log -------------------------------------------------------------------------------------

alter table role_permissions drop constraint role_permissions_permission_check,
  add constraint role_permissions_permission_check check (
    permission in (
      'readRides', 'readCaptains', 'reviewCaptains', 'changePlaces', 'readMoney', 'changeMoney', 'correctBalances',
      'followAlarms', 'answerPeople'
    )
  );
insert into role_permissions (role, permission, is_on) values ('support', 'answerPeople', true);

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
    -- Of which ride and from which alarm, and never what stood there.
    when 'ride_chat_read' then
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

-- The number and the time of a message come from the trigger, and the end of a conversation from the ride.
grant select, insert (customer_id, captain_id),
  update (last_number, last_at, waits_since, customer_read, captain_read) on conversations to nawaina_server;
grant select, insert (conversation_id, writer, writer_id, key, text) on messages to nawaina_server;
grant select, insert (ride_id, side, customer_id, captain_id, stars, tags) on ratings to nawaina_server;
grant select on rating_averages to nawaina_server;
