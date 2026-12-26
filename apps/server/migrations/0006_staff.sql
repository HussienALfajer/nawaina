-- Who works for Nawaina, how they enter the panel, and the log of what they do (D-049, INV-9).
create table staff (
  id uuid primary key default uuidv7(),
  email text not null check (email ~ '^\S+@\S+$'),
  name text not null check (name ~ '\S'),
  role text not null check (role in ('owner', 'support', 'phoneAgent', 'captainReviewer', 'accountant')),
  -- Argon2id. Empty until the link was used, and again after a reset.
  password_hash text,
  -- Encrypted with a key that is not in the database.
  totp_secret bytea,
  -- A changing code of this step of 30 seconds, or of one before it, is not taken again.
  totp_last_step bigint not null default 0,
  -- Made by `pnpm start` for a developer. A server that people use does not let them in.
  invented boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  constraint staff_open check ((password_hash is null) = (totp_secret is null))
);
create unique index staff_email on staff (lower(email));

create table staff_links (
  id uuid primary key default uuidv7(),
  staff_id uuid not null references staff,
  token_hash bytea not null unique,
  -- What the page shows for the phone. It moves to the person when the link is used.
  totp_secret bytea,
  expires_at timestamptz not null default clock_timestamp() + interval '24 hours',
  used_at timestamptz,
  -- INV-11: the request that used it, to recognise it when it arrives again.
  used_key uuid,
  constraint staff_links_used
    check ((used_at is null) = (used_key is null) and (used_at is null) = (totp_secret is not null))
);
-- Of two links only the newest one works, so there is never a second one.
create unique index staff_links_one_open on staff_links (staff_id) where used_at is null;

create table staff_paper_codes (
  staff_id uuid not null references staff,
  code_hash bytea not null,
  used_at timestamptz,
  primary key (staff_id, code_hash)
);

create table staff_sessions (
  id uuid primary key default uuidv7(),
  staff_id uuid not null references staff,
  token_hash bytea not null unique,
  -- INV-11: the request that opened it, and the code it brought.
  idempotency_key uuid not null,
  step bigint,
  paper_code_hash bytea,
  created_at timestamptz not null default clock_timestamp(),
  last_used_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  ended_why text check (ended_why in ('left', 'idle', 'reset')),
  constraint staff_sessions_one_code check ((step is null) <> (paper_code_hash is null)),
  constraint staff_sessions_ended check ((ended_at is null) = (ended_why is null)),
  unique (staff_id, idempotency_key)
);

-- Tries for an e-mail, whether somebody has it or not. Only a keyed hash of what was typed.
create table staff_tries (
  email_hash bytea primary key,
  tries integer not null check (tries >= 1),
  last_key uuid not null,
  -- Whether that request has been answered with a refusal.
  refused boolean not null default false,
  last_at timestamptz not null default clock_timestamp()
);
create index staff_tries_old on staff_tries (last_at);

create table audit_log (
  id bigint generated always as identity primary key,
  happened_at timestamptz not null default clock_timestamp(),
  -- Nobody, for whoever works on the server itself.
  staff_id uuid references staff,
  channel text not null check (channel in ('panel', 'command')),
  kind text not null,
  action text not null,
  -- The permission, the person or the setting. Never a phone number or an e-mail.
  subject text,
  old jsonb,
  new jsonb,
  reason text,
  constraint audit_log_who check (staff_id is not null or channel = 'command'),
  constraint audit_log_what check (
    case action
      when 'signed_in' then kind = 'access' and staff_id is not null
      when 'signed_out' then kind = 'access' and staff_id is not null
      when 'link_made' then kind = 'access' and subject is not null
      when 'refused' then kind = 'access' and staff_id is not null and subject is not null
      when 'setting_changed' then kind = 'settings' and staff_id is not null and subject is not null
        and old is not null and new is not null and coalesce(reason ~ '\S', false)
      else false
    end
  )
);
create index audit_log_by_person on audit_log (staff_id, id desc);
create index audit_log_by_kind on audit_log (kind, id desc);

-- INV-9. The rights below already refuse the server. This also stops the hand of the owner of the
-- tables, who would have to take the trigger away first.
create function refuse_to_change_the_log() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'A line of the log is never changed or deleted' using errcode = 'insufficient_privilege';
end
$$;
create trigger audit_log_is_fixed before update or delete or truncate on audit_log
  for each statement execute function refuse_to_change_the_log();

alter table setting_changes
  add constraint setting_changes_staff_tries check (
    name <> 'staffTries' or (jsonb_typeof(value) = 'number' and value::text ~ '^([3-9]|10)$')
  ),
  add constraint setting_changes_staff_wait_minutes check (
    name <> 'staffWaitMinutes' or case
      when jsonb_typeof(value) = 'number' and value::text ~ '^\d{1,4}$' then value::text::integer between 5 and 1440
      else false
    end
  ),
  add constraint setting_changes_staff_idle_hours check (
    name <> 'staffIdleHours' or case
      when jsonb_typeof(value) = 'number' and value::text ~ '^\d{1,2}$' then value::text::integer between 1 and 72
      else false
    end
  );
insert into setting_changes (name, value, effective_at, reason) values
  ('staffTries', '5', '-infinity', 'Starting value: 5 wrong tries (D-049)'),
  ('staffWaitMinutes', '15', '-infinity', 'Starting value: 15 minutes (D-049)'),
  ('staffIdleHours', '12', '-infinity', 'Starting value: 12 hours (D-049)');

-- Without the clocks: when something happened is the time of the database.
grant select, insert (email, name, role, invented), update (password_hash, totp_secret, totp_last_step)
  on staff to nawaina_server;
grant select, insert (staff_id, token_hash, totp_secret), update (used_at, used_key, totp_secret), delete
  on staff_links to nawaina_server;
grant select, insert (staff_id, code_hash), update (used_at), delete on staff_paper_codes to nawaina_server;
grant
  select,
  insert (id, staff_id, token_hash, idempotency_key, step, paper_code_hash),
  update (last_used_at, ended_at, ended_why)
  on staff_sessions to nawaina_server;
grant select, insert, update, delete on staff_tries to nawaina_server;
grant select, insert (staff_id, channel, kind, action, subject, old, new, reason) on audit_log to nawaina_server;
