-- S-026: complaints, forgotten things and warnings, and money that was taken wrongly comes back as a discount on the next
-- ride (RIDE-33, RIDE-38, MON-20; D-075, D-077).

-- Settings -------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_complaints check (
  case name
    when 'complaintDays' then is_whole_between(value, 1, 30)
    when 'complaintAnswerHours' then is_whole_between(value, 1, 168)
    when 'otherSideHours' then is_whole_between(value, 1, 72)
    when 'lostItemMinutes' then is_whole_between(value, 10, 1440)
    when 'chatDaysAfterComplaint' then is_whole_between(value, 1, 365)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('complaintDays', '7', '-infinity', 'Starting value (D-082)'),
  ('complaintAnswerHours', '48', '-infinity', 'Starting value (D-082)'),
  ('otherSideHours', '24', '-infinity', 'Starting value (D-082)'),
  ('lostItemMinutes', '60', '-infinity', 'Starting value (D-082)'),
  ('chatDaysAfterComplaint', '90', '-infinity', 'Starting value (D-077)');

-- Ledger ---------------------------------------------------------------------------------------------------

-- What Nawaina owes a customer for the next ride. It comes from the balance of a captain and goes to the balance of
-- one, so it is never cash of ours.
alter table ledger_accounts drop constraint ledger_accounts_kind_and_owner,
  add constraint ledger_accounts_kind_and_owner check (
    case
      when kind in ('captain_balance', 'top_up_agent', 'company_receivable', 'customer_discount')
        then owner_id is not null
      when kind in ('commission_earned', 'cash_received', 'support_cost', 'agent_shares') then owner_id is null
      else false
    end
  );
alter table ledger_entries drop constraint ledger_entries_kind_check, add constraint ledger_entries_kind_check
  check (kind in (
    'top_up', 'commission', 'settlement', 'manual_adjustment', 'reversal', 'agent_share', 'payout',
    'discount_granted', 'discount_used'
  ));
alter table ledger_entries drop constraint ledger_entries_who_makes_what,
  add constraint ledger_entries_who_makes_what check (
    case kind
      when 'commission' then maker_type = 'system'
      when 'agent_share' then maker_type = 'system'
      when 'discount_used' then maker_type = 'system' and source_type = 'ride'
      when 'discount_granted' then maker_type = 'support' and source_type = 'support_case'
      when 'manual_adjustment' then maker_type = 'support'
      when 'payout' then maker_type = 'support'
      when 'top_up' then maker_type = 'top_up_agent'
      else maker_type <> 'top_up_agent'
    end
  );

-- Whatever posts: a customer never owes a discount. Such an account is one of ours that is owed, so what it holds
-- stands below zero.
create function keep_a_discount_above_zero() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select kind from public.ledger_accounts where id = new.account_id) = 'customer_discount' then
    raise exception 'A discount is never below zero' using errcode = 'check_violation',
      constraint = 'customer_discount_not_below_zero';
  end if;
  return null;
end
$$;
create trigger ledger_balances_of_customers after insert or update of amount on ledger_balances
  for each row when (new.amount > 0) execute function keep_a_discount_above_zero();

-- As in 0016. What a captain gets for a discount was cash that this captain gave up, so it counts as paid in (CAP-25).
create or replace function refundable(captain uuid) returns bigint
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
  return paid_in / 1000 * 1000;
end
$$;

-- As in 0016, with the two entries of a discount. The limit of one person (MON-15) counts a refund on the account of
-- the captain.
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

create or replace function left_alone(account_kind text, owner uuid, staff uuid) returns bigint
language sql stable set search_path = '' as $$
  select greatest(0, (public.setting_at('manualEntryLimit') #>> '{}')::bigint - (
    select coalesce(sum(abs(l.amount)), 0)::bigint
    from public.ledger_accounts a
    join public.ledger_lines l on l.account_id = a.id
    join public.ledger_entries e on e.id = l.entry_id
    where a.kind = account_kind and a.owner_id = owner
      and e.kind in ('manual_adjustment', 'discount_granted', 'reversal') and e.maker_type = 'support'
      and e.approver_id is null and e.maker_id = staff
      and e.posted_at >= date_trunc('day', clock_timestamp(), 'Asia/Damascus')
  ))
$$;

-- What a ride takes from the discount of its customer ----------------------------------------------------------

