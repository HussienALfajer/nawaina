-- S-028: the minutes that a captain waits, what cancelling costs, and the penalty that the next ride collects
-- (RIDE-22, RIDE-30, RIDE-31, RIDE-42, MON-21, CAP-25; D-087 to D-096).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_penalties check (
  case name
    when 'freeCancelMinutes' then is_whole_between(value, 0, 15)
    when 'captainLateMinutes' then is_whole_between(value, 1, 30)
    when 'carNearerMetres' then is_whole_between(value, 0, 1000)
    when 'penaltiesBeforeTalk' then is_whole_between(value, 1, 10)
    when 'waitingMinutePrice' then is_whole_between(value, 100, 10000)
    when 'waitingMostMinutes' then is_whole_between(value, 1, 60)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('freeCancelMinutes', '2', '-infinity', 'Starting value (D-087)'),
  ('captainLateMinutes', '5', '-infinity', 'Starting value (D-087)'),
  ('carNearerMetres', '100', '-infinity', 'Starting value (D-096)'),
  ('penaltiesBeforeTalk', '3', '-infinity', 'Starting value (D-093)'),
  ('waitingMinutePrice', '500', '-infinity', 'Starting value (D-088)'),
  ('waitingMostMinutes', '15', '-infinity', 'Starting value (D-088)');

-- What a price promises ------------------------------------------------------------------------------------

-- Whole tens, rounded down and at least 10 (MON-3, D-089).
create function penalty_of(opening bigint) returns bigint
language sql immutable set search_path = '' return greatest(1000, opening / 1000 * 1000);

-- Full minutes after the free ones, never more than `most` of them, rounded down to whole tens.
create function waiting_of(free integer, price bigint, most integer, seconds integer) returns bigint
language sql immutable set search_path = ''
return least(most, greatest(0, seconds / 60 - free)) * price / 1000 * 1000;

-- Only of the price of an order: what comes later on the ride goes by this one. Empty for prices from before.
alter table ride_quotes
  add column free_minutes integer,
  add column waiting_price bigint,
  add column waiting_minutes integer,
  add column penalty bigint,
  add column owed bigint,
  add constraint ride_quotes_waiting check (
    num_nonnulls(free_minutes, waiting_price, waiting_minutes, penalty, owed) in (0, 5)
    and (ride_id is null or penalty is null)
    and penalty % 1000 = 0 and penalty > 0 and owed % 1000 = 0 and owed >= 0
  );

create function promise_with_the_price() returns trigger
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
  new.penalty := public.penalty_of(new.opening);
  new.owed := public.owed_penalties_of(new.customer_id);
  return new;
end
$$;
create trigger ride_quotes_promise before insert on ride_quotes
  for each row execute function promise_with_the_price();

-- The price ------------------------------------------------------------------------------------------------

-- The waiting is a part of every price that comes after it, so that one number stays the price of the ride.
alter table ride_prices
  add column waiting bigint not null default 0,
  add column seconds integer,
  add constraint ride_prices_waiting check (
    waiting >= 0 and waiting <= price and waiting % 1000 = 0
    and (why = 'waiting') = (seconds is not null) and (why <> 'waiting' or waiting > 0)
    and (why <> 'order' or waiting = 0)
  ),
  drop constraint ride_prices_why_check,
  add constraint ride_prices_why_check check (why in ('order', 'destination', 'waiting', 'stopped')),
  drop constraint ride_prices_quote,
  add constraint ride_prices_quote check ((quote_id is null) = (why in ('waiting', 'stopped')));
create unique index ride_prices_one_waiting on ride_prices (ride_id) where why = 'waiting';

-- As in 0009. Only the waiting that the price of the order promised may raise a price without a word of the customer,
-- once, at the start. Every later price holds it, and a ride that is worth nothing holds nothing.
create or replace function check_ride_price() returns trigger
language plpgsql set search_path = 'public' as $$
declare
  last ride_prices;
  is_right boolean;
begin
  select * into last from ride_prices where ride_id = new.ride_id order by id desc limit 1;
  is_right := case new.why
    when 'order' then last.id is null and exists (
      select from rides r join ride_quotes q on q.id = r.quote_id
      where r.id = new.ride_id and q.id = new.quote_id and q.price = new.price)
    when 'destination' then last.id is not null and new.waiting = last.waiting and exists (
      select from ride_quotes q
      where q.id = new.quote_id and q.ride_id = new.ride_id and q.price + last.waiting = new.price
        and q.declined_at is null)
    when 'waiting' then last.waiting = 0 and new.price = last.price + new.waiting and exists (
      select from rides r join ride_quotes q on q.id = r.quote_id
      where r.id = new.ride_id and r.state = 'arrived'
        and new.waiting = waiting_of(q.free_minutes, q.waiting_price, q.waiting_minutes, new.seconds))
    else new.price <= last.price and (new.waiting = last.waiting or new.price = 0)
  end;
  if is_right is not true then
    raise exception 'The customer has not agreed to this price'
      using errcode = 'check_violation', constraint = 'ride_prices_agreed';
  end if;
  return new;
end
$$;

-- What the tariff says of this ride, without the waiting.
create function fare_now(ride uuid) returns bigint
language sql stable set search_path = '' as $$
  select price - waiting from public.ride_prices where ride_id = ride order by id desc limit 1
$$;

-- The arrival of the captain who has the ride, when we know that the car stood there. The clock of the charge is the
-- one of the server alone: nobody collects minutes that we had not heard of (RIDE-22).
create function sure_arrival_of(ride uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select case when (e.details ->> 'isSure')::boolean then e.received_at end
  from public.rides r join public.ride_events e on e.ride_id = r.id and e.captain_id = r.captain_id
  where r.id = ride and e.to_state = 'arrived' order by e.id desc limit 1
$$;

-- What the wait costs at a moment before the start.
create function waiting_at(ride uuid, moment timestamptz, out seconds integer, out amount bigint)
language sql stable set search_path = '' as $$
  select s.seconds, coalesce(public.waiting_of(q.free_minutes, q.waiting_price, q.waiting_minutes, s.seconds), 0)
  from public.rides r join public.ride_quotes q on q.id = r.quote_id
    cross join lateral (
      select greatest(0, floor(extract(epoch from moment - public.sure_arrival_of(r.id))))::int as seconds) s
  where r.id = ride
$$;

-- What both phones read from the arrival on. Empty while there is none, and for prices from before.
create function waiting_now(ride uuid, out since timestamptz, out free_until timestamptz, out amount bigint, out most bigint)
language sql stable set search_path = '' as $$
  select a.since, a.since + make_interval(mins => q.free_minutes),
    case r.state when 'arrived' then (public.waiting_at(r.id, clock_timestamp())).amount
      else public.price_of(r.id) - public.fare_now(r.id) end,
    public.waiting_of(0, q.waiting_price, q.waiting_minutes, q.waiting_minutes * 60)
  from public.rides r join public.ride_quotes q on q.id = r.quote_id and q.waiting_price is not null
    cross join lateral (select public.sure_arrival_of(r.id) as since) a
  where r.id = ride and r.state in ('arrived', 'in_progress', 'completed')
$$;

-- Penalties ------------------------------------------------------------------------------------------------

-- What a customer owes a captain who was let down (MON-21). No account of ours and none of the customer: nothing moves
-- before another captain has the cash in hand.
create table ride_penalties (
  id uuid primary key default uuidv7(),
  ride_id uuid not null unique references rides,
  customer_id uuid not null references customers,
  captain_id uuid not null references captains,
  why text not null check (why in ('cancelled', 'no_show')),
  amount bigint not null check (amount > 0 and amount % 1000 = 0),
  -- What it rests on. The distance is the one of the last place that we knew.
  accepted_at timestamptz not null,
  promised_at timestamptz not null,
  arrived_at timestamptz,
  metres integer,
  made_at timestamptz not null default clock_timestamp(),
  state text not null default 'open' check (state in ('open', 'objected', 'paid', 'waived', 'lapsed')),
  -- The ride whose cash holds it, while that ride is on and for good once it was paid.
  collected_by uuid references rides,
  closed_at timestamptz,
  waived_by uuid references staff,
  reason text check (reason ~ '\S' and char_length(reason) <= 300),
  customer_read_at timestamptz,
  captain_read_at timestamptz,
  constraint ride_penalties_closed check ((closed_at is not null) = (state in ('paid', 'waived', 'lapsed'))),
  constraint ride_penalties_waived check (
    (state = 'waived') = (reason is not null) and (waived_by is not null) = (reason is not null)),
  constraint ride_penalties_collected check (
    collected_by is distinct from ride_id and (state <> 'paid' or collected_by is not null)
    and (collected_by is null or state in ('open', 'paid')))
);
create index ride_penalties_of_a_customer on ride_penalties (customer_id, made_at);
create index ride_penalties_of_a_captain on ride_penalties (captain_id, made_at);
create index ride_penalties_of_a_collector on ride_penalties (collected_by) where collected_by is not null;

-- One sentence of the customer, and the word of a person (RIDE-42).
create table penalty_objections (
  penalty_id uuid primary key references ride_penalties,
  number bigint not null unique generated always as identity,
  customer_id uuid not null references customers,
  captain_id uuid not null references captains,
  words text not null check (words ~ '\S' and char_length(words) <= 500),
  made_at timestamptz not null default clock_timestamp(),
  due_at timestamptz not null default 'infinity',
  asked_at timestamptz,
  asked_by uuid references staff,
  answer_until timestamptz,
  answer text check (answer ~ '\S' and char_length(answer) <= 500),
  answered_at timestamptz,
  decision text check (decision in ('keep', 'waive')),
  reason text check (reason ~ '\S' and char_length(reason) <= 300),
  decided_by uuid references staff,
  closed_at timestamptz,
  constraint penalty_objections_asked check (
    num_nonnulls(asked_at, asked_by, answer_until) in (0, 3) and num_nonnulls(answer, answered_at) in (0, 2)
    and (answer is null or asked_at is not null)),
  constraint penalty_objections_decided check (num_nonnulls(decision, reason, decided_by, closed_at) in (0, 4))
);
create index penalty_objections_open on penalty_objections (due_at) where closed_at is null;
create index penalty_objections_of_a_customer on penalty_objections (customer_id);
create index penalty_objections_of_a_captain on penalty_objections (captain_id);

-- «اسمح برحلة واحدة» (D-093).
create table order_allowances (
  id uuid primary key default uuidv7(),
  customer_id uuid not null references customers,
  reason text not null check (reason ~ '\S' and char_length(reason) <= 300),
  given_by uuid not null references staff,
  given_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  ended_why text check (ended_why in ('used', 'penalty', 'taken_back', 'deleted')),
  ended_by uuid references staff,
  used_by uuid references rides,
  constraint order_allowances_ended check (
    num_nonnulls(ended_at, ended_why) in (0, 2) and (ended_by is not null) = (ended_why is not distinct from 'taken_back')
    and (used_by is not null) = (ended_why is not distinct from 'used'))
);
create unique index order_allowances_one_open on order_allowances (customer_id) where ended_at is null;
create index order_allowances_of_a_customer on order_allowances (customer_id, given_at);

-- What the next order collects.
create function owed_penalties_of(customer uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(amount), 0)::bigint from public.ride_penalties where customer_id = customer and state = 'open'
$$;
-- Whether somebody has to talk to us before another order. Objecting is no way around it.
create function has_too_many_penalties(customer uuid) returns boolean
language sql stable set search_path = '' as $$
  select count(*) >= public.number_setting('penaltiesBeforeTalk')
  from public.ride_penalties where customer_id = customer and closed_at is null
$$;
create function must_talk(customer uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.has_too_many_penalties(customer)
    and not exists (select from public.order_allowances where customer_id = customer and ended_at is null)
$$;

-- When the captain who has this ride, or had it last, accepted and would be there.
create function promise_of(ride uuid, out accepted_at timestamptz, out promised_at timestamptz)
language sql stable set search_path = '' as $$
  select e.received_at, e.received_at + make_interval(secs => (
      select o.seconds from public.ride_offers o
      where o.ride_id = e.ride_id and o.captain_id = e.captain_id and o.answer = 'accepted' order by o.search desc limit 1))
  from public.rides r join public.ride_events e on e.ride_id = r.id and e.captain_id = r.captain_id
  where r.id = ride and e.to_state = 'accepted' order by e.id desc limit 1
$$;

-- «متى يزيد السعر؟»: what a price promises, in the words of the API. Empty for prices from before.
create function terms_of(quote uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('freeMinutes', q.free_minutes, 'minutePrice', q.waiting_price, 'mostMinutes', q.waiting_minutes,
    'mostWaiting', public.waiting_of(0, q.waiting_price, q.waiting_minutes, q.waiting_minutes * 60),
    'freeCancelMinutes', public.setting_at('freeCancelMinutes', q.created_at),
    'lateMinutes', public.setting_at('captainLateMinutes', q.created_at), 'penalty', q.penalty)
  from public.ride_quotes q where q.id = quote and q.penalty is not null
$$;

-- What cancelling costs at a moment (RIDE-30), with the numbers that held when the price was made. Empty when nobody
-- can be let down: before an acceptance, after the start, and for prices from before. Before the acceptance of this
-- captain it was free.
create function cancelling_of(
  ride uuid, moment timestamptz,
  out penalty bigint, out costs bigint, out why text, out free_until timestamptz, out late_from timestamptz,
  out accepted_at timestamptz, out promised_at timestamptz, out arrived_at timestamptz, out metres integer
)
language plpgsql stable set search_path = '' as $$
declare
  its public.rides;
  price public.ride_quotes;
  accepted public.ride_events;
  near integer;
  last_place public.geography;
begin
  select * into its from public.rides where id = ride and state in ('accepted', 'arrived');
  if not found then return; end if;
  select * into price from public.ride_quotes where id = its.quote_id;
  if price.penalty is null then return; end if;
  select * into accepted from public.ride_events e
    where e.ride_id = its.id and e.to_state = 'accepted' and e.captain_id = its.captain_id order by e.id desc limit 1;
  near := (public.setting_at('nearMetres', price.created_at) #>> '{}')::int;
  penalty := price.penalty;
  select p.accepted_at, p.promised_at into accepted_at, promised_at from public.promise_of(its.id) p;
  free_until := accepted_at
    + make_interval(mins => (public.setting_at('freeCancelMinutes', price.created_at) #>> '{}')::int);
  arrived_at := public.sure_arrival_of(its.id);
  if arrived_at > moment then arrived_at := null; end if;
  late_from := promised_at
    + make_interval(mins => (public.setting_at('captainLateMinutes', price.created_at) #>> '{}')::int);

  select p.place into last_place from (
    select t.place, t.happened_at from public.ride_track t
      where t.ride_id = its.id and t.captain_id = its.captain_id and t.place is not null and t.accuracy <= near
        and t.happened_at >= accepted_at and t.received_at <= moment
    union all
    select e.place, e.happened_at from public.ride_events e
      where e.ride_id = its.id and e.captain_id = its.captain_id and e.to_state = 'arrived' and e.received_at <= moment
        and (e.details ->> 'isSure')::boolean
  ) p order by p.happened_at desc limit 1;
  metres := round(public.st_distance(last_place, its.from_place));

  why := case
    when moment < free_until then 'just_accepted'
    when coalesce(arrived_at, moment) > late_from then 'late'
    when last_place is null or public.st_distance(last_place, its.from_place) > near
      and public.st_distance(last_place, its.from_place) + (public.setting_at('carNearerMetres', price.created_at) #>> '{}')::int
        > coalesce((accepted.details ->> 'metres')::float8, 0) then 'not_nearer'
  end;
  costs := case when why is null then penalty else 0 end;
  if arrived_at is not null then late_from := null; end if;
end
$$;

-- What not coming costs (RIDE-31). The captain has to have been there in time, and we have to have heard of it.
create function no_show_of(
  ride uuid, moment timestamptz, place public.geography, accuracy real,
  out penalty bigint, out costs bigint, out why text,
  out accepted_at timestamptz, out promised_at timestamptz, out arrived_at timestamptz, out metres integer
)
language plpgsql stable set search_path = '' as $$
declare
  its public.rides;
  price public.ride_quotes;
  arrival public.ride_events;
  near integer;
  late_from timestamptz;
begin
  select * into its from public.rides where id = ride and state = 'arrived';
  if not found then return; end if;
  select * into price from public.ride_quotes where id = its.quote_id;
  if price.penalty is null then return; end if;
  near := (public.setting_at('nearMetres', price.created_at) #>> '{}')::int;
  select c.penalty, c.accepted_at, c.promised_at into penalty, accepted_at, promised_at
    from public.cancelling_of(its.id, moment) c;
  select * into arrival from public.ride_events e
    where e.ride_id = its.id and e.captain_id = its.captain_id and e.to_state = 'arrived' order by e.id desc limit 1;
  arrived_at := public.sure_arrival_of(its.id);
  late_from := promised_at
    + make_interval(mins => (public.setting_at('captainLateMinutes', price.created_at) #>> '{}')::int);
  metres := round(public.st_distance(place, its.from_place));
  why := case
    when arrived_at is null then 'place'
    when case when (arrival.details ->> 'isTimeBelieved')::boolean then arrival.happened_at else arrived_at end > late_from
      then 'late'
    when arrived_at > late_from or moment < arrived_at + make_interval(mins => price.free_minutes) then 'unheard'
    when place is null or accuracy is null or accuracy > near
      or public.st_distance(place, its.from_place) > near then 'place'
  end;
  costs := case when why is null then penalty else 0 end;
end
$$;

-- Whose it is and how much follow from the ride, so nobody can write something else beside it.
create function check_a_new_penalty() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  its public.rides;
begin
  select * into its from public.rides where id = new.ride_id for no key update;
  if its.state is distinct from new.why or its.captain_id is null or new.state <> 'open' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nobody was let down on this ride';
  end if;
  new.customer_id := its.customer_id;
  new.captain_id := its.captain_id;
  select penalty into new.amount from public.ride_quotes where id = its.quote_id;
  -- Whoever was allowed one more ride was not allowed this.
  update public.order_allowances set ended_at = clock_timestamp(), ended_why = 'penalty'
    where customer_id = its.customer_id and ended_at is null;
  return new;
end
$$;
create trigger ride_penalties_begin before insert on ride_penalties
  for each row execute function check_a_new_penalty();

-- Why a penalty cannot be touched. The page says it in words.
create function refuse_a_penalty(why text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception 'penalty_closed' using errcode = 'NW001', detail = 'Nothing can be done about this penalty now', hint = why;
end
$$;

create function check_a_penalty() returns trigger
language plpgsql set search_path = '' as $$
declare
  reads constant text[] := '{customer_read_at,captain_read_at}';
  collector public.rides;
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A penalty is never deleted';
  end if;
  -- Only who has read it.
  if to_jsonb(new) - reads = to_jsonb(old) - reads then return new; end if;
  if old.closed_at is not null then perform public.refuse_a_penalty(old.state); end if;
  if to_jsonb(new) - reads - '{state,collected_by,closed_at,waived_by,reason}'::text[]
    is distinct from to_jsonb(old) - reads - '{state,collected_by,closed_at,waived_by,reason}'::text[] then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A penalty stays as it was written';
  end if;

  if new.state = old.state then
    -- A running ride of this customer takes it, and lets it go when it has ended.
    if old.state = 'open' and old.collected_by is null and new.collected_by is not null then
      select * into collector from public.rides where id = new.collected_by;
      if collector.customer_id = old.customer_id and collector.ended_by is null then return new; end if;
    elsif old.collected_by is not null and new.collected_by is null then
      select * into collector from public.rides where id = old.collected_by;
      if collector.ended_by is not null then return new; end if;
    end if;
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This ride does not collect this penalty';
  end if;

  if new.state = 'paid' then
    select * into collector from public.rides where id = old.collected_by;
    if collector.state is distinct from 'completed' or new.collected_by is distinct from old.collected_by then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nobody has paid this penalty';
    end if;
  elsif old.collected_by is not null then
    perform public.refuse_a_penalty('collecting');
  elsif new.state = 'objected' and not exists (
      select from public.penalty_objections where penalty_id = new.id and decision is null
    ) or old.state = 'objected' and new.state <> 'lapsed' and not exists (
      select from public.penalty_objections where penalty_id = new.id
        and decision = case new.state when 'open' then 'keep' when 'waived' then 'waive' end
    ) then
    perform public.refuse_a_penalty('objected');
  elsif new.state = 'lapsed' and not (public.is_gone(old.customer_id) or public.is_gone(old.captain_id)) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'Both of them are still here';
  end if;
  new.closed_at := case when new.state in ('paid', 'waived', 'lapsed') then clock_timestamp() end;
  return new;
end
$$;
create trigger ride_penalties_step before update or delete on ride_penalties
  for each row execute function check_a_penalty();
create trigger ride_penalties_live after insert or update on ride_penalties
  for each row execute function tell_a_customer();
-- That a ride collects it is no news for the captain: it would say when this customer is on their way.
create function tell_who_was_let_down() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.captain_id::text);
  return null;
end
$$;
create trigger ride_penalties_begin_live after insert on ride_penalties
  for each row execute function tell_who_was_let_down();
create trigger ride_penalties_step_live after update on ride_penalties
  for each row when (old.state <> new.state or old.captain_read_at is distinct from new.captain_read_at)
  execute function tell_who_was_let_down();

-- Objecting ------------------------------------------------------------------------------------------------

create function check_an_objection() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  its public.ride_penalties;
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'An objection is never deleted';
  end if;
  select * into its from public.ride_penalties where id = new.penalty_id for update;
  if tg_op = 'INSERT' then
    if its.closed_at is not null then
      perform public.refuse_a_penalty(its.state);
    elsif exists (select from public.penalty_objections where penalty_id = its.id) then
      perform public.refuse_a_penalty('objected');
    elsif its.collected_by is not null then
      perform public.refuse_a_penalty('collecting');
    end if;
    new.customer_id := its.customer_id;
    new.captain_id := its.captain_id;
    new.due_at := new.made_at + make_interval(hours => public.number_setting('complaintAnswerHours'));
    return new;
  end if;

  if (new.penalty_id, new.number, new.customer_id, new.captain_id, new.words, new.made_at, new.due_at)
    is distinct from (old.penalty_id, old.number, old.customer_id, old.captain_id, old.words, old.made_at, old.due_at) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'An objection stays as it was written';
  end if;
  if old.closed_at is not null then perform public.refuse_a_penalty('decided'); end if;
  if its.state <> 'objected' then perform public.refuse_a_penalty(its.state); end if;
  if old.asked_by is not null and (new.asked_by, new.asked_at, new.answer_until)
    is distinct from (old.asked_by, old.asked_at, old.answer_until) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'The captain was asked';
  elsif new.asked_by is not null and old.asked_by is null then
    new.asked_at := clock_timestamp();
    new.answer_until := new.asked_at + make_interval(hours => public.number_setting('otherSideHours'));
  end if;
  if new.answer is distinct from old.answer then
    if old.asked_at is null then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nobody has asked this captain';
    elsif old.answer is not null then
      perform public.refuse_a_penalty('answered');
    elsif old.answer_until <= clock_timestamp() then
      perform public.refuse_a_penalty('late');
    end if;
    new.answered_at := clock_timestamp();
  end if;
  if new.decision is not null then new.closed_at := clock_timestamp(); end if;
  return new;
end
$$;
create trigger penalty_objections_begin before insert or delete on penalty_objections
  for each row execute function check_an_objection();
create trigger penalty_objections_go_on before update on penalty_objections
  for each row when (not (
    is_emptying(to_jsonb(old), to_jsonb(new), old.customer_id, '{words}')
    or is_emptying(to_jsonb(old), to_jsonb(new), old.captain_id, '{answer}')
  )) execute function check_an_objection();
create trigger penalty_objections_live after insert or update on penalty_objections
  for each row execute function tell_both_sides();
create trigger penalty_objections_not_of_the_gone before insert on penalty_objections
  for each row execute function refuse_who_is_gone('$1.customer_id');

-- The objection and its penalty go together.
create function take_the_penalty_along() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    update public.ride_penalties set state = 'objected' where id = new.penalty_id;
  elsif new.decision = 'keep' then
    update public.ride_penalties set state = 'open' where id = new.penalty_id;
  else
    update public.ride_penalties set state = 'waived', waived_by = new.decided_by, reason = new.reason
      where id = new.penalty_id;
  end if;
  return null;
end
$$;
create trigger penalty_objections_open after insert on penalty_objections
  for each row execute function take_the_penalty_along();
create trigger penalty_objections_decided after update on penalty_objections
  for each row when (old.decision is null and new.decision is not null) execute function take_the_penalty_along();

-- As in 0019, and the same for an objection: what the two wrote to each other may decide it (D-077).
create or replace function is_chat_kept_for_a_complaint(ride uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.complaints where ride_id = ride and (closed_at is null or closed_at >= clock_timestamp()
      - make_interval(days => (public.setting_at('chatDaysAfterComplaint') #>> '{}')::int))
  ) or exists (
    select from public.ride_penalties p join public.penalty_objections o on o.penalty_id = p.id
    where p.ride_id = ride and (p.state = 'objected' or coalesce(o.closed_at, p.closed_at) >= clock_timestamp()
      - make_interval(days => public.number_setting('chatDaysAfterComplaint')))
  )
$$;

-- Ordering -------------------------------------------------------------------------------------------------

create function check_an_allowance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'An allowance is never deleted';
  end if;
  if tg_op = 'INSERT' then
    if not public.must_talk(new.customer_id) then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nothing stops this customer';
    end if;
    return new;
  end if;
  if old.ended_at is not null or new.ended_at is null
    or to_jsonb(new) - '{ended_at,ended_why,ended_by,used_by}'::text[]
      is distinct from to_jsonb(old) - '{ended_at,ended_why,ended_by,used_by}'::text[] then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'An allowance only ends, and once';
  end if;
  return new;
end
$$;
create trigger order_allowances_step before insert or update or delete on order_allowances
  for each row execute function check_an_allowance();
create trigger order_allowances_live after insert or update on order_allowances
  for each row execute function tell_a_customer();
create trigger order_allowances_not_of_the_gone before insert on order_allowances
  for each row execute function refuse_who_is_gone('$1.customer_id', 'by others');

create function refuse_who_has_to_talk() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.must_talk(new.customer_id) then
    raise exception 'penalties_open' using errcode = 'NW001', detail = 'This customer has to talk to the team first';
  end if;
  return new;
end
$$;
create trigger rides_not_with_too_many_penalties before insert on rides
  for each row execute function refuse_who_has_to_talk();

-- The order fixes what is open at this moment. When that is more than its price said, the customer reads the new price
-- first (INV-2). Whoever objects at the same moment waits here or makes us wait, and the second of the two sees it.
create function fix_the_penalties() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  customer uuid := (select customer_id from public.rides where id = new.ride_id);
  one record;
  amount bigint := 0;
begin
  for one in
    select id, p.amount from public.ride_penalties p where customer_id = customer and state = 'open'
    order by made_at, id for update
  loop
    amount := amount + one.amount;
    update public.ride_penalties set collected_by = new.ride_id where id = one.id;
  end loop;
  if amount > coalesce((select owed from public.ride_quotes where id = new.quote_id), 0) then
    raise exception 'quote_expired' using errcode = 'NW001', detail = 'More is owed than this price told';
  end if;
  return null;
end
$$;
create trigger ride_prices_fix_the_penalties after insert on ride_prices
  for each row when (new.why = 'order') execute function fix_the_penalties();

-- The cash -------------------------------------------------------------------------------------------------

-- As in 0019. A discount pays the ride and never the waiting.
create or replace function use_the_discount() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update public.ride_discounts
    set used = case new.state when 'completed' then least(fixed, public.fare_now(new.id)) else 0 end
    where ride_id = new.id;
  return null;
end
$$;

-- What is due for the ride alone: the price with the waiting, less the discount. Nothing, when it ended in another way
-- than being completed.
create function ride_cash(ride uuid) returns bigint
language sql stable set search_path = '' as $$
  select case when r.state in ('no_car', 'no_show', 'cancelled') then 0
    else public.price_of(r.id)
      - coalesce(d.used, case when d.fixed > 0 then least(d.fixed, public.fare_now(r.id)) end, 0) end
  from public.rides r left join public.ride_discounts d on d.ride_id = r.id where r.id = ride
$$;
-- What this ride collects, or has collected, for other captains.
create function penalties_on(ride uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(amount), 0)::bigint from public.ride_penalties where collected_by = ride
$$;
-- All of it: what the captain asks for, and what a complaint about having paid too much is compared with.
create or replace function cash_due(ride uuid) returns bigint
language sql stable set search_path = '' as $$ select public.ride_cash(ride) + public.penalties_on(ride) $$;

-- The cash in its parts, at this moment: while a captain waits it grows.
create function cash_now(ride uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('price', c.price, 'waiting', c.waiting, 'discount', c.discount, 'penalties', c.penalties,
    'due', case when c.is_due then c.price + c.waiting - c.discount + c.penalties else 0 end)
  from (
    select n.is_due, public.fare_now(r.id) as price,
      case when n.is_due then coalesce((public.waiting_now(r.id)).amount, 0) else 0 end as waiting,
      case when n.is_due then coalesce(d.used, case when d.fixed > 0 then least(d.fixed, public.fare_now(r.id)) end, 0)
        else 0 end as discount,
      public.penalties_on(r.id) as penalties
    from public.rides r left join public.ride_discounts d on d.ride_id = r.id
      cross join lateral (select r.state not in ('no_car', 'no_show', 'cancelled') as is_due) n
    where r.id = ride
  ) c
$$;

-- As in 0019, without the penalties: one that was not paid is no unpaid ride (MON-19).
create or replace function check_a_report() returns trigger
language plpgsql set search_path = '' as $$
declare
  its public.rides;
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A report is never deleted';
  end if;
  if tg_op = 'INSERT' then
    select * into its from public.rides where id = new.ride_id for update;
    if new.state <> 'sent' or its.state <> 'completed' or its.captain_id is distinct from new.captain_id then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'Only a captain reports their own completed ride';
    elsif new.amount >= public.ride_cash(new.ride_id) then
      raise exception 'validation_failed' using errcode = 'NW001', detail = 'A report is about less than the cash that was due';
    elsif exists (select from public.non_payment_reports where ride_id = new.ride_id) then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'One report for one ride';
    elsif coalesce(public.can_be_reported_until(new.ride_id) <= clock_timestamp(), true) then
      raise exception 'report_too_late' using errcode = 'NW001', detail = 'This ride ended too long ago';
    end if;
    return new;
  end if;
  if (new.id, new.ride_id, new.captain_id, new.amount, new.reported_at)
    is distinct from (old.id, old.ride_id, old.captain_id, old.amount, old.reported_at) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A report stays as it was written';
  end if;
  if old.state in ('accepted', 'refused') or old.state = new.state then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This report was decided';
  end if;
  new.decided_at := case when new.state in ('accepted', 'refused') then clock_timestamp() end;
  return new;
end
$$;

-- The cash counts for the ride first. Then each penalty that the rest still covers whole is paid, the oldest first, and
-- the others wait for the next ride (MON-21). It runs after the discount, which is used by then.
create function collect_the_penalties() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  one record;
  rest bigint := case new.state when 'completed' then new.received - public.ride_cash(new.id) end;
begin
  for one in
    select id, amount from public.ride_penalties where collected_by = new.id order by made_at, id for update
  loop
    if rest >= one.amount then
      rest := rest - one.amount;
      update public.ride_penalties set state = 'paid' where id = one.id;
    else
      update public.ride_penalties set collected_by = null where id = one.id;
    end if;
  end loop;
  if new.state = 'completed' then
    update public.order_allowances set ended_at = clock_timestamp(), ended_why = 'used', used_by = new.id
      where customer_id = new.customer_id and ended_at is null;
  end if;
  return null;
end
$$;
create trigger rides_use_up_the_penalties after update on rides for each row
  when (old.state is distinct from new.state and new.state in ('completed', 'no_car', 'no_show', 'cancelled'))
  execute function collect_the_penalties();

-- Ledger ---------------------------------------------------------------------------------------------------

alter table ledger_entries drop constraint ledger_entries_kind_check, add constraint ledger_entries_kind_check
  check (kind in (
    'top_up', 'commission', 'settlement', 'manual_adjustment', 'reversal', 'agent_share', 'payout',
    'discount_granted', 'discount_used', 'discount_lapsed', 'penalty_moved'
  ));
alter table ledger_entries drop constraint ledger_entries_source_type_check,
  add constraint ledger_entries_source_type_check check (
    source_type in (
      'ride', 'seat_booking', 'top_up', 'settlement', 'support_case', 'payout', 'deletion', 'penalty')
  );
alter table ledger_entries drop constraint ledger_entries_who_makes_what,
  add constraint ledger_entries_who_makes_what check (
    case kind
      when 'commission' then maker_type = 'system'
      when 'agent_share' then maker_type = 'system'
      when 'discount_used' then maker_type = 'system' and source_type = 'ride'
      when 'discount_granted' then maker_type = 'support' and source_type = 'support_case'
      when 'discount_lapsed' then maker_type = 'system' and source_type = 'deletion'
      when 'penalty_moved' then maker_type = 'system' and source_type = 'penalty' and idempotency_key = source_id
      when 'manual_adjustment' then maker_type = 'support'
      when 'payout' then maker_type = 'support'
      when 'top_up' then maker_type = 'top_up_agent'
      else maker_type <> 'top_up_agent'
    end and (kind = 'discount_lapsed') = (source_type = 'deletion')
  );
-- As in 0020, with the line about 'penalty_moved'.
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
        when 'penalty_moved' then a.kind = 'captain_balance'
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
-- As in 0020. Another captain gave cash for it, so it can be given back in cash (CAP-25).
create or replace function paid_in_left(captain uuid) returns bigint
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
      if line.kind in ('top_up', 'discount_used', 'penalty_moved') then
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

-- As in 0015, with one more line: a free period takes no commission, but the cash for another captain is still in the
-- hand of whoever collected it. So CAP-17 holds for what penalties took from a balance at any time.
create or replace function is_paused(captain uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select b.amount >= t.margin and last.amount > 0 and (not t.is_waived or last.kind = 'penalty_moved')
      from public.ledger_accounts a join public.ledger_balances b on b.account_id = a.id
        cross join public.terms_at() t
        cross join lateral (
          select l.amount, e.kind from public.ledger_lines l join public.ledger_entries e on e.id = l.entry_id
          where l.account_id = a.id order by l.number desc limit 1
        ) last
      where a.kind = 'captain_balance' and a.owner_id = captain
  ), false)
$$;
-- As in 0015, and a pause comes before the free period.
create or replace function standing_of(captain uuid, out balance bigint, out covers integer, out state text)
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
      when public.is_paused(captain) then 'paused'
      when c.is_waived then 'free'
      when c.balance < 0 then 'belowZero'
      when c.covers <= (public.setting_at('balanceWarningRides'))::text::integer then 'low'
      else 'enough'
    end
  from counted c
$$;
-- The balances that the end of a ride changes, in the order of every other entry. Two rides that end at the same moment
-- and hold each other's penalties would otherwise wait for each other.
create function hold_the_balances_of(ride uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  one record;
begin
  for one in
    select a.id from public.ledger_accounts a where a.kind = 'captain_balance' and a.owner_id in (
      select captain_id from public.rides where id = ride
      union select captain_id from public.ride_penalties where collected_by = ride and state = 'paid'
    ) order by a.owner_id
  loop
    perform from public.ledger_balances where account_id = one.id for update;
  end loop;
end
$$;
revoke all on function hold_the_balances_of(uuid) from public;
grant execute on function hold_the_balances_of(uuid) to nawaina_server;

-- A paid penalty has exactly one entry, and none when the same captain has the cash already. Looked at from both sides
-- when the transaction ends (RIDE-25).
create function check_the_books_of_a_penalty(penalty uuid) returns void
language plpgsql set search_path = '' as $$
declare
  mine public.ride_penalties;
  collector uuid;
  wanted jsonb := '[]';
  found_ jsonb;
begin
  select * into mine from public.ride_penalties where id = penalty;
  select captain_id into collector from public.rides where id = mine.collected_by;
  if mine.state = 'paid' and collector <> mine.captain_id then
    wanted := jsonb_build_array(jsonb_build_object(collector, mine.amount, mine.captain_id, -mine.amount));
  end if;
  select coalesce(jsonb_agg(lines), '[]') into found_ from (
    select jsonb_object_agg(a.owner_id, l.amount) as lines
    from public.ledger_entries e
    join public.ledger_lines l on l.entry_id = e.id
    join public.ledger_accounts a on a.id = l.account_id
    where e.source_id = penalty and e.kind = 'penalty_moved'
    group by e.id
  ) entries;
  if found_ <> wanted then
    raise exception 'A penalty and its entry belong together' using errcode = 'check_violation',
      constraint = 'ride_penalties_books';
  end if;
end
$$;
create function check_a_paid_penalty() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_books_of_a_penalty(new.id);
  return null;
end
$$;
create constraint trigger ride_penalties_books after update on ride_penalties deferrable initially deferred
  for each row when (new.state = 'paid') execute function check_a_paid_penalty();
create function check_an_entrys_penalty() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_books_of_a_penalty(new.source_id);
  return null;
end
$$;
create constraint trigger ledger_entries_of_a_penalty after insert on ledger_entries deferrable initially deferred
  for each row when (new.kind = 'penalty_moved') execute function check_an_entrys_penalty();

-- Leaving --------------------------------------------------------------------------------------------------

-- As in 0020, with the penalty that a running ride collects.
create or replace function what_blocks_a_deletion(app text, person uuid) returns jsonb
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
  ) or app = 'captain' and exists (
    -- The cash of a ride that is on may hold an amount of theirs.
    select from public.ride_penalties where captain_id = person and closed_at is null and collected_by is not null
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
-- As in 0021, with the penalties of both sides and what was written about them.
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
  -- An order that is being made takes them or finds them gone.
  perform from public.ride_penalties
    where case app when 'customer' then customer_id else captain_id end = person and closed_at is null
    order by made_at, id for update;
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

  -- Nobody pays them any more, and nobody gets them.
  update public.ride_penalties set state = 'lapsed', closed_at = now
    where case app when 'customer' then customer_id else captain_id end = person and closed_at is null;
  update public.penalty_objections set words = public.words_of_the_gone() where app = 'customer' and customer_id = person;
  update public.penalty_objections set answer = public.words_of_the_gone()
    where app = 'captain' and captain_id = person and answer is not null;
  update public.order_allowances set ended_at = now, ended_why = 'deleted' where customer_id = person and ended_at is null;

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
-- Without the clocks and without what follows from something else: the database writes those.
grant insert (waiting, seconds) on ride_prices to nawaina_server;
grant
  select,
  insert (ride_id, why, accepted_at, promised_at, arrived_at, metres, customer_id, captain_id, amount),
  update (state, waived_by, reason, customer_read_at, captain_read_at)
  on ride_penalties to nawaina_server;
grant
  select,
  insert (penalty_id, words, customer_id, captain_id),
  update (asked_by, answer, decision, reason, decided_by)
  on penalty_objections to nawaina_server;
grant
  select,
  insert (customer_id, reason, given_by),
  update (ended_at, ended_why, ended_by)
  on order_allowances to nawaina_server;
