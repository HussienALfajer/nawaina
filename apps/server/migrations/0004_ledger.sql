-- The ledger (ADR-0003). An amount on a line is minor units: above zero a debit, below zero a credit.
create table ledger_accounts (
  id uuid primary key default uuidv7(),
  kind text not null,
  -- The captain, agent or company. Never a name (Q-19).
  owner_id uuid,
  currency text not null default 'SYP' check (currency = 'SYP'),
  constraint ledger_accounts_kind_and_owner check (
    case
      when kind in ('captain_balance', 'top_up_agent', 'company_receivable') then owner_id is not null
      when kind in ('commission_earned', 'cash_received', 'support_cost') then owner_id is null
      else false
    end
  ),
  unique nulls not distinct (kind, owner_id)
);
insert into ledger_accounts (kind) values ('commission_earned'), ('cash_received'), ('support_cost');

create table ledger_entries (
  id uuid primary key default uuidv7(),
  number bigint not null generated always as identity unique,
  -- MON-13: the request, and which of its entries this is.
  idempotency_key uuid not null,
  position integer not null check (position >= 1),
  kind text not null check (kind in ('top_up', 'commission', 'settlement', 'manual_adjustment', 'reversal')),
  source_type text not null
    check (source_type in ('ride', 'seat_booking', 'top_up', 'settlement', 'support_case')),
  source_id uuid not null,
  maker_type text not null check (maker_type in ('system', 'support', 'top_up_agent')),
  maker_id uuid,
  approver_id uuid,
  reason text,
  -- MON-5: the rate, the base amount and whatever else produced the number.
  used_values jsonb not null check (jsonb_typeof(used_values) = 'object'),
  -- MON-12: an entry is taken back at most once.
  reverses_entry_id uuid unique references ledger_entries,
  occurred_at timestamptz not null,
  posted_at timestamptz not null,
  unique (idempotency_key, position),
  constraint ledger_entries_reversal check ((kind = 'reversal') = (reverses_entry_id is not null)),
  constraint ledger_entries_reason
    check (kind not in ('reversal', 'manual_adjustment') or coalesce(reason ~ '\S', false)),
  constraint ledger_entries_maker check ((maker_type = 'system') = (maker_id is null)),
  constraint ledger_entries_who_makes_what check (
    case kind
      when 'commission' then maker_type = 'system'
      when 'manual_adjustment' then maker_type = 'support'
      when 'top_up' then maker_type = 'top_up_agent'
      else maker_type <> 'top_up_agent'
    end
  ),
  constraint ledger_entries_approver
    check (approver_id is null or (maker_type = 'support' and approver_id <> maker_id))
);
-- What one person posted by hand today (MON-15).
create index ledger_entries_by_hand on ledger_entries (maker_id, posted_at)
  where kind in ('manual_adjustment', 'reversal') and maker_type = 'support' and approver_id is null;

create table ledger_lines (
  number bigint generated always as identity primary key,
  entry_id uuid not null references ledger_entries,
  account_id uuid not null references ledger_accounts,
  amount bigint not null check (amount <> 0),
  unique (entry_id, account_id)
);
create index ledger_lines_statement on ledger_lines (account_id, number);

-- Only for accounts that belong to somebody. Nawaina's own are added up when asked: every ride posts
-- to them and would wait for every other ride.
create table ledger_balances (
  account_id uuid primary key references ledger_accounts,
  amount bigint not null default 0
);

create table ledger_checks (
  number bigint generated always as identity primary key,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  accounts bigint not null,
  entries bigint not null,
  differences jsonb not null check (jsonb_typeof(differences) = 'array')
);

/*
  The only way into the ledger. Posts a whole entry and returns its ID; the ID of the first one when
  the request is repeated. `entry` has the names of the columns, and `lines` with kind, owner_id,
  amount and currency. A reversal has no lines: they follow from the entry that it takes back.

  A refusal has the SQLSTATE NW001 and a code of the API as its message.

  It runs with the rights of the owner. PostgreSQL looks for types among the temporary ones of the caller
  first, even with an empty search_path, and a type can run code. So pg_temp is named, as the last one.
*/
create function post_ledger_entry(entry jsonb) returns uuid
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
  new_id uuid;
begin
  -- A misspelt name must not pass as a value that is missing.
  if exists (
    select from jsonb_object_keys(entry) as field where field <> all (array[
      'idempotency_key', 'position', 'kind', 'source_type', 'source_id', 'maker_type', 'maker_id',
      'approver_id', 'reason', 'used_values', 'reverses_entry_id', 'occurred_at', 'lines'])
  ) then
    raise exception using errcode = 'NW001', message = 'validation_failed', detail = 'Unknown field';
  end if;
  wanted := jsonb_populate_record(null::public.ledger_entries, entry - 'lines');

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
        when 'manual_adjustment' then a.owner_id is not null or a.kind = 'support_cost'
        else true
      end
    ) then
      raise exception using errcode = 'NW001', message = 'validation_failed',
        detail = 'This kind of entry does not touch such an account';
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

-- PostgreSQL lets everybody execute a new function, and this one runs with the rights of the owner.
revoke all on function post_ledger_entry(jsonb) from public;
grant execute on function post_ledger_entry(jsonb) to nawaina_server;
grant select on ledger_accounts, ledger_entries, ledger_lines, ledger_balances, ledger_checks to nawaina_server;
grant insert (started_at, ended_at, accounts, entries, differences) on ledger_checks to nawaina_server;
