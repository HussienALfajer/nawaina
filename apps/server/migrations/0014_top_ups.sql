-- S-020: a captain pays cash at a shop and has it in the balance once both have confirmed it, and the shop hands the
-- cash over in the same way (F044, CAP-14, MON-16 to MON-18). What must never happen, the database refuses by itself.

-- Shops ---------------------------------------------------------------------------------------------------

create table agents (
  id uuid primary key default uuidv7(),
  -- What people say to each other: A-12.
  short_number bigint generated always as identity unique,
  -- With it the shop signs in, and captains call it.
  number text not null unique check (number ~ '^\+[1-9]\d{6,14}$'),
  shop text not null check (shop ~ '\S' and length(shop) <= 40),
  address text not null check (address ~ '\S' and length(address) <= 80),
  -- Whole hours in Syria. 24 is midnight.
  opens_at integer not null check (opens_at between 0 and 23),
  closes_at integer not null check (closes_at between 1 and 24),
  -- 0 is Sunday.
  closed_day integer check (closed_day between 0 and 6),
  -- In tenths of a percent. Without one the shop gets what everybody gets.
  own_share integer check (own_share between 0 and 100),
  -- Whoever takes the cash there, when it is an office of ours.
  staff_id uuid references staff,
  is_active boolean not null default true,
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  constraint agents_hours check (opens_at < closes_at)
);

-- The shop signs in like the two apps, and only its page keeps the secret in a cookie.
alter table sign_in_codes drop constraint sign_in_codes_app_check,
  add constraint sign_in_codes_app_check check (app in ('customer', 'captain', 'agent'));
alter table phone_sessions
  add column agent_id uuid references agents,
  drop constraint phone_sessions_one_person,
  add constraint phone_sessions_one_person
    check (num_nonnulls(customer_id, captain_id, application_id, agent_id) = 1);
create unique index phone_sessions_one_per_agent on phone_sessions (agent_id) where ended_at is null;
create or replace function tell_about_a_session() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', coalesce(new.customer_id, new.captain_id, new.application_id, new.agent_id)::text);
  return null;
end
$$;
create or replace function check_whose_session() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.application_id is null or old.ended_at is not null or new.agent_id is not null then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This session belongs to somebody else';
  end if;
  return new;
end
$$;
drop trigger phone_sessions_stay_with_their_person on phone_sessions;
create trigger phone_sessions_stay_with_their_person before update on phone_sessions for each row
  when ((old.captain_id, old.application_id, old.customer_id, old.agent_id)
    is distinct from (new.captain_id, new.application_id, new.customer_id, new.agent_id))
  execute function check_whose_session();

-- Every look of a shop at a number, because it turns the number into a name and a plate. Erased after 90 days.
create table agent_lookups (
  id bigint generated always as identity primary key,
  agent_id uuid not null references agents,
  -- Nobody, when no captain has the number.
  captain_id uuid references captains,
  looked_at timestamptz not null default clock_timestamp()
);
create index agent_lookups_of_an_agent on agent_lookups (agent_id, looked_at);
create index agent_lookups_old on agent_lookups (looked_at);

