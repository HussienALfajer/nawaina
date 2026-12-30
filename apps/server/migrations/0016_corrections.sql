-- S-022: the team puts a mistake right, and nobody does it alone (MON-12, MON-15, MON-19; CAP-14).

alter table setting_changes add constraint setting_changes_of_the_corrections check (
  case name when 'nonPaymentHours' then is_whole_between(value, 1, 168) else true end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('nonPaymentHours', '48', '-infinity', 'Starting value: 48 hours (spec of M1.3)');

-- Cash back to a captain ----------------------------------------------------------------------------------

-- A payout is a hand-over like the others: the office writes it and the captain confirms it (MON-18).
alter table cash_handovers
  alter column agent_id drop not null,
  drop constraint cash_handovers_kind_check,
  add constraint cash_handovers_kind_check check (kind in ('top_up', 'settlement', 'payout')),
  drop constraint cash_handovers_who,
  add constraint cash_handovers_who check (
    case kind
      when 'top_up' then captain_id is not null and agent_id is not null and share_rate is not null
        and written_by = agent_id
      when 'settlement' then captain_id is null and agent_id is not null and share_rate is null
      else captain_id is not null and agent_id is null and share_rate is null
    end
  );
drop index cash_handovers_of_a_day;
create index cash_handovers_of_a_day on cash_handovers (answered_at)
  where state = 'confirmed' and kind in ('settlement', 'payout');

-- As in 0014, and a payout is answered by its captain.
create or replace function check_a_handover() returns trigger
language plpgsql set search_path = '' as $$
declare
  agent public.agents;
begin
  if tg_op = 'DELETE' then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A hand-over is never deleted';
  end if;
  if tg_op = 'INSERT' then
    if new.state <> 'waiting' then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'A hand-over begins by waiting';
    end if;
    if new.ends_at = 'infinity' then
      new.ends_at := new.created_at + make_interval(mins => public.setting_at('handoverMinutes')::text::integer);
    end if;
    -- Whoever closes top-ups or stops the agent holds these alone, and cancels what waits. So nothing is written
    -- behind their back.
    if new.kind = 'top_up' then
      perform pg_advisory_xact_lock_shared(hashtext('setting topUpsOpen'));
      select * into agent from public.agents where id = new.agent_id for share;
      if not (public.setting_at('topUpsOpen'))::text::boolean then
        raise exception 'top_ups_closed' using errcode = 'NW001', detail = 'Top-ups are closed';
      elsif not agent.is_active then
        raise exception 'agent_stopped' using errcode = 'NW001', detail = 'This agent is stopped';
      elsif exists (select from public.captains where id = new.captain_id and number = agent.number) then
        raise exception 'not_allowed' using errcode = 'NW001', detail = 'Nobody tops up their own balance';
      end if;
    elsif new.kind = 'settlement' and exists (select from public.agents where id = new.agent_id and staff_id = new.written_by) then
      raise exception 'not_allowed' using errcode = 'NW001', detail = 'Somebody else writes the settlement of this office';
    end if;
    update public.cash_handovers set state = 'expired'
      where state = 'waiting' and ends_at <= clock_timestamp()
        and (captain_id = new.captain_id or new.kind = 'settlement' and kind = 'settlement' and agent_id = new.agent_id);
    return new;
  end if;

  if (new.id, new.kind, new.captain_id, new.agent_id, new.amount, new.share_rate, new.written_by, new.created_at, new.ends_at)
    is distinct from
    (old.id, old.kind, old.captain_id, old.agent_id, old.amount, old.share_rate, old.written_by, old.created_at, old.ends_at)
  then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'A hand-over stays as it was written';
  end if;
  -- Whoever closes all that wait does not have to know which of them ended a moment ago.
  if old.state = 'waiting' and new.state = 'cancelled' and old.ends_at <= clock_timestamp() then
    new.state := 'expired';
    new.answered_by := null;
  end if;
  -- The first answer counts, and none after the end.
  if old.state <> 'waiting' or new.state = 'waiting'
    or (new.state = 'expired') <> (old.ends_at <= clock_timestamp()) then
    raise exception 'handover_over' using errcode = 'NW001', detail = 'This hand-over has ended';
  end if;
  if new.state in ('confirmed', 'declined')
    and new.answered_by is distinct from (case new.kind when 'settlement' then new.agent_id else new.captain_id end) then
    raise exception 'not_allowed' using errcode = 'NW001', detail = 'Only the other side answers';
  end if;
  -- An office may have got another person since it was written.
  if new.state = 'confirmed' and new.kind = 'settlement'
    and exists (select from public.agents where id = new.agent_id and staff_id = new.written_by) then
    raise exception 'not_allowed' using errcode = 'NW001', detail = 'Whoever wrote it does not confirm it';
  end if;
  new.answered_at := case when new.state = 'expired' then old.ends_at else clock_timestamp() end;
  new.version := old.version + 1;
  return new;
end
$$;

create or replace function tell_about_a_handover() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.agent_id is not null then perform pg_notify('live', new.agent_id::text); end if;
  if new.captain_id is not null then perform pg_notify('live', new.captain_id::text); end if;
  return null;
end
$$;

-- Ledger --------------------------------------------------------------------------------------------------

alter table ledger_entries drop constraint ledger_entries_kind_check, add constraint ledger_entries_kind_check
  check (kind in ('top_up', 'commission', 'settlement', 'manual_adjustment', 'reversal', 'agent_share', 'payout'));
alter table ledger_entries drop constraint ledger_entries_source_type_check,
  add constraint ledger_entries_source_type_check
  check (source_type in ('ride', 'seat_booking', 'top_up', 'settlement', 'support_case', 'payout'));
alter table ledger_entries drop constraint ledger_entries_who_makes_what,
  add constraint ledger_entries_who_makes_what check (
    case kind
      when 'commission' then maker_type = 'system'
      when 'agent_share' then maker_type = 'system'
      when 'manual_adjustment' then maker_type = 'support'
      when 'payout' then maker_type = 'support'
      when 'top_up' then maker_type = 'top_up_agent'
      else maker_type <> 'top_up_agent'
    end
  );

-- CAP-25: what a captain paid in and did not use, in whole notes of 10 SYP. Worked out from the lines, one after the
-- other. What comes in fills a debt first. What we take uses up gifts before cash, so that the cash lasts longest, and
-- a payout takes the cash. An entry that was taken back counts as if it had never been, like its reversal.
create function refundable(captain uuid) returns bigint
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
      if line.kind = 'top_up' then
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

-- As in 0014, with two things more: a payout is never more than `refundable`, and a top-up stays when cash was paid
-- out after it.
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
        when 'manual_adjustment' then a.owner_id is not null or a.kind = 'support_cost'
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
      and (wanted.kind = 'manual_adjustment' or (wanted.kind = 'reversal' and wanted.maker_type <> 'system'))
    then
      manual_limit := (public.setting_at('manualEntryLimit', wanted.posted_at) #>> '{}')::bigint;
      if manual_limit is null then
        raise exception 'The setting manualEntryLimit has no value';
      end if;
      if exists (
        select from unnest(accounts, amounts) as new (account_id, amount)
        join public.ledger_accounts a on a.id = new.account_id and a.owner_id is not null
        where abs(new.amount) + (
          select coalesce(sum(abs(l.amount)), 0)
          from public.ledger_entries e join public.ledger_lines l on l.entry_id = e.id
          where l.account_id = new.account_id
            and e.kind in ('manual_adjustment', 'reversal') and e.maker_type = 'support'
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

create or replace function check_the_books_of(handover uuid) returns void
language plpgsql set search_path = '' as $$
declare
  h public.cash_handovers;
  share bigint;
  wanted jsonb := '{}';
  found_ jsonb;
begin
  select * into h from public.cash_handovers where id = handover;
  if not found then return; end if;
  if h.state = 'confirmed' and h.kind = 'top_up' then
    share := h.amount * h.share_rate / 1000;
    wanted := jsonb_build_object(
      '1 top_up top_up_agent ' || h.agent_id, h.amount, '1 top_up captain_balance ' || h.captain_id, -h.amount
    );
    if share > 0 then
      wanted := wanted || jsonb_build_object(
        '2 agent_share top_up_agent ' || h.agent_id, -share, '2 agent_share agent_shares ', share
      );
    end if;
  elsif h.state = 'confirmed' and h.kind = 'payout' then
    wanted := jsonb_build_object(
      '1 payout captain_balance ' || h.captain_id, h.amount, '1 payout cash_received ', -h.amount
    );
  elsif h.state = 'confirmed' then
    wanted := jsonb_build_object(
      '1 settlement cash_received ', h.amount, '1 settlement top_up_agent ' || h.agent_id, -h.amount
    );
  end if;
  select coalesce(jsonb_object_agg(
      e.position || ' ' || e.kind || ' ' || a.kind || ' ' || coalesce(a.owner_id::text, ''), l.amount), '{}')
    into found_
    from public.ledger_entries e
    join public.ledger_lines l on l.entry_id = e.id
    join public.ledger_accounts a on a.id = l.account_id
    where e.source_id = handover;
  if found_ <> wanted then
    raise exception 'A hand-over and its entries belong together' using errcode = 'check_violation',
      constraint = 'cash_handovers_books';
  end if;
end
$$;

-- Corrections ---------------------------------------------------------------------------------------------

-- What a person of the team asks to put right: an amount on a balance, a hand-over, or the commission of a ride. It
-- is the source of its entries.
create table corrections (
  id uuid primary key default uuidv7(),
  kind text not null check (kind in ('amount', 'handover', 'commission')),
  captain_id uuid references captains,
  agent_id uuid references agents,
  handover_id uuid references cash_handovers,
  ride_id uuid references rides,
  -- Minor units. Above zero the captain gets it, or the agent owes it again.
  amount bigint not null check (amount <> 0),
  -- The captain and the agent read it.
  reason text not null check (reason ~ '\S' and char_length(reason) <= 300),
  state text not null default 'waiting' check (state in ('waiting', 'posted', 'refused', 'withdrawn')),
  asked_by uuid not null references staff,
  asked_at timestamptz not null default clock_timestamp(),
  -- The second person, where one was needed (MON-15).
  approved_by uuid references staff,
  closed_by uuid references staff,
  closed_at timestamptz,
  constraint corrections_about check (
    case kind
      when 'amount' then captain_id is not null and agent_id is null and handover_id is null and ride_id is null
      when 'handover' then handover_id is not null and ride_id is null
      else captain_id is not null and ride_id is not null and agent_id is null and handover_id is null
    end
  ),
  constraint corrections_closed check (
    (state = 'waiting') = (closed_at is null) and (closed_at is null) = (closed_by is null)
  ),
  -- Whoever is not the one who asked is named as the second person, and nobody is both.
  constraint corrections_second_person check (
    (state = 'posted' and closed_by <> asked_by) = (approved_by is not null)
    and (approved_by is null or approved_by = closed_by and approved_by <> asked_by)
  )
);
-- Nothing is taken back twice, and nobody asks for the same a second time while it waits.
create unique index corrections_one_per_handover on corrections (handover_id) where state in ('waiting', 'posted');
create unique index corrections_one_per_ride on corrections (ride_id) where state in ('waiting', 'posted');
create index corrections_waiting on corrections (asked_at) where state = 'waiting';
create index corrections_of_a_captain on corrections (captain_id);

create function is_taken_back(handover uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from public.corrections where handover_id = handover and state = 'posted')
$$;

-- What a captain says about a ride whose customer paid less. The ride and the receipt stay as they are.
create table non_payment_reports (
  id uuid primary key default uuidv7(),
  ride_id uuid not null unique references rides,
  captain_id uuid not null references captains,
  -- What the customer paid, less than the price.
  amount bigint not null check (amount >= 0),
  reported_at timestamptz not null default clock_timestamp(),
  -- `waiting`: somebody said yes, and the commission is above what one person gives back.
  state text not null default 'sent' check (state in ('sent', 'waiting', 'accepted', 'refused')),
  -- What the captain reads after a no.
  words text check (char_length(words) <= 300),
  decided_by uuid references staff,
  decided_at timestamptz,
  -- Nothing, when there was no commission to give back.
  correction_id uuid references corrections,
  constraint non_payment_reports_words check ((state = 'refused') = coalesce(words ~ '\S', false)),
  constraint non_payment_reports_decided check (
    (state in ('accepted', 'refused')) = (decided_at is not null) and (decided_at is null) = (decided_by is null)
  ),
  constraint non_payment_reports_correction check (
    case state when 'waiting' then correction_id is not null when 'accepted' then true else correction_id is null end
  )
);
create index non_payment_reports_open on non_payment_reports (reported_at) where state = 'sent';

-- Until when a ride can be reported: so long after its end reached us (F012).
create function can_be_reported_until(ride uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select max(received_at) + make_interval(hours => (public.setting_at('nonPaymentHours'))::text::integer)
  from public.ride_events where ride_id = ride and to_state = 'completed'
$$;
-- The entry that took the commission of a ride, as long as nobody gave it back.
create function commission_entry_of(ride uuid) returns uuid
language sql stable set search_path = '' as $$
  select e.id from public.ledger_entries e
  where e.source_id = ride and e.source_type = 'ride' and e.kind = 'commission'
    and not exists (select from public.ledger_entries b where b.reverses_entry_id = e.id)
$$;

create function is_commission_returned(ride uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.ledger_entries e join public.ledger_entries b on b.reverses_entry_id = e.id
    where e.source_id = ride and e.source_type = 'ride' and e.kind = 'commission'
  )
$$;
-- A settlement or a payout that a yes could not post any more, because the account had changed while it waited. It is
-- closed in the name of whoever said yes, who can cancel neither of them in any other way.
create function was_outdated(handover cash_handovers) returns boolean
language sql immutable set search_path = ''
return handover.state = 'cancelled' and handover.answered_by
  = case handover.kind when 'settlement' then handover.agent_id when 'payout' then handover.captain_id end;

create function check_a_report() returns trigger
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
    elsif new.amount >= (select price from public.ride_prices where ride_id = new.ride_id order by id desc limit 1) then
      raise exception 'validation_failed' using errcode = 'NW001', detail = 'A report is about less than the price';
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
create trigger non_payment_reports_go_their_way before insert or update or delete on non_payment_reports
  for each row execute function check_a_report();
create function tell_about_a_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.captain_id::text);
  return null;
end
$$;
create trigger non_payment_reports_live after insert or update on non_payment_reports
  for each row execute function tell_about_a_report();

create function check_a_correction() returns trigger
language plpgsql set search_path = '' as $$
declare
  cash public.cash_handovers;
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
    end if;
    return new;
  end if;
  if (new.id, new.kind, new.captain_id, new.agent_id, new.handover_id, new.ride_id, new.amount, new.reason,
      new.asked_by, new.asked_at)
    is distinct from (old.id, old.kind, old.captain_id, old.agent_id, old.handover_id, old.ride_id, old.amount,
      old.reason, old.asked_by, old.asked_at) then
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
  new.closed_at := clock_timestamp();
  return new;
end
$$;
create trigger corrections_go_their_way before insert or update or delete on corrections
  for each row execute function check_a_correction();

-- Its report goes along, whichever way the commission comes back or does not.
create function take_the_report_along() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind = 'commission' and new.state = 'posted' then
    update public.non_payment_reports set state = 'accepted', correction_id = new.id, decided_by = new.asked_by
      where ride_id = new.ride_id and state in ('sent', 'waiting');
  elsif new.kind = 'commission' then
    update public.non_payment_reports set state = 'sent', correction_id = null
      where correction_id = new.id and state = 'waiting';
  end if;
  if new.state = 'posted' then
    if new.captain_id is not null then perform pg_notify('live', new.captain_id::text); end if;
    if new.agent_id is not null then perform pg_notify('live', new.agent_id::text); end if;
  end if;
  return null;
end
$$;
create trigger corrections_report after update on corrections
  for each row execute function take_the_report_along();

-- A posted correction has exactly the entries that it says, by the person who asked and the one who approved, and
-- another one has none. Looked at when a transaction ends, from both sides.
create function check_the_books_of_a_correction(correction uuid) returns void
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
      else (select array_agg(e.reverses_entry_id order by e.reverses_entry_id) from public.ledger_entries e
          where e.source_id = c.id)
        = (select array_agg(e.id order by e.id) from public.ledger_entries e
          where e.source_id = coalesce(c.handover_id, c.ride_id))
    end;
  end if;
  if is_right is distinct from true then
    raise exception 'A correction and its entries belong together' using errcode = 'check_violation',
      constraint = 'corrections_books';
  end if;
end
$$;
create function check_a_corrections_books() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_books_of_a_correction(new.id);
  return null;
end
$$;
create constraint trigger corrections_books after insert or update on corrections
  deferrable initially deferred for each row execute function check_a_corrections_books();
create function check_an_entrys_correction() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_books_of_a_correction(new.source_id);
  return null;
end
$$;
create constraint trigger ledger_entries_of_a_correction after insert on ledger_entries
  deferrable initially deferred for each row when (new.source_type = 'support_case')
  execute function check_an_entrys_correction();

-- A captain who reads «we gave it back» has it.
create function check_an_accepted_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select state from public.non_payment_reports where id = new.id) = 'accepted'
    and public.commission_entry_of(new.ride_id) is not null then
    raise exception 'An accepted report gives the commission back' using errcode = 'check_violation',
      constraint = 'non_payment_reports_books';
  end if;
  return null;
end
$$;
create constraint trigger non_payment_reports_books after update on non_payment_reports
  deferrable initially deferred for each row when (new.state = 'accepted')
  execute function check_an_accepted_report();

-- As in 0014, without the top-ups that were taken back.
create or replace function owed_since(agent uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select min(t.answered_at) from (
    select h.answered_at, coalesce(sum(h.amount - h.amount * h.share_rate / 1000) over (
        order by h.answered_at desc, h.id desc rows between unbounded preceding and 1 preceding
      ), 0) as newer
    from public.cash_handovers h
    where h.agent_id = agent and h.kind = 'top_up' and h.state = 'confirmed' and not public.is_taken_back(h.id)
  ) t where public.owed_by(agent) - t.newer >= 1000
$$;

-- What one person may still move by hand on this account today (MON-15). The panel says it before somebody writes;
-- what counts is decided in `post_ledger_entry`.
create function left_alone(account_kind text, owner uuid, staff uuid) returns bigint
language sql stable set search_path = '' as $$
  select greatest(0, (public.setting_at('manualEntryLimit') #>> '{}')::bigint - (
    select coalesce(sum(abs(l.amount)), 0)::bigint
    from public.ledger_accounts a
    join public.ledger_lines l on l.account_id = a.id
    join public.ledger_entries e on e.id = l.entry_id
    where a.kind = account_kind and a.owner_id = owner
      and e.kind in ('manual_adjustment', 'reversal') and e.maker_type = 'support'
      and e.approver_id is null and e.maker_id = staff
      and e.posted_at >= date_trunc('day', clock_timestamp(), 'Asia/Damascus')
  ))
$$;

-- Who may, and the log ------------------------------------------------------------------------------------

-- Support puts mistakes right and answers reports. Whether they may is a switch, on from the start; the money itself
-- stays with the accountant and the owner.
alter table role_permissions drop constraint role_permissions_permission_check,
  add constraint role_permissions_permission_check check (
    permission in (
      'readRides', 'readCaptains', 'reviewCaptains', 'changePlaces', 'readMoney', 'changeMoney', 'correctBalances'
    )
  );
alter table role_permissions add constraint corrections_for_two_roles check (
  permission <> 'correctBalances' or role in ('accountant', 'support')
);
insert into role_permissions (role, permission, is_on)
  values ('accountant', 'correctBalances', true), ('support', 'correctBalances', true);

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
grant
  select,
  insert (kind, captain_id, handover_id, ride_id, amount, reason, asked_by),
  update (state, approved_by, closed_by)
  on corrections to nawaina_server;
grant
  select,
  insert (ride_id, captain_id, amount),
  update (state, words, decided_by, correction_id)
  on non_payment_reports to nawaina_server;
