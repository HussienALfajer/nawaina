-- S-017: an applicant follows their application on the phone, and is a captain the moment they are activated.

alter table phone_sessions
  add column application_id uuid references applications,
  drop constraint phone_sessions_one_person,
  add constraint phone_sessions_one_person check (num_nonnulls(customer_id, captain_id, application_id) = 1),
  drop constraint phone_sessions_ended_why_check,
  -- 'over': the application of this session was withdrawn or erased.
  add constraint phone_sessions_ended_why_check check (ended_why in ('other_phone', 'left', 'over'));
create unique index phone_sessions_one_per_application on phone_sessions (application_id) where ended_at is null;
create index phone_sessions_of_an_application on phone_sessions (application_id) where application_id is not null;

create or replace function tell_about_a_session() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('live', coalesce(new.customer_id, new.captain_id, new.application_id)::text);
  return null;
end
$$;

-- An open session goes from one application to the next, and from an application to the captain that it
-- becomes. It never goes back, and never to a customer.
create function check_whose_session() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.application_id is null or old.ended_at is not null then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This session belongs to somebody else';
  end if;
  return new;
end
$$;
create trigger phone_sessions_stay_with_their_person before update on phone_sessions for each row
  when ((old.captain_id, old.application_id, old.customer_id)
    is distinct from (new.captain_id, new.application_id, new.customer_id))
  execute function check_whose_session();

-- LAW-7: a consent can be taken back. Nothing here is ever changed, so taking it back is a line of its own, and the
-- last line counts: for the phone, for the office and for the database.
alter table consents
  add column is_given boolean not null default true,
  add constraint consents_taken_back check (is_given or which = 'criminalRecord');
create function has_record_consent(application uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select c.is_given from public.consents c
    where c.application_id = application and c.which = 'criminalRecord'
    order by c.id desc limit 1
  ), false)
$$;
create or replace function check_a_picture() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select from public.documents d where d.id = new.document_id and d.kind = 'criminalRecord'
      and not public.has_record_consent(d.application_id)
  ) then
    raise exception 'transition_refused' using errcode = 'NW001',
      detail = 'No picture of a criminal record without a consent';
  end if;
  return new;
end
$$;

alter table setting_changes drop constraint setting_changes_of_the_captains, add constraint setting_changes_of_the_captains check (
  case name
    when 'criminalRecordMonths' then is_whole_between(value, 1, 12)
    when 'rejectedKeptDays' then is_whole_between(value, 1, 90)
    when 'draftKeptDays' then is_whole_between(value, 1, 90)
    when 'sentKeptDays' then is_whole_between(value, 30, 365)
    when 'officeAddress' then value = 'null'
      or coalesce(jsonb_typeof(value) = 'string' and value #>> '{}' ~ '\S' and length(value #>> '{}') <= 80, false)
    when 'officeHours' then value = 'null'
      or coalesce(jsonb_typeof(value) = 'string' and value #>> '{}' ~ '\S' and length(value #>> '{}') <= 80, false)
    when 'joiningOpen' then jsonb_typeof(value) = 'boolean'
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('joiningOpen', 'false', '-infinity', 'Starting value: closed, until the owner opens it (spec of M1.2)'),
  ('officeHours', 'null', '-infinity', 'Starting value: none');

grant insert (application_id), update (application_id, captain_id) on phone_sessions to nawaina_server;
grant insert (is_given) on consents to nawaina_server;