-- Settings ------------------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_agents check (
  case name
    when 'agentShare' then is_whole_between(value, 0, 100)
    -- Up to 100,000 SYP, and like every hand-over a multiple of 10.
    when 'topUpMax' then case
      when jsonb_typeof(value) = 'number' and value::text ~ '^\d{4,8}$'
        then value::text::integer between 1000 and 10000000 and value::text::integer % 1000 = 0
      else false
    end
    when 'handoverMinutes' then is_whole_between(value, 5, 60)
    when 'settlementDays' then is_whole_between(value, 1, 60)
    when 'agentLookupsPerDay' then is_whole_between(value, 10, 1000)
    when 'unconfirmedTopUpsPerHour' then is_whole_between(value, 3, 100)
    when 'topUpsOpen' then jsonb_typeof(value) = 'boolean'
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('agentShare', '20', '-infinity', 'Starting value: 2% (D-068), in tenths of a percent'),
  ('topUpMax', '500000', '-infinity', 'Starting value: 5,000 SYP (spec of M1.3)'),
  ('handoverMinutes', '15', '-infinity', 'Starting value: 15 minutes (D-068)'),
  ('settlementDays', '7', '-infinity', 'Starting value: 7 days (D-032)'),
  ('agentLookupsPerDay', '60', '-infinity', 'Starting value: 60 a day (spec of M1.3)'),
  ('unconfirmedTopUpsPerHour', '5', '-infinity', 'Starting value: 5 in an hour (proposed, not decided)'),
  ('topUpsOpen', 'false', '-infinity', 'Starting value: closed, until the owner opens them (L-04)');

-- Cash that two people confirm ----------------------------------------------------------------------------

create table cash_handovers (
  id uuid primary key default uuidv7(),
  kind text not null check (kind in ('top_up', 'settlement')),
  -- Who gives the cash in a top-up, and nobody in a settlement.
  captain_id uuid references captains,
  -- Who takes it in a top-up, and gives it in a settlement.
  agent_id uuid not null references agents,
  -- Minor units: tens of pounds, because no note is smaller (MON-3).
  amount bigint not null check (amount > 0 and amount % 1000 = 0),
  -- In tenths of a percent, as it was when the shop wrote it (MON-17). The share never needs rounding.
  share_rate integer check (share_rate between 0 and 100),
  -- The agent, or the member of the team.
  written_by uuid not null,
  state text not null default 'waiting' check (state in ('waiting', 'confirmed', 'declined', 'cancelled', 'expired')),
  created_at timestamptz not null default clock_timestamp(),
  -- Without one it follows from the setting.
  ends_at timestamptz not null default 'infinity',
  -- When it ended, whichever way. Nobody answers one that ends by the clock.
  answered_at timestamptz,
  answered_by uuid,
  version integer not null default 1,
  constraint cash_handovers_who check (
    case kind
      when 'top_up' then captain_id is not null and share_rate is not null and written_by = agent_id
      else captain_id is null and share_rate is null
    end
  ),
  constraint cash_handovers_ended check (
    (state = 'waiting') = (answered_at is null) and (answered_by is null) = (state in ('waiting', 'expired'))
  )
);
create unique index cash_handovers_one_per_captain on cash_handovers (captain_id) where state = 'waiting';
create unique index cash_handovers_one_settlement on cash_handovers (agent_id)
  where state = 'waiting' and kind = 'settlement';
create index cash_handovers_of_a_captain on cash_handovers (captain_id, created_at desc);
create index cash_handovers_of_an_agent on cash_handovers (agent_id, created_at desc);
create index cash_handovers_of_a_day on cash_handovers (answered_at) where state = 'confirmed' and kind = 'settlement';

-- How it stands at this moment. Nothing has to run for the end of it, so a server that stood still changes nothing.
create function handover_state(state text, ends_at timestamptz) returns text
language sql volatile set search_path = ''
return case when state = 'waiting' and ends_at <= clock_timestamp() then 'expired' else state end;

create function check_a_handover() returns trigger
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
    elsif exists (select from public.agents where id = new.agent_id and staff_id = new.written_by) then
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
    and new.answered_by is distinct from (case new.kind when 'top_up' then new.captain_id else new.agent_id end) then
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
create trigger cash_handovers_go_their_way before insert or update or delete on cash_handovers
  for each row execute function check_a_handover();

create function tell_about_a_handover() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.agent_id::text);
  if new.captain_id is not null then perform pg_notify('live', new.captain_id::text); end if;
  return null;
end
$$;
create trigger cash_handovers_live after insert or update on cash_handovers
  for each row execute function tell_about_a_handover();
create function tell_an_agent() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', new.id::text);
  return null;
end
$$;
create trigger agents_live after update on agents for each row execute function tell_an_agent();

-- Ledger --------------------------------------------------------------------------------------------------

-- What agents keep costs us money, and their debt falls by it (MON-17).
alter table ledger_accounts drop constraint ledger_accounts_kind_and_owner,
  add constraint ledger_accounts_kind_and_owner check (
    case
      when kind in ('captain_balance', 'top_up_agent', 'company_receivable') then owner_id is not null
      when kind in ('commission_earned', 'cash_received', 'support_cost', 'agent_shares') then owner_id is null
      else false
    end
  );
insert into ledger_accounts (kind) values ('agent_shares');
alter table ledger_entries drop constraint ledger_entries_kind_check, add constraint ledger_entries_kind_check
  check (kind in ('top_up', 'commission', 'settlement', 'manual_adjustment', 'reversal', 'agent_share'));
