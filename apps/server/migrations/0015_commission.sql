-- S-021: every ride shows what we take, and never takes more (F012, F043, CAP-11 to CAP-17, MON-4, MON-5, MON-19,
-- RIDE-25). What must never happen, the database refuses by itself.

-- What we take, and from when -----------------------------------------------------------------------------

-- A line of time: of those that have started and were not taken back, the last one counts.
create table commission_terms (
  id bigint generated always as identity primary key,
  -- In hundredths of a percent, like everywhere in the ledger. 10% is 1000.
  rate integer not null check (rate between 0 and 3000),
  -- Minor units, up to 100,000 SYP.
  cap_ride bigint not null check (cap_ride between 0 and 10000000),
  cap_day bigint not null check (cap_day between 0 and 10000000),
  cap_month bigint not null check (cap_month between 0 and 10000000),
  -- How far below zero a balance goes before requests pause.
  margin bigint not null check (margin between 0 and 10000000),
  -- Worked out and shown, and not taken (CAP-12).
  is_waived boolean not null,
  starts_at timestamptz not null default clock_timestamp(),
  made_at timestamptz not null default clock_timestamp(),
  -- Nobody, for the ones that this migration brings.
  made_by uuid,
  reason text not null check (reason ~ '\S'),
  taken_back_at timestamptz,
  taken_back_by uuid,
  -- Whether it was ever the end of a free period, as captains read it.
  was_an_end boolean not null default false,
  constraint commission_terms_taken_back check ((taken_back_at is null) = (taken_back_by is null))
);
create index commission_terms_in_effect on commission_terms (starts_at desc, id desc) where taken_back_at is null;

-- The only definition of the terms that count at a moment.
create function terms_at(moment timestamptz default clock_timestamp()) returns commission_terms
language sql stable set search_path = '' as $$
  select t from public.commission_terms t where t.taken_back_at is null and t.starts_at <= moment
  order by t.starts_at desc, t.id desc limit 1
$$;
-- What was announced and has not started, the soonest first. Of two with one start the later line counts.
create function announced_terms() returns setof commission_terms
language sql stable set search_path = '' as $$
  select distinct on (t.starts_at) t.* from public.commission_terms t
  where t.taken_back_at is null and t.starts_at > clock_timestamp() order by t.starts_at, t.id desc
$$;
-- The first moment at which a commission is taken again. Nothing while one is taken, or while no end was set.
create function free_until() returns timestamptz
language sql stable set search_path = ''
return case when (public.terms_at()).is_waived
  then (select min(t.starts_at) from public.announced_terms() t where not t.is_waived) end;

create function costs_more(one commission_terms, than commission_terms) returns boolean
language sql immutable set search_path = ''
return one.rate > than.rate or one.cap_ride > than.cap_ride or one.cap_day > than.cap_day
  or one.cap_month > than.cap_month or one.margin < than.margin or than.is_waived and not one.is_waived;

create function check_new_terms() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- One after the other, or two would each see the line without the other one.
  perform pg_advisory_xact_lock(hashtext('commission terms'));
  if new.made_by is null then
    raise exception 'validation_failed' using errcode = 'NW001', detail = 'Terms are made by somebody';
  end if;
  new.made_at := clock_timestamp();
  new.taken_back_at := null;
  new.taken_back_by := null;
  new.was_an_end := false;
  if new.starts_at < new.made_at then
    if new.starts_at < transaction_timestamp() then
      raise exception 'terms_too_early' using errcode = 'NW001', detail = 'Terms do not start in the past';
    end if;
    -- "Now", said a moment ago.
    new.starts_at := new.made_at;
  end if;
  return new;
end
$$;
create trigger commission_terms_are_made before insert on commission_terms
  for each row execute function check_new_terms();
create function check_taken_back() returns trigger
language plpgsql set search_path = '' as $$
declare
  beside constant text[] := '{taken_back_at,taken_back_by,was_an_end}';
begin
  perform pg_advisory_xact_lock(hashtext('commission terms'));
  if to_jsonb(new) - beside is distinct from to_jsonb(old) - beside or old.was_an_end and not new.was_an_end then
    raise exception 'Terms stay as they were announced' using errcode = 'insufficient_privilege';
  end if;
  if (new.taken_back_at, new.taken_back_by) is distinct from (old.taken_back_at, old.taken_back_by) then
    if old.taken_back_at is not null or new.taken_back_at is null or old.starts_at <= clock_timestamp() then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'These terms are not waiting any more';
    end if;
    new.taken_back_at := clock_timestamp();
  end if;
  return new;
end
$$;
create trigger commission_terms_are_taken_back before update on commission_terms
  for each row execute function check_taken_back();