create table ride_discounts (
  ride_id uuid primary key references rides,
  -- The request under which the ledger takes it, so that nothing can post it twice.
  key uuid not null unique default uuidv7(),
  customer_id uuid not null references customers,
  -- With the order: the smaller one of what was left and of the price.
  fixed bigint not null check (fixed > 0 and fixed % 1000 = 0),
  -- With the end. Nothing, when the ride was not completed, and less when the price fell below it.
  used bigint check (used between 0 and fixed and used % 1000 = 0)
);
-- Nobody is on two rides, so nothing can be promised twice.
create unique index ride_discounts_one_running on ride_discounts (customer_id) where used is null;

create function discount_of(customer uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce((
    select -b.amount from public.ledger_accounts a join public.ledger_balances b on b.account_id = a.id
    where a.kind = 'customer_discount' and a.owner_id = customer
  ), 0)
$$;
-- Without what a running ride has promised its captain. One statement, so that both belong to one moment.
create function free_discount_of(customer uuid) returns bigint
language sql stable set search_path = '' as $$
  select public.discount_of(customer) - coalesce((
    select sum(fixed) from public.ride_discounts where customer_id = customer and used is null), 0)::bigint
$$;
create function price_of(ride uuid) returns bigint
language sql stable set search_path = '' as $$
  select price from public.ride_prices where ride_id = ride order by id desc limit 1
$$;
-- The cash that the customer owes the captain: the price less the discount, and nothing for a ride that ended without
-- being completed.
create function cash_due(ride uuid) returns bigint
language sql stable set search_path = '' as $$
  select case when r.state in ('no_car', 'no_show', 'cancelled') then 0
    else public.price_of(r.id) - coalesce(d.used, case when d.fixed > 0 then least(d.fixed, public.price_of(r.id)) end, 0) end
  from public.rides r left join public.ride_discounts d on d.ride_id = r.id where r.id = ride
$$;

-- Holds the customer, as an order does. So a discount goes back or into a ride, never into both.
create function check_the_free_discount(customer uuid, amount bigint) returns void
language plpgsql set search_path = '' as $$
begin
  perform from public.customers where id = customer for no key update;
  if public.free_discount_of(customer) < amount then
    raise exception 'discount_in_use' using errcode = 'NW001',
      detail = 'The discount was used, or a running ride counts on it';
  end if;
end
$$;

-- What a price told its customer to come off. Null on one of a running ride, and from a server that did not tell it yet.
alter table ride_quotes add column discount bigint
  constraint ride_quotes_discount check (discount between 0 and price and discount % 1000 = 0);
grant insert (discount) on ride_quotes to nawaina_server;

-- With the first price of the ride, so that no order can forget it. Nobody else may write here. Whoever agreed to less
-- cash than is due by now looks at a new price first (INV-2).
create function fix_the_discount() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  customer uuid := (select customer_id from public.rides where id = new.ride_id);
  amount bigint;
begin
  perform from public.customers where id = customer for no key update;
  amount := least(public.discount_of(customer), new.price);
  if amount < (select discount from public.ride_quotes where id = new.quote_id) then
    raise exception 'quote_expired' using errcode = 'NW001', detail = 'Less discount is left than this price told';
  end if;
  if amount > 0 then
    insert into public.ride_discounts (ride_id, customer_id, fixed) values (new.ride_id, customer, amount);
  end if;
  return null;
end
$$;
create trigger ride_prices_fix_the_discount after insert on ride_prices
  for each row when (new.why = 'order') execute function fix_the_discount();

create function use_the_discount() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update public.ride_discounts
    set used = case new.state when 'completed' then least(fixed, public.price_of(new.id)) else 0 end
    where ride_id = new.id;
  return null;
end
$$;
create trigger rides_use_the_discount after update on rides for each row
  when (old.state is distinct from new.state and new.state in ('completed', 'no_car', 'no_show', 'cancelled'))
  execute function use_the_discount();

create function keep_a_ride_discount() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.used is null and new.used is not null
    and (new.ride_id, new.key, new.customer_id, new.fixed) = (old.ride_id, old.key, old.customer_id, old.fixed) then
    return new;
  end if;
  raise exception 'What a ride takes from a discount is written once' using errcode = 'insufficient_privilege';
end
$$;
create trigger ride_discounts_are_fixed before update or delete on ride_discounts
  for each row execute function keep_a_ride_discount();

-- RIDE-25: a completed ride has exactly the entry that its discount says, and every other ride none. Looked at when the
-- transaction ends, from both sides.
create function check_the_discount_of(ride uuid) returns void
language plpgsql set search_path = '' as $$
declare
  asked public.rides;
  mine public.ride_discounts;
  wanted jsonb := '[]';
  found_ jsonb;
begin
  select * into asked from public.rides where id = ride;
  select * into mine from public.ride_discounts where ride_id = ride;
  if mine.used > 0 then
    wanted := jsonb_build_array(jsonb_build_object(
      'captain_balance ' || asked.captain_id, -mine.used, 'customer_discount ' || mine.customer_id, mine.used));
  end if;
  select coalesce(jsonb_agg(lines), '[]') into found_ from (
    select jsonb_object_agg(a.kind || ' ' || coalesce(a.owner_id::text, ''), l.amount) as lines
    from public.ledger_entries e
    join public.ledger_lines l on l.entry_id = e.id
    join public.ledger_accounts a on a.id = l.account_id
    where e.source_id = ride and e.kind = 'discount_used'
    group by e.id
  ) entries;
  if found_ <> wanted then
    raise exception 'A ride and its discount belong together' using errcode = 'check_violation',
      constraint = 'rides_discount';
  end if;
end
$$;
create function check_a_ride_discount() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_discount_of(new.ride_id);
  return null;
end
$$;
create constraint trigger ride_discounts_books after insert or update on ride_discounts
  deferrable initially deferred for each row execute function check_a_ride_discount();
create function check_an_entrys_discount() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_discount_of(new.source_id);
  return null;
end
$$;
create constraint trigger ledger_entries_of_a_discount after insert on ledger_entries
  deferrable initially deferred for each row when (new.kind = 'discount_used')
  execute function check_an_entrys_discount();

-- As in 0016. «Paid less» is about the cash that was due (MON-19), and that can be nothing.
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
    elsif new.amount >= public.cash_due(new.ride_id) then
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

-- Complaints (F016, F079) --------------------------------------------------------------------------------------

-- The captain whom a ride had last, also one who left it. Nobody for a ride that no captain accepted.
create function last_captain_of(ride uuid) returns uuid
language sql stable set search_path = '' as $$
  select coalesce(r.captain_id, (
    select o.captain_id from public.ride_offers o
    where o.ride_id = r.id and o.answer = 'accepted' order by o.search desc limit 1))
  from public.rides r where r.id = ride
$$;
-- Until when somebody can complain about a ride or ask for a forgotten thing: so long after its end reached us. Nothing
-- as long as it runs, and for a ride without a captain.
create function can_be_helped_until(ride uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select max(e.received_at) + make_interval(days => (public.setting_at('complaintDays') #>> '{}')::int)
  from public.rides r join public.ride_events e on e.ride_id = r.id and e.to_state = r.state
  where r.id = ride and r.state in ('completed', 'no_show', 'cancelled', 'no_car')
    and public.last_captain_of(r.id) is not null
$$;
create function check_a_ride_to_help(ride uuid) returns void
language plpgsql set search_path = '' as $$
declare
  ends_at timestamptz := public.can_be_helped_until(ride);
begin
  if ends_at > clock_timestamp() then return; end if;
  raise exception 'complaint_closed' using errcode = 'NW001', detail = 'Not on this ride, or not any more',
    hint = case when ends_at is not null then 'late'
      when (select state from public.rides where id = ride) in ('searching', 'accepted', 'arrived', 'in_progress')
        then 'under_way' else 'no_captain' end;
end
$$;

create table complaints (
  id uuid primary key default uuidv7(),
  -- What people say on the phone: S-207.
  number bigint generated always as identity (start with 101) unique,
  ride_id uuid not null references rides,
  -- Who complains.
  side text not null check (side in ('customer', 'captain')),
  customer_id uuid not null references customers,
  captain_id uuid not null references captains,
  kind text not null,
  -- What the customer says to have paid, and what the team confirmed. Minor units.
  said bigint,
  confirmed bigint,
  words text check (words ~ '\S' and char_length(words) <= 500),
  made_at timestamptz not null default clock_timestamp(),
  -- Until then we answer.
  due_at timestamptz not null default 'infinity',
  -- The other side is asked once, and has until then.
  asked_at timestamptz,
  asked_by uuid references staff,
  answer_until timestamptz,
  answer text check (answer ~ '\S' and char_length(answer) <= 500),
  answered_at timestamptz,
  decision text check (decision in ('refund', 'closed')),
  -- Both read it as it was written.
  reason text check (reason ~ '\S' and char_length(reason) <= 300),
  decided_by uuid references staff,
  closed_at timestamptz,
  -- When each of them last opened something new: the decision, or that its refund was taken back.
  customer_read_at timestamptz,
  captain_read_at timestamptz,
  constraint complaints_one_per_side unique (ride_id, side),
  constraint complaints_kind check (
    case side
      when 'customer' then kind in ('paid_more', 'captain_rude', 'driving', 'other')
      else kind in ('customer_behaviour', 'car_damage', 'other')
    end
  ),
  constraint complaints_amount check ((kind = 'paid_more') = (said is not null) and said between 1 and 10000000000),
  constraint complaints_words check (kind = 'paid_more' or words is not null),
  constraint complaints_asked check (
    num_nonnulls(asked_at, asked_by, answer_until) in (0, 3) and num_nonnulls(answer, answered_at) in (0, 2)
    and (answer is null or asked_at is not null)
  ),
  constraint complaints_decided check (num_nonnulls(decision, reason, decided_by, closed_at) in (0, 4)),
  constraint complaints_confirmed check (
    (decision is not distinct from 'refund') = (confirmed is not null) and (confirmed is null or confirmed <= said)
  ),
  constraint complaints_read check (closed_at is not null or num_nonnulls(customer_read_at, captain_read_at) = 0)
);
create index complaints_open on complaints (due_at) where closed_at is null;
create index complaints_closed on complaints (closed_at desc) where closed_at is not null;
create index complaints_of_a_customer on complaints (customer_id);
create index complaints_of_a_captain on complaints (captain_id);

create function check_a_complaint() returns trigger
language plpgsql set search_path = '' as $$
declare
  due bigint;
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A complaint is never deleted';
  end if;
  if tg_op = 'INSERT' then
    perform public.check_a_ride_to_help(new.ride_id);
    if exists (select from public.complaints where ride_id = new.ride_id and side = new.side) then
      raise exception 'complaint_exists' using errcode = 'NW001', detail = 'One complaint of each side for one ride';
    end if;
    if new.said is not null then
      due := public.cash_due(new.ride_id);
      if new.said <= due then
        raise exception 'amount_not_allowed' using errcode = 'NW001', detail = 'Not above the cash that was due',
          hint = 'not_above_due';
      elsif (new.said - due) % 1000 <> 0 then
        raise exception 'amount_not_allowed' using errcode = 'NW001', detail = 'Money is whole tens (MON-3)',
          hint = 'whole_tens';
      end if;
    end if;
    select r.customer_id, public.last_captain_of(r.id) into new.customer_id, new.captain_id
      from public.rides r where r.id = new.ride_id;
    new.due_at := new.made_at + make_interval(hours => (public.setting_at('complaintAnswerHours') #>> '{}')::int);
    return new;
  end if;

  if (new.id, new.ride_id, new.side, new.customer_id, new.captain_id, new.kind, new.said, new.words, new.made_at, new.due_at)
    is distinct from (old.id, old.ride_id, old.side, old.customer_id, old.captain_id, old.kind, old.said, old.words,
      old.made_at, old.due_at) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A complaint stays as it was written';
  end if;
  if old.closed_at is not null then
    -- Only who has read it.
    if to_jsonb(new) - '{customer_read_at,captain_read_at}'::text[]
      is distinct from to_jsonb(old) - '{customer_read_at,captain_read_at}'::text[] then
      raise exception 'complaint_closed' using errcode = 'NW001', detail = 'This complaint was decided', hint = 'decided';
    end if;
    -- Again after a refund was taken back, and never less than before.
    new.customer_read_at := greatest(old.customer_read_at, new.customer_read_at);
    new.captain_read_at := greatest(old.captain_read_at, new.captain_read_at);
    return new;
  end if;
  if old.asked_by is not null and (new.asked_by, new.asked_at, new.answer_until)
    is distinct from (old.asked_by, old.asked_at, old.answer_until) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'The other side was asked';
  elsif new.asked_by is not null and old.asked_by is null then
    new.asked_at := clock_timestamp();
    new.answer_until := new.asked_at + make_interval(hours => (public.setting_at('otherSideHours') #>> '{}')::int);
  end if;
  if new.answer is distinct from old.answer then
    if old.answer is not null then
      raise exception 'complaint_closed' using errcode = 'NW001', detail = 'This was answered', hint = 'answered';
    elsif old.answer_until <= clock_timestamp() then
      raise exception 'complaint_closed' using errcode = 'NW001', detail = 'The time to answer is over', hint = 'late';
    end if;
    new.answered_at := clock_timestamp();
  end if;
  if new.decision is not null then
    -- Whoever wants another end takes the refund back first, or somebody refuses it.
    if new.decision <> 'refund' and exists (
      select from public.corrections where complaint_id = new.id and kind = 'refund' and state = 'waiting'
    ) then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'A refund waits for the second person';
    end if;
    new.closed_at := clock_timestamp();
  end if;
  return new;
end
$$;
create trigger complaints_go_their_way before insert or update or delete on complaints
  for each row execute function check_a_complaint();
create function tell_both_sides() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.customer_id::text);
  perform pg_notify('live', new.captain_id::text);
  return null;
end
$$;
create trigger complaints_live after insert or update on complaints
  for each row execute function tell_both_sides();

-- Forgotten things: asked for at once, and without the team at first.
create table lost_items (
  id uuid primary key default uuidv7(),
  ride_id uuid not null references rides,
  customer_id uuid not null references customers,
  captain_id uuid not null references captains,
  words text not null check (words ~ '\S' and char_length(words) <= 200),
  asked_at timestamptz not null default clock_timestamp(),
  -- From then on the team calls the captain.
  call_at timestamptz not null default 'infinity',
  is_found boolean,
  answered_at timestamptz,
  -- Who wrote down what the captain said on the phone. Nobody, when the captain said it in the app.
  answered_by uuid references staff,
  returned_at timestamptz,
  returned_by uuid references staff,
  constraint lost_items_answer check ((is_found is null) = (answered_at is null) and (answered_by is null or answered_at is not null)),
  constraint lost_items_return check (
    (returned_at is null) = (returned_by is null) and (returned_at is null or coalesce(is_found, false))
  )
);
create unique index lost_items_one_open on lost_items (ride_id)
  where is_found is null or is_found and returned_at is null;
create index lost_items_of_a_ride on lost_items (ride_id, asked_at desc);
create index lost_items_of_a_captain on lost_items (captain_id);
create index lost_items_of_a_customer on lost_items (customer_id);

create function check_a_lost_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'What was asked for is never deleted';
  end if;
  if tg_op = 'INSERT' then
    perform public.check_a_ride_to_help(new.ride_id);
    select r.customer_id, public.last_captain_of(r.id) into new.customer_id, new.captain_id
      from public.rides r where r.id = new.ride_id;
    new.call_at := new.asked_at + make_interval(mins => (public.setting_at('lostItemMinutes') #>> '{}')::int);
    return new;
  end if;
  if (new.id, new.ride_id, new.customer_id, new.captain_id, new.words, new.asked_at, new.call_at)
    is distinct from (old.id, old.ride_id, old.customer_id, old.captain_id, old.words, old.asked_at, old.call_at) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'What was asked stays as it was written';
  end if;
  if old.is_found is null and new.is_found is not null and new.returned_by is null then
    new.answered_at := clock_timestamp();
  elsif old.is_found and old.returned_by is null and new.returned_by is not null
    and (new.is_found, new.answered_at, new.answered_by)
      is not distinct from (old.is_found, old.answered_at, old.answered_by) then
    new.returned_at := clock_timestamp();
  else
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This was answered, or was not found';
  end if;
  return new;
end
$$;
create trigger lost_items_go_their_way before insert or update or delete on lost_items
  for each row execute function check_a_lost_item();
create trigger lost_items_live after insert or update on lost_items
  for each row execute function tell_both_sides();

-- What the team writes to a captain. It stands on top until it was read, and stops nothing.
create table warnings (
  id uuid primary key default uuidv7(),
  captain_id uuid not null references captains,
  complaint_id uuid not null references complaints,
  words text not null check (words ~ '\S' and char_length(words) <= 500),
  sent_by uuid not null references staff,
  sent_at timestamptz not null default clock_timestamp(),
  read_at timestamptz
);
create index warnings_unread on warnings (captain_id, sent_at) where read_at is null;
create index warnings_of_a_complaint on warnings (complaint_id);
create function check_a_warning() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- To the captain about whom somebody complained, and never to one who did.
    select captain_id into new.captain_id from public.complaints where id = new.complaint_id and side = 'customer';
    if not found then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nobody complained about this captain';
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
create trigger warnings_stay before insert or update or delete on warnings
  for each row execute function check_a_warning();
create function tell_about_a_warning() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.captain_id::text);
  return null;
end
$$;
create trigger warnings_live after insert or update on warnings
  for each row execute function tell_about_a_warning();

-- Money back is a correction like the others -------------------------------------------------------------------

-- `refund`: what a complaint gives back. `refund_back`: such a refund was wrong, and the complaint stays closed.
alter table corrections
  add column complaint_id uuid references complaints,
  -- What the team confirms as paid. The amount follows from it.
  add column confirmed bigint,
  drop constraint corrections_kind_check,
  add constraint corrections_kind_check check (kind in ('amount', 'handover', 'commission', 'refund', 'refund_back')),
  drop constraint corrections_about,
  add constraint corrections_about check (
    (complaint_id is not null) = (kind in ('refund', 'refund_back')) and (confirmed is not null) = (kind = 'refund')
    and case kind
      when 'amount' then captain_id is not null and agent_id is null and handover_id is null and ride_id is null
      when 'handover' then handover_id is not null and ride_id is null
      when 'commission' then
        captain_id is not null and ride_id is not null and agent_id is null and handover_id is null
      else captain_id is not null and ride_id is null and agent_id is null and handover_id is null
    end
  );
create unique index corrections_one_refund on corrections (complaint_id, kind)
  where complaint_id is not null and state in ('waiting', 'posted');

-- Whether somebody who read this complaint at that moment has still to hear how it ended.
create function has_news(complaint uuid, read_at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select read_at is null or exists (select from public.corrections c
    where c.complaint_id = complaint and c.kind = 'refund_back' and c.state = 'posted' and c.closed_at > read_at)
$$;

-- As in 0016, with a refund and its way back.
create or replace function check_a_correction() returns trigger
language plpgsql set search_path = '' as $$
declare
  cash public.cash_handovers;
  its public.complaints;
  due bigint;
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A correction is never deleted';
  end if;
  if tg_op = 'INSERT' then
    if new.state <> 'waiting' then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'A correction begins by waiting';
    end if;
    -- Whose it is and how much follow from what is taken back, so nobody can write something else beside it.
    if new.kind = 'handover' then
      select * into cash from public.cash_handovers where id = new.handover_id for share;
      if cash.state is distinct from 'confirmed' then
        raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nobody confirmed this hand-over';
      end if;
      new.captain_id := cash.captain_id;
      new.agent_id := cash.agent_id;
      new.amount := case cash.kind when 'top_up' then -cash.amount else cash.amount end;
    elsif new.kind = 'commission' then
      select c.captain_id, c.amount into new.captain_id, new.amount
        from public.ride_commissions c where c.ride_id = new.ride_id and public.commission_entry_of(c.ride_id) is not null;
      if not found then
        raise exception 'transition_refused' using errcode = 'NW001', detail = 'There is no commission to give back';
      elsif not exists (select from public.rides where id = new.ride_id and cardinality(marks) > 0)
        and not exists (select from public.non_payment_reports where ride_id = new.ride_id and state = 'sent') then
        raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nothing is wrong with this ride';
      end if;
    elsif new.kind in ('refund', 'refund_back') then
      select * into its from public.complaints where id = new.complaint_id for update;
      new.captain_id := its.captain_id;
      if new.kind = 'refund' then
        if its.closed_at is not null then
          raise exception 'complaint_closed' using errcode = 'NW001', detail = 'This complaint was decided', hint = 'decided';
        elsif its.kind is distinct from 'paid_more' then
          raise exception 'amount_not_allowed' using errcode = 'NW001', detail = 'This complaint is about no money';
        elsif exists (select from public.corrections
            where complaint_id = new.complaint_id and kind = 'refund' and state = 'waiting') then
          raise exception 'transition_refused' using errcode = 'NW001', detail = 'A refund waits for the second person';
        end if;
        due := public.cash_due(its.ride_id);
        if new.confirmed > its.said then
          raise exception 'amount_not_allowed' using errcode = 'NW001', detail = 'More than the customer said', hint = 'more_than_said';
        elsif new.confirmed <= due then
          raise exception 'amount_not_allowed' using errcode = 'NW001', detail = 'Not above the cash that was due', hint = 'not_above_due';
        elsif (new.confirmed - due) % 1000 <> 0 then
          raise exception 'amount_not_allowed' using errcode = 'NW001', detail = 'A refund is whole tens (MON-3)', hint = 'whole_tens';
        end if;
        new.amount := due - new.confirmed;
      else
        select -c.amount into new.amount from public.corrections c
          where c.complaint_id = new.complaint_id and c.kind = 'refund' and c.state = 'posted';
        if not found then
          raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nothing was given back';
        end if;
        perform public.check_the_free_discount(its.customer_id, new.amount);
      end if;
    end if;
    return new;
  end if;
  if (new.id, new.kind, new.captain_id, new.agent_id, new.handover_id, new.ride_id, new.complaint_id, new.confirmed,
      new.amount, new.reason, new.asked_by, new.asked_at)
    is distinct from (old.id, old.kind, old.captain_id, old.agent_id, old.handover_id, old.ride_id, old.complaint_id,
      old.confirmed, old.amount, old.reason, old.asked_by, old.asked_at) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A correction stays as it was written';
  end if;
  if old.state <> 'waiting' or new.state = 'waiting' then
    raise exception 'correction_closed' using errcode = 'NW001', detail = 'This correction was closed';
  elsif new.state = 'refused' and new.closed_by = new.asked_by then
    raise exception 'own_request' using errcode = 'NW001', detail = 'Somebody else decides what you asked for';
  -- Another one gives the same commission back.
  elsif new.state = 'withdrawn' and new.closed_by <> new.asked_by and new.kind <> 'commission' then
    raise exception 'not_allowed' using errcode = 'NW001', detail = 'Only whoever asked takes it back';
  end if;
  -- Again, because rides went by while it waited.
  if new.kind = 'refund_back' and new.state = 'posted' then
    perform public.check_the_free_discount(
      (select customer_id from public.complaints where id = new.complaint_id), new.amount);
  end if;
  new.closed_at := clock_timestamp();
  return new;
end
$$;

create or replace function take_the_report_along() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind = 'commission' and new.state = 'posted' then
    update public.non_payment_reports set state = 'accepted', correction_id = new.id, decided_by = new.asked_by
      where ride_id = new.ride_id and state in ('sent', 'waiting');
  elsif new.kind = 'commission' then
    update public.non_payment_reports set state = 'sent', correction_id = null
      where correction_id = new.id and state = 'waiting';
  end if;
  -- The complaint closes with the money, in the name of whoever asked for it.
  if new.kind = 'refund' and new.state = 'posted' then
    update public.complaints
      set decision = 'refund', reason = new.reason, confirmed = new.confirmed, decided_by = new.asked_by
      where id = new.complaint_id;
  elsif new.kind = 'refund_back' and new.state = 'posted' then
    perform pg_notify('live', customer_id::text) from public.complaints where id = new.complaint_id;
  end if;
  if new.state = 'posted' then
    if new.captain_id is not null then perform pg_notify('live', new.captain_id::text); end if;
    if new.agent_id is not null then perform pg_notify('live', new.agent_id::text); end if;
  end if;
  return null;
end
$$;

create or replace function check_the_books_of_a_correction(correction uuid) returns void
language plpgsql set search_path = '' as $$
declare
  c public.corrections;
  is_right boolean;
begin
  select * into c from public.corrections where id = correction;
  -- An entry by hand from before there were corrections.
  if not found then return; end if;
  if c.state <> 'posted' then
    is_right := not exists (select from public.ledger_entries where source_id = c.id);
  else
    select coalesce(bool_and(
        e.maker_type = 'support' and e.maker_id = c.asked_by and e.approver_id is not distinct from c.approved_by
        and e.reason = c.reason
      ), false)
      into is_right from public.ledger_entries e where e.source_id = c.id;
    is_right := is_right and case c.kind
      when 'amount' then (
        select count(distinct e.id) = 1 and bool_and(e.kind = 'manual_adjustment') and jsonb_object_agg(
            a.kind || ' ' || coalesce(a.owner_id::text, ''), l.amount)
          = jsonb_build_object('captain_balance ' || c.captain_id, -c.amount, 'support_cost ', c.amount)
        from public.ledger_entries e join public.ledger_lines l on l.entry_id = e.id
        join public.ledger_accounts a on a.id = l.account_id where e.source_id = c.id
      )
      when 'refund' then (
        select count(distinct e.id) = 1 and bool_and(e.kind = 'discount_granted') and jsonb_object_agg(
            a.kind || ' ' || coalesce(a.owner_id::text, ''), l.amount)
          = jsonb_build_object('captain_balance ' || c.captain_id, -c.amount,
            'customer_discount ' || (select customer_id from public.complaints where id = c.complaint_id), c.amount)
        from public.ledger_entries e join public.ledger_lines l on l.entry_id = e.id
        join public.ledger_accounts a on a.id = l.account_id where e.source_id = c.id
      )
      else (select array_agg(e.reverses_entry_id order by e.reverses_entry_id) from public.ledger_entries e
          where e.source_id = c.id)
        = (select array_agg(e.id order by e.id) from public.ledger_entries e
          where e.source_id = coalesce(c.handover_id, c.ride_id, (select r.id from public.corrections r
            where r.complaint_id = c.complaint_id and r.kind = 'refund' and r.state = 'posted'))
            -- What a discount brought the captain stays, whatever happens to the commission of the ride.
            and e.kind <> 'discount_used')
    end;
  end if;
  if is_right is distinct from true then
    raise exception 'A correction and its entries belong together' using errcode = 'check_violation',
      constraint = 'corrections_books';
  end if;
end
$$;

create or replace function check_an_entrys_correction() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind = 'discount_granted' and not exists (
    select from public.corrections where id = new.source_id and kind = 'refund'
  ) then
    raise exception 'A discount comes from a complaint' using errcode = 'check_violation',
      constraint = 'corrections_books';
  end if;
  perform public.check_the_books_of_a_correction(new.source_id);
  return null;
end
$$;

-- The chat of a ride (D-077) -----------------------------------------------------------------------------------

-- As long as a complaint is open, and so many days after its end.
create function is_chat_kept_for_a_complaint(ride uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.complaints where ride_id = ride and (closed_at is null or closed_at >= clock_timestamp()
      - make_interval(days => (public.setting_at('chatDaysAfterComplaint') #>> '{}')::int))
  )
$$;
create or replace function is_message_over(message messages) returns boolean
language sql stable set search_path = '' as $$
  select case when c.ride_id is null
      then message.made_at < clock_timestamp()
        - make_interval(days => (public.setting_at('teamChatDays') #>> '{}')::int)
      else coalesce(c.closed_at < clock_timestamp()
        - make_interval(days => (public.setting_at('chatDays') #>> '{}')::int), false)
        and not public.is_chat_kept_for_a_complaint(c.ride_id) end
  from public.conversations c where c.id = message.conversation_id
$$;

create or replace function erase_old_messages() returns integer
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
      and case when c.ride_id is null then m.made_at < days.of_team else c.closed_at < days.of_rides
        and not public.is_chat_kept_for_a_complaint(c.ride_id) end;
  get diagnostics erased = row_count;
  return erased;
end
$$;

-- Who may, and the log ----------------------------------------------------------------------------------------

alter table role_permissions drop constraint role_permissions_permission_check,
  add constraint role_permissions_permission_check check (
    permission in (
      'readRides', 'readCaptains', 'reviewCaptains', 'changePlaces', 'readMoney', 'changeMoney', 'correctBalances',
      'followAlarms', 'answerPeople', 'decideComplaints'
    )
  );
insert into role_permissions (role, permission, is_on) values ('support', 'decideComplaints', true);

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
grant select on ride_discounts to nawaina_server;
grant
  select,
  insert (ride_id, side, kind, said, words, customer_id, captain_id),
  update (asked_by, answer, decision, reason, confirmed, decided_by, customer_read_at, captain_read_at)
  on complaints to nawaina_server;
grant
  select,
  insert (ride_id, words, customer_id, captain_id),
  update (is_found, answered_by, returned_by)
  on lost_items to nawaina_server;
grant select, insert (complaint_id, captain_id, words, sent_by), update (read_at) on warnings to nawaina_server;
grant insert (complaint_id, confirmed) on corrections to nawaina_server;