alter table ledger_entries drop constraint ledger_entries_who_makes_what,
  add constraint ledger_entries_who_makes_what check (
    case kind
      when 'commission' then maker_type = 'system'
      when 'agent_share' then maker_type = 'system'
      when 'manual_adjustment' then maker_type = 'support'
      when 'top_up' then maker_type = 'top_up_agent'
      else maker_type <> 'top_up_agent'
    end
  );
create index ledger_entries_of_a_source on ledger_entries (source_id);

-- As in 0004, with two things more: the share of an agent, and `only_what_is_owed`, with which a settlement is
-- refused when it is more than the agent owes.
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

-- A confirmed hand-over has exactly its entries, and another one has none. Looked at when a transaction ends, from
-- both sides, so that nobody can write the one without the other.
create function check_the_books_of(handover uuid) returns void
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
create function check_a_handovers_books() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_books_of(new.id);
  return null;
end
$$;
create constraint trigger cash_handovers_books after insert or update on cash_handovers
  deferrable initially deferred for each row execute function check_a_handovers_books();
create function check_an_entrys_handover() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.check_the_books_of(new.source_id);
  return null;
end
$$;
create constraint trigger ledger_entries_of_a_handover after insert on ledger_entries
  deferrable initially deferred for each row execute function check_an_entrys_handover();

-- What an agent owes now. Below zero it is ours to pay back.
create function owed_by(agent uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce((
    select b.amount from public.ledger_accounts a join public.ledger_balances b on b.account_id = a.id
    where a.kind = 'top_up_agent' and a.owner_id = agent
  ), 0)
$$;
-- When the oldest top-up was confirmed of which at least 10 SYP are still owed, the smallest note. A settlement
-- pays the oldest first, so what is owed now is the newest cash that the agent took (D-032).
create function owed_since(agent uuid) returns timestamptz
language sql stable set search_path = '' as $$
  select min(t.answered_at) from (
    select h.answered_at, coalesce(sum(h.amount - h.amount * h.share_rate / 1000) over (
        order by h.answered_at desc, h.id desc rows between unbounded preceding and 1 preceding
      ), 0) as newer
    from public.cash_handovers h
    where h.agent_id = agent and h.kind = 'top_up' and h.state = 'confirmed'
  ) t where public.owed_by(agent) - t.newer >= 1000
$$;

-- Who may, and the log ------------------------------------------------------------------------------------

alter table role_permissions drop constraint role_permissions_permission_check,
  add constraint role_permissions_permission_check check (
    permission in ('readRides', 'readCaptains', 'reviewCaptains', 'changePlaces', 'readMoney', 'changeMoney')
  );
-- No row, no switch: money can be given to the accountant alone.
alter table role_permissions add constraint money_for_accountants check (
  permission not in ('readMoney', 'changeMoney') or role = 'accountant'
);
insert into role_permissions (role, permission, is_on)
  values ('accountant', 'readMoney', true), ('accountant', 'changeMoney', true);
create or replace function check_who_reviews() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Two switches of one role, one after the other, or each would see the other as it was.
  perform pg_advisory_xact_lock(hashtextextended('permissions of ' || new.role, 0));
  if (select bool_or(is_on) filter (where permission = 'reviewCaptains')
        and not bool_or(is_on) filter (where permission = 'readCaptains')
      from public.role_permissions where role = new.role) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'Whoever reviews captains has to see them';
  end if;
  if (select bool_or(is_on) filter (where permission = 'changeMoney')
        and not bool_or(is_on) filter (where permission = 'readMoney')
      from public.role_permissions where role = new.role) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'Whoever changes money has to see it';
  end if;
  return null;
end
$$;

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
      else false
    end
  end
);

-- Without the clocks: when something happened is the time of the database.
grant
  select,
  insert (number, shop, address, opens_at, closes_at, closed_day, own_share, staff_id),
  update (number, shop, address, opens_at, closes_at, closed_day, own_share, staff_id, is_active, version)
  on agents to nawaina_server;
grant select, insert (agent_id, captain_id), delete on agent_lookups to nawaina_server;
grant
  select,
  insert (kind, captain_id, agent_id, amount, share_rate, written_by),
  update (state, answered_by)
  on cash_handovers to nawaina_server;
grant insert (agent_id) on phone_sessions to nawaina_server;