create function refuse_to_forget_terms() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Terms are never deleted' using errcode = 'insufficient_privilege';
end
$$;
create trigger commission_terms_stay before delete or truncate on commission_terms
  for each statement execute function refuse_to_forget_terms();

-- Whatever was added or taken back changes what stands "just before" another line. So all that wait are looked at.
-- As the owner of the table, because nobody else may write down which one was an end.
create function check_the_line_of_terms() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  line record;
  latest_end constant timestamptz := (select max(starts_at) from public.commission_terms where was_an_end);
begin
  for line in
    select (t.this).*, public.costs_more(t.this, t.before) as costs_more,
      (t.before).is_waived and not (t.this).is_waived as is_an_end
    from (
      select c as this, lag(c) over (order by c.starts_at, c.id) as before
      from public.commission_terms c where c.taken_back_at is null
    ) t
    where (t.before).id is not null
      and ((t.this).starts_at > clock_timestamp() or tg_op = 'INSERT' and (t.this).id = new.id)
  loop
    -- Captains are promised a week (D-073).
    if line.costs_more and line.starts_at < line.made_at + interval '7 days' then
      raise exception 'terms_too_early' using errcode = 'NW001',
        detail = 'Terms that cost more start seven days after they are announced';
    end if;
    if line.is_an_end and line.starts_at < latest_end then
      raise exception 'terms_too_early' using errcode = 'NW001',
        detail = 'A free period does not end before the latest end that was announced';
    end if;
    if line.is_an_end and not line.was_an_end then
      update public.commission_terms set was_an_end = true where id = line.id;
    end if;
  end loop;
  return null;
end
$$;
create trigger commission_terms_line after insert or update of taken_back_at on commission_terms
  for each row execute function check_the_line_of_terms();

-- D-067. Free, and without an end until the owner sets one (CAP-11).
alter table commission_terms disable trigger user;
insert into commission_terms (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_at, reason)
  values (1000, 10000, 20000, 375000, 20000, true, '-infinity', '-infinity', 'Starting values (D-067)');
alter table commission_terms enable trigger user;

-- What a ride costs ---------------------------------------------------------------------------------------

-- The only definition of the deduction, for the offer, the ride, the receipt and what is saved. Rounded down (MON-4).
create function commission_of(price bigint, rate integer, cap_ride bigint, room_day bigint, room_month bigint)
returns bigint
language sql immutable set search_path = ''
return greatest(0, least(price * rate / 10000, cap_ride, room_day, room_month));

-- What a captain reads about it, with the cap that made it less than the rate.
create function commission_shown(price bigint, terms bigint, room_day bigint, room_month bigint) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'amount', case when t.is_waived then 0 else c.amount end, 'wouldBe', c.amount,
    'isFree', t.is_waived, 'rate', t.rate, 'limit', l.cap,
    'cap', case l.cap when 'ride' then t.cap_ride when 'day' then t.cap_day when 'month' then t.cap_month end,
    'left', case l.cap when 'day' then room_day when 'month' then room_month end
  )
  from public.commission_terms t
  cross join lateral (select public.commission_of(price, t.rate, t.cap_ride, room_day, room_month) as amount) c
  cross join lateral (select case
      when price * t.rate / 10000 <= c.amount then null
      when t.cap_ride <= least(room_day, room_month) then 'ride'
      when room_day <= room_month then 'day' else 'month' end as cap) l
  where t.id = terms
$$;

-- A ride keeps the terms of the price that it was ordered with, also with another destination (MON-5). Empty only on
-- what was there before this migration, which costs nothing.
alter table ride_quotes add column terms_id bigint references commission_terms;
create function fill_in_the_terms() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.terms_id := case
    when new.ride_id is null then (public.terms_at()).id
    else (select q.terms_id from public.rides r join public.ride_quotes q on q.id = r.quote_id where r.id = new.ride_id)
  end;
  return new;
end
$$;
create trigger ride_quotes_terms before insert on ride_quotes for each row execute function fill_in_the_terms();

create table ride_commissions (
  ride_id uuid primary key references rides,
  captain_id uuid not null references captains,
  terms_id bigint not null references commission_terms,
  -- The Syrian day of the accepted offer. The ride belongs to it everywhere, also when it ends after midnight.
  day date not null,
  -- What was left under the caps of its own terms when the offer was sent.
  room_day bigint not null check (room_day >= 0),
  room_month bigint not null check (room_month >= 0),
  -- Both when the ride is completed: what the customer owed, and what is taken, or what it would have been.
  price bigint check (price >= 0),
  amount bigint check (amount between 0 and least(price, room_day, room_month)),
  constraint ride_commissions_ended check ((price is null) = (amount is null))
);
create index ride_commissions_of_a_captain on ride_commissions (captain_id, day);

