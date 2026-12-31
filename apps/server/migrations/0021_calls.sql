-- S-025: customer and captain call each other inside the app, and what the team passed on between them (F011; D-077).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_calls check (
  case name
    when 'callsOpen' then jsonb_typeof(value) = 'boolean'
    when 'callRingSeconds' then is_whole_between(value, 15, 90)
    when 'callReconnectSeconds' then is_whole_between(value, 5, 60)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('callsOpen', 'false', '-infinity', 'Starting value: closed for real people until L-10 is answered'),
  ('callRingSeconds', '45', '-infinity', 'Starting value'),
  ('callReconnectSeconds', '20', '-infinity', 'Starting value');

-- Calls ----------------------------------------------------------------------------------------------------

-- Who, when, how long and how it ended. No sound is kept, and nothing passes through here (AC-7).
create table calls (
  id uuid primary key default uuidv7(),
  ride_id uuid not null references rides,
  customer_id uuid not null references customers,
  captain_id uuid not null references captains,
  caller text not null check (caller in ('customer', 'captain')),
  started_at timestamptz not null default clock_timestamp(),
  -- The other phone said that it rings. A phone that says nothing was not reached.
  rang_at timestamptz,
  answered_at timestamptz,
  ended_at timestamptz,
  how text,
  constraint calls_order check (
    (ended_at is null) = (how is null)
    and rang_at >= started_at and answered_at >= rang_at and ended_at >= coalesce(answered_at, rang_at, started_at)
    and (answered_at is null or rang_at is not null)
  ),
  constraint calls_how check (
    case when answered_at is null then how in ('no_answer', 'refused', 'not_reachable', 'withdrawn', 'ride_over')
      else how in ('done', 'lost', 'phone_call', 'ride_over') end
  )
);
-- Both press at the same moment: the second one finds the first (AC-6).
create unique index calls_one_open on calls (ride_id) where ended_at is null;
create index calls_of_a_ride on calls (ride_id, started_at desc);

-- What both phones have to tell each other to connect: gone with the call.
create table call_signals (
  call_id uuid not null references calls,
  -- Rises, so that a phone knows what it has heard.
  number bigint not null default 0,
  side text not null check (side in ('customer', 'captain')),
  -- Each new start of the connection is another one.
  round integer not null check (round between 1 and 100000),
  kind text not null check (kind in ('offer', 'answer', 'candidate', 'again')),
  text text not null check (length(text) <= 8000),
  primary key (call_id, number)
);
create sequence call_signals_number owned by call_signals.number;

-- The conversation decides who may call whom, and until when. While it is held here it does not close. The ride comes
-- first, as in every step of a ride: the other way round, a call and a cancellation would wait for each other.
create function check_a_new_call() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform from public.rides where id = new.ride_id for key share;
  perform from public.conversations where ride_id = new.ride_id and customer_id = new.customer_id
    and captain_id = new.captain_id and closed_at is null for share;
  if not found then
    raise exception 'chat_closed' using errcode = 'NW001', detail = 'These two are on no ride together';
  end if;
  return new;
end
$$;
create trigger calls_need_a_ride before insert on calls for each row execute function check_a_new_call();

create function check_a_call() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.ended_at is not null
    or (new.id, new.ride_id, new.customer_id, new.captain_id, new.caller, new.started_at) is distinct from
      (old.id, old.ride_id, old.customer_id, old.captain_id, old.caller, old.started_at)
    or old.rang_at is not null and new.rang_at is distinct from old.rang_at
    or old.answered_at is not null and new.answered_at is distinct from old.answered_at then
    raise exception 'A call is never deleted, and an ended one stays as it is' using errcode = 'insufficient_privilege';
  end if;
  -- The server says what happened, and the clock of the database when.
  if old.answered_at is null and new.answered_at is not null then
    new.answered_at := clock_timestamp();
    new.rang_at := coalesce(old.rang_at, new.answered_at);
  elsif old.rang_at is null and new.rang_at is not null then
    new.rang_at := clock_timestamp();
  end if;
  new.ended_at := case when new.how is not null then clock_timestamp() end;
  return new;
end
$$;
create trigger calls_go_their_way before update or delete on calls for each row execute function check_a_call();

create function tell_about_a_call() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.ended_at is not null then delete from public.call_signals where call_id = new.id; end if;
  perform pg_notify('live', new.customer_id::text), pg_notify('live', new.captain_id::text);
  return null;
end
$$;
create trigger calls_are_told after insert or update on calls for each row execute function tell_about_a_call();

-- The row of the call is locked here: that gives the order, and nothing is left behind by a call that ends meanwhile.
-- What belongs to an earlier start of the connection, or comes twice, is dropped without a word.
create function number_a_signal() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  its public.calls;
  present integer;
begin
  select * into its from public.calls where id = new.call_id for no key update;
  if its.ended_at is not null then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This call has ended';
  end if;
  select max(round) into present from public.call_signals where call_id = new.call_id and kind = 'offer';
  if (new.kind = 'offer') <> (new.side = its.caller) and new.kind <> 'candidate' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'The caller offers, and the other one answers';
  end if;
  if new.kind = 'again' then new.round := coalesce(present, 0); end if;
  if new.round < coalesce(present, 1)
    or new.kind <> 'candidate' and exists (select from public.call_signals
      where call_id = new.call_id and side = new.side and round = new.round and kind = new.kind)
    or (select count(*) from public.call_signals where call_id = new.call_id and side = new.side) >= 40 then
    return null;
  end if;
  if new.kind = 'offer' then
    delete from public.call_signals where call_id = new.call_id and round < new.round;
  end if;
  new.number := nextval('public.call_signals_number');
  return new;
end
$$;
create trigger call_signals_are_numbered before insert on call_signals
  for each row execute function number_a_signal();

-- Requests overtake each other. A way that came before the description it belongs to is numbered behind it.
create function tell_about_a_signal() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.kind in ('offer', 'answer') then
    update public.call_signals set number = nextval('public.call_signals_number')
      where call_id = new.call_id and side = new.side and round = new.round and kind = 'candidate';
  end if;
  perform pg_notify('live', customer_id::text), pg_notify('live', captain_id::text)
    from public.calls where id = new.call_id;
  return null;
end
$$;
create trigger call_signals_are_told after insert on call_signals
  for each row execute function tell_about_a_signal();

-- A call ends with the conversation it belongs to, whichever step closes that.
create function end_the_call_of_a_ride() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update public.calls set how = 'ride_over'
    where ride_id = new.ride_id and captain_id = new.captain_id and ended_at is null;
  return null;
end
$$;
create trigger conversations_end_their_call after update of closed_at on conversations for each row
  when (old.closed_at is null and new.closed_at is not null and new.ride_id is not null)
  execute function end_the_call_of_a_ride();

-- What the team passed on -----------------------------------------------------------------------------------

create table passed_on (
  id uuid primary key default uuidv7(),
  ride_id uuid not null references rides,
  -- Whose words these are too: a ride that was given back has another captain later.
  captain_id uuid not null references captains,
  staff_id uuid not null references staff,
  words text not null constraint passed_on_words check (length(words) between 1 and 300 and words ~ '\S'),
  made_at timestamptz not null default clock_timestamp()
);
create index passed_on_of_a_ride on passed_on (ride_id, made_at);
create index passed_on_of_a_captain on passed_on (captain_id);

create function refuse_to_change_what_was_passed_on() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and exists (
    select from public.rides r, unnest(array[r.customer_id, old.captain_id]) as person
      where r.id = old.ride_id and public.is_emptying(to_jsonb(old), to_jsonb(new), person, '{words}')
  ) then return new; end if;
  raise exception 'What was passed on stays as it was written' using errcode = 'insufficient_privilege';
end
$$;
create trigger passed_on_is_fixed before update or delete on passed_on
  for each row execute function refuse_to_change_what_was_passed_on();

-- People who delete their account (S-027) -------------------------------------------------------------------

create trigger calls_not_of_the_gone before insert on calls for each row
  execute function refuse_who_is_gone('case $1.caller when ''customer'' then $1.customer_id else $1.captain_id end');
create trigger passed_on_not_of_the_gone before insert on passed_on for each row
  execute function refuse_who_is_gone('(select customer_id from public.rides where id = $1.ride_id)', 'by others');
create trigger passed_on_not_of_a_captain_who_is_gone before insert on passed_on for each row
  execute function refuse_who_is_gone('$1.captain_id', 'by others');

-- As in 0020, with what the team passed on. Of a call only times are kept, like of the ride it belongs to.
create or replace function delete_account(app text, person uuid, known text, mark bytea) returns void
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
  -- The team writes in its own words what the two said to each other.
  update public.passed_on set words = public.words_of_the_gone() where case app
    when 'customer' then ride_id in (select id from public.rides where customer_id = person)
    else captain_id = person end;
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

-- The times and the end of a call come from the triggers, and its signals go with it.
revoke all on function check_a_new_call(), tell_about_a_call(), number_a_signal(), tell_about_a_signal(),
  end_the_call_of_a_ride() from public;
grant select, insert (ride_id, customer_id, captain_id, caller), update (rang_at, answered_at, how)
  on calls to nawaina_server;
grant select, insert (call_id, side, round, kind, text) on call_signals to nawaina_server;
grant select, insert (ride_id, captain_id, staff_id, words) on passed_on to nawaina_server;
