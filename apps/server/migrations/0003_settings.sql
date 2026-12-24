-- Every number the owner may change, with its history (MON-5). A change is a new row; nobody edits one.
create table setting_changes (
  number bigint generated always as identity primary key,
  name text not null,
  value jsonb not null,
  -- Both the same moment when a change takes effect now.
  saved_at timestamptz not null default statement_timestamp(),
  effective_at timestamptz not null default statement_timestamp(),
  -- Nobody, for the starting value that a migration brings. It has always been in effect.
  made_by uuid,
  reason text not null check (reason ~ '\S'),
  constraint setting_changes_not_in_the_past check (effective_at >= saved_at or effective_at = '-infinity'),
  constraint setting_changes_made_by check ((made_by is null) = (effective_at = '-infinity')),
  constraint setting_changes_manual_entry_limit check (
    name <> 'manualEntryLimit' or (jsonb_typeof(value) = 'number' and value::text ~ '^\d{1,15}$')
  )
);
-- One starting value each, so that the past cannot be changed through a second one.
create unique index setting_changes_starting_value on setting_changes (name) where effective_at = '-infinity';
create index setting_changes_in_effect on setting_changes (name, effective_at desc, number desc);

-- The only definition of "the value in effect", for the server and for the functions of the database.
create function setting_at(setting text, moment timestamptz default clock_timestamp()) returns jsonb
language sql stable set search_path = ''
return (
  select value from public.setting_changes
  where name = setting and effective_at <= moment
  order by effective_at desc, number desc
  limit 1
);

insert into setting_changes (name, value, effective_at, reason)
values ('manualEntryLimit', '20000', '-infinity', 'Starting value: 200 SYP (MON-15)');

-- Without saved_at and number: when a change was saved is the clock of the database.
grant select, insert (name, value, effective_at, made_by, reason) on setting_changes to nawaina_server;