-- What the rides of these days cost a captain, less what was given back. The free ones are counted by themselves.
create function commissions_between(captain uuid, first_day date, last_day date, free boolean) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(c.amount), 0)::bigint
  from public.ride_commissions c join public.commission_terms t on t.id = c.terms_id
  where c.captain_id = captain and c.day between first_day and last_day and c.amount > 0 and t.is_waived = free
    and not exists (
      select from public.ledger_entries e join public.ledger_entries b on b.reverses_entry_id = e.id
      where e.source_id = c.ride_id and e.source_type = 'ride' and e.kind = 'commission'
    )
$$;

-- What was promised with the offer. A captain has one offer at a time and none during a ride, so nothing can be
-- taken between this moment and the end of the ride.
alter table ride_offers
  add column day date,
  add column room_day bigint check (room_day >= 0),
  add column room_month bigint check (room_month >= 0);
create function promise_with_the_offer() returns trigger
language plpgsql set search_path = '' as $$
declare
  terms public.commission_terms;
  month date;
begin
  if tg_op = 'UPDATE' then
    if (new.day, new.room_day, new.room_month) is distinct from (old.day, old.room_day, old.room_month) then
      raise exception 'An offer keeps what it promised' using errcode = 'insufficient_privilege';
    end if;
    return new;
  end if;
  new.day := null;
  new.room_day := null;
  new.room_month := null;
  select t.* into terms from public.rides r join public.ride_quotes q on q.id = r.quote_id
    join public.commission_terms t on t.id = q.terms_id where r.id = new.ride_id;
  if not found then return new; end if;
  new.day := (new.sent_at at time zone 'Asia/Damascus')::date;
  month := date_trunc('month', new.day)::date;
  new.room_day := greatest(0,
    terms.cap_day - public.commissions_between(new.captain_id, new.day, new.day, terms.is_waived));
  new.room_month := greatest(0, terms.cap_month - public.commissions_between(
    new.captain_id, month, (month + interval '1 month' - interval '1 day')::date, terms.is_waived));
  return new;
end
$$;
create trigger ride_offers_promise before insert or update on ride_offers
  for each row execute function promise_with_the_offer();

create function check_a_rides_commission() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.amount is not null or tg_op = 'UPDATE' and
    (new.ride_id, new.captain_id, new.terms_id, new.day, new.room_day, new.room_month)
      is distinct from (old.ride_id, old.captain_id, old.terms_id, old.day, old.room_day, old.room_month) then
    raise exception 'What a ride costs its captain is never changed' using errcode = 'insufficient_privilege';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
create trigger ride_commissions_are_fixed before update or delete on ride_commissions
  for each row execute function check_a_rides_commission();

-- With the steps of the ride, so that no way through the server can forget it. Nobody else may write here.
create function take_the_commission_along() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if new.state = 'accepted' then
    insert into public.ride_commissions (ride_id, captain_id, terms_id, day, room_day, room_month)
      select new.id, new.captain_id, q.terms_id, o.day, o.room_day, o.room_month
      from public.ride_offers o join public.ride_quotes q on q.id = new.quote_id
      where o.ride_id = new.id and o.search = new.search and o.captain_id = new.captain_id
        and o.answer = 'accepted' and o.day is not null;
  elsif new.state = 'searching' then
    delete from public.ride_commissions where ride_id = new.id;
  elsif new.state = 'completed' then
    update public.ride_commissions c
      set price = p.price, amount = public.commission_of(p.price, t.rate, t.cap_ride, c.room_day, c.room_month)
      from public.commission_terms t,
        (select price from public.ride_prices where ride_id = new.id order by id desc limit 1) p
      where c.ride_id = new.id and t.id = c.terms_id;
  end if;
  return null;
end
$$;
create trigger rides_commission after update on rides for each row
  when (old.state is distinct from new.state) execute function take_the_commission_along();

-- RIDE-25: a completed ride has exactly the entry that its commission says. Looked at when the transaction ends, from
-- both sides. Not later: an entry may be taken back one day.
create function check_the_commission_of(ride uuid) returns void
language plpgsql set search_path = '' as $$
declare
  asked public.rides;
  mine public.ride_commissions;
  wanted jsonb := '[]';
  found_ jsonb;
begin
  select * into asked from public.rides where id = ride;
  -- The ledger knows rides only by their ID.
  if not found then return; end if;
  select * into mine from public.ride_commissions where ride_id = ride;
  if not found and asked.state = 'completed'
    and (select terms_id from public.ride_quotes where id = asked.quote_id) is not null then
    raise exception 'A completed ride has its commission' using errcode = 'check_violation',
      constraint = 'rides_commission';
  end if;
  if mine.amount > 0 and not (select is_waived from public.commission_terms where id = mine.terms_id) then
    wanted := jsonb_build_array(jsonb_build_object(
      'captain_balance ' || mine.captain_id, mine.amount, 'commission_earned ', -mine.amount));
  end if;
  select coalesce(jsonb_agg(lines), '[]') into found_ from (
    select jsonb_object_agg(a.kind || ' ' || coalesce(a.owner_id::text, ''), l.amount) as lines
    from public.ledger_entries e
    join public.ledger_lines l on l.entry_id = e.id
    join public.ledger_accounts a on a.id = l.account_id
    where e.source_id = ride and e.source_type = 'ride' and e.kind = 'commission'
    group by e.id
  ) entries;
  if found_ <> wanted then
    raise exception 'A ride and its commission belong together' using errcode = 'check_violation',
      constraint = 'rides_commission';
  end if;
end
$$;
create function check_a_completed_ride() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_commission_of(new.id);
  return null;
end
$$;
create constraint trigger rides_commission_is_posted after update on rides
  deferrable initially deferred for each row
  when (old.state is distinct from new.state and new.state = 'completed') execute function check_a_completed_ride();
create function check_an_entrys_ride() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_commission_of(new.source_id);
  return null;
end
$$;
create constraint trigger ledger_entries_of_a_ride after insert on ledger_entries
  deferrable initially deferred for each row
  when (new.kind = 'commission' and new.source_type = 'ride') execute function check_an_entrys_ride();

-- When the balance runs out ------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_commission check (
  case name when 'balanceWarningRides' then is_whole_between(value, 1, 20) else true end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('balanceWarningRides', '2', '-infinity', 'Starting value: 2 rides (spec of M1.3)');

-- CAP-17: at the margin, and by a deduction. So any amount that comes in brings requests back (D-053).
create function is_paused(captain uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select b.amount >= t.margin
        and (select l.amount from public.ledger_lines l where l.account_id = a.id order by l.number desc limit 1) > 0
      from public.ledger_accounts a join public.ledger_balances b on b.account_id = a.id
        cross join public.terms_at() t
      where a.kind = 'captain_balance' and a.owner_id = captain and not t.is_waived
  ), false)
$$;

-- How a balance stands. `covers`: how many rides like the last 20 that cost something it still pays, or like one at
-- the minimum fare before the first. Nothing while a ride costs nothing.
create function standing_of(captain uuid, out balance bigint, out covers integer, out state text)
language sql stable set search_path = '' as $$
  with mine as (
    select k.vehicle_type, a.id as account, coalesce(-b.amount, 0) as balance
    from public.captains k
    left join public.ledger_accounts a on a.kind = 'captain_balance' and a.owner_id = k.id
    left join public.ledger_balances b on b.account_id = a.id
    where k.id = captain
  ), usual as (
    select m.*, t.is_waived, coalesce(
      (select avg(c.amount) from (
        select l.amount from public.ledger_lines l join public.ledger_entries e on e.id = l.entry_id
        where l.account_id = m.account and e.kind = 'commission' order by l.number desc limit 20
      ) c),
      (select public.commission_of(min(r.minimum), t.rate, t.cap_ride, t.cap_day, t.cap_month)
        from public.tariff_periods p join public.tariff_rates r on r.period_id = p.id
        where p.tariff_id = public.tariff_at('azaz', clock_timestamp()) and r.vehicle_type = m.vehicle_type)
    ) as cost
    from mine m cross join public.terms_at() t
  ), counted as (
    select u.*, case when u.cost > 0 then least(floor(greatest(u.balance, 0) / u.cost), 100000)::integer end as covers
    from usual u
  )
  select c.balance, c.covers, case
      when c.is_waived then 'free'
      when public.is_paused(captain) then 'paused'
      when c.balance < 0 then 'belowZero'
      when c.covers <= (public.setting_at('balanceWarningRides'))::text::integer then 'low'
      else 'enough'
    end
  from counted c
$$;

-- The log and the rights ---------------------------------------------------------------------------------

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
      -- The subject is the agent, and never what the shop is called: that would outlive it.
      when action in ('agent_added', 'agent_stopped', 'agent_returned', 'top_ups_opened', 'top_ups_closed')
        then kind = 'money' and staff_id is not null and subject is not null
      when action in ('agent_changed', 'settlement_written', 'settlement_cancelled')
        then kind = 'money' and staff_id is not null and subject is not null and new is not null
      -- What we take from captains, before and after.
      when action in ('terms_announced', 'terms_free_until', 'terms_taken_back')
        then kind = 'money' and staff_id is not null and subject is not null and old is not null and new is not null
      else false
    end
  end
);

-- Without the clocks: when something happened is the time of the database.
grant
  select,
  insert (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_by, reason),
  update (taken_back_at, taken_back_by)
  on commission_terms to nawaina_server;
grant select on ride_commissions to nawaina_server;
