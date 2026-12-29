-- S-016: the owner decides who of the team may do what, and the office makes a captain out of an applicant
-- (F037, F073, F082, CAP-1 to CAP-9). What must never happen, the database refuses by itself.

-- The team ------------------------------------------------------------------------------------------------

alter table staff
  -- Nothing, for somebody who works here.
  add column stopped_at timestamptz,
  add constraint staff_owner_is_never_stopped check (role <> 'owner' or stopped_at is null);

create function refuse_to_change_the_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'transition_refused' using errcode = 'NW001', detail = 'Nobody becomes the owner or stops being it';
end
$$;
create trigger staff_owner_is_fixed before update on staff for each row
  when ((old.role = 'owner') <> (new.role = 'owner')) execute function refuse_to_change_the_owner();

alter table staff_sessions drop constraint staff_sessions_ended_why_check;
alter table staff_sessions add constraint staff_sessions_ended_why_check
  check (ended_why in ('left', 'idle', 'reset', 'stopped'));

-- Whoever opens a session or makes a link holds the row of the person already, as stopping them does.
create function refuse_a_stopped_person() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select from public.staff where id = new.staff_id and stopped_at is not null) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This person was stopped';
  end if;
  return new;
end
$$;
create trigger staff_sessions_not_when_stopped before insert on staff_sessions
  for each row execute function refuse_a_stopped_person();
create trigger staff_links_not_when_stopped before insert on staff_links
  for each row execute function refuse_a_stopped_person();

-- A row for each permission that the owner may switch, for each role that is not theirs. Prices, borders,
-- settings, the log and the team are not in here and cannot come in: they belong to the owner alone.
create table role_permissions (
  role text not null check (role in ('support', 'phoneAgent', 'captainReviewer', 'accountant')),
  permission text not null check (permission in ('readRides', 'readCaptains', 'reviewCaptains', 'changePlaces')),
  is_on boolean not null,
  version integer not null default 1,
  primary key (role, permission)
);
insert into role_permissions (role, permission, is_on)
  select role, permission, role = any (allowed)
  from (values
    ('readRides', '{support,phoneAgent,accountant}'::text[]),
    ('readCaptains', '{support,captainReviewer,accountant}'),
    ('reviewCaptains', '{captainReviewer}'),
    ('changePlaces', '{}')
  ) as at_first (permission, allowed),
  unnest('{support,phoneAgent,captainReviewer,accountant}'::text[]) as role;

create function check_who_reviews() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Two switches of one role, one after the other, or each would see the other as it was.
  perform pg_advisory_xact_lock(hashtextextended('permissions of ' || new.role, 0));
  if (select bool_or(is_on) filter (where permission = 'reviewCaptains')
        and not bool_or(is_on) filter (where permission = 'readCaptains')
      from public.role_permissions where role = new.role) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'Whoever reviews captains has to see them';
  end if;
  return null;
end
$$;
create trigger role_permissions_review_needs_read after insert or update on role_permissions
  for each row execute function check_who_reviews();

-- Applications --------------------------------------------------------------------------------------------

-- Who asked for a code decides what it opens. One that proved a number in the office never opens the account
-- of the captain whom the application becomes.
alter table sign_in_codes add column purpose text not null default 'signIn' check (purpose in ('signIn', 'application'));

create function plate_key(plate text) returns text
language sql immutable parallel safe set search_path = ''
return upper(regexp_replace(translate(plate, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s\u00a0ـ-]', '', 'g'));

alter table captains
  -- What people say to each other: C-104.
  add column short_number bigint generated always as identity unique;
create index captains_by_car on captains (vehicle_type, plate_key(plate));

create table applications (
  id uuid primary key default uuidv7(),
  -- J-31
  short_number bigint generated always as identity unique,
  city text not null default 'azaz' check (city in ('azaz')),
  state text not null default 'draft' check (state in ('draft', 'sent', 'rejected', 'activated', 'erased')),
  phone text check (phone ~ '^\+[1-9]\d{6,14}$'),
  first_name text check (first_name ~ '\S'),
  last_name text check (last_name ~ '\S'),
  vehicle_type text check (vehicle_type in ('taxi', 'private')),
  model text check (model ~ '\S' and length(model) <= 40),
  colour text check (colour ~ '\S' and length(colour) <= 20),
  plate text check (plate ~ '\S' and length(plate) <= 20),
  is_own_car boolean,
  -- Nobody, when the person applied on their phone.
  opened_by uuid references staff,
  -- INV-11: the code that proved the number, to recognise the request when it arrives again.
  code_id uuid unique,
  sent_at timestamptz,
  interview_at timestamptz,
  interview_note text check (interview_note ~ '\S' and length(interview_note) <= 200),
  face_matched_by uuid references staff,
  face_matched_at timestamptz,
  car_checked_by uuid references staff,
  car_checked_at timestamptz,
  decided_by uuid references staff,
  decided_at timestamptz,
  -- Why it was rejected, as the person reads it.
  reason text check (reason ~ '\S' and length(reason) <= 300),
  captain_id uuid unique references captains,
  previous_id uuid references applications,
  -- Rises with everything that changes in it or in its papers.
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  changed_at timestamptz not null default clock_timestamp(),
  constraint applications_about check (
    case
      when state in ('sent', 'rejected') then
        num_nulls(phone, first_name, last_name, vehicle_type, model, colour, plate, is_own_car, sent_at) = 0
      when state = 'draft' then phone is not null
      -- Nothing of a person stays here. What a captain is called stands with the captain.
      else num_nonnulls(phone, first_name, last_name, vehicle_type, model, colour, plate, is_own_car,
        interview_note, reason) = 0
    end
  ),
  constraint applications_face check ((face_matched_by is null) = (face_matched_at is null)),
  constraint applications_car check ((car_checked_by is null) = (car_checked_at is null)),
  constraint applications_note check (interview_note is null or interview_at is not null),
  constraint applications_captain check ((captain_id is not null) = (state = 'activated')),
  constraint applications_rejected check (state <> 'rejected' or num_nulls(decided_by, decided_at, reason) = 0),
  constraint applications_activated check (state <> 'activated' or num_nulls(decided_by, decided_at) = 0)
);
create unique index applications_one_open_per_phone on applications (phone) where state in ('draft', 'sent');
create index applications_by_phone on applications (phone) where phone is not null;
create index applications_of_a_state on applications (state, changed_at);

-- Which papers a car and its driver need, in the order in which they are looked at (CAP-1, CAP-4, CAP-7).
create function papers_needed(vehicle_type text, is_own_car boolean) returns text[]
language sql immutable parallel safe set search_path = ''
return '{portrait,identityCard,drivingLicence,criminalRecord,carPapers,insurance,carPhotos}'::text[]
  || case when vehicle_type = 'private' then '{transportPermit}'::text[] else '{}' end
  || case when is_own_car then '{}'::text[] else '{ownerConsent,ownerIdentityCard}' end;

-- The only answer to "is this day on a paper still good": by Syrian days, both ends included.
create function is_paper_valid(kind text, printed date, moment timestamptz default clock_timestamp()) returns boolean
language sql stable set search_path = ''
return coalesce(
  case
    when kind = 'criminalRecord' then
      printed <= (moment at time zone 'Asia/Damascus')::date
      and printed + make_interval(months => (public.setting_at('criminalRecordMonths', moment))::text::integer)
        >= (moment at time zone 'Asia/Damascus')::date
    when kind in ('identityCard', 'drivingLicence', 'insurance', 'transportPermit') then
      printed >= (moment at time zone 'Asia/Damascus')::date
    else true
  end, false);

create table documents (
  id uuid primary key default uuidv7(),
  application_id uuid references applications,
  captain_id uuid references captains,
  kind text not null check (kind in (
    'portrait', 'criminalRecord', 'identityCard', 'drivingLicence', 'carPapers', 'carPhotos', 'insurance',
    'transportPermit', 'ownerConsent', 'ownerIdentityCard',
    -- These two only the staff photograph.
    'agreement', 'signedConsent'
  )),
  state text not null check (state in ('arriving', 'sent', 'accepted', 'sentBack', 'toBring')),
  reason text check (reason ~ '\S' and length(reason) <= 300),
  -- When it ends; of a criminal record, when it was issued.
  printed_date date,
  -- Somebody read a criminal record and gave it back, so there never was a picture.
  is_returned boolean not null default false,
  -- Nobody, when the person took the picture.
  photographed_by uuid references staff,
  decided_by uuid references staff,
  decided_at timestamptz,
  -- Rises with every new picture and every decision, so that nobody decides about what they have not seen.
  version integer not null default 1,
  changed_at timestamptz not null default clock_timestamp(),
  constraint documents_one_holder check (num_nonnulls(application_id, captain_id) = 1),
  constraint documents_accepted check (
    state <> 'accepted' or num_nulls(decided_by, decided_at) = 0 and (
      printed_date is not null
      or kind not in ('criminalRecord', 'identityCard', 'drivingLicence', 'insurance', 'transportPermit')
    )
  ),
  constraint documents_reason check ((reason is not null) = (state = 'sentBack')),
  constraint documents_to_bring check (state <> 'toBring' or kind = 'criminalRecord'),
  constraint documents_returned check (not is_returned or kind = 'criminalRecord' and state = 'accepted')
);
create unique index documents_one_accepted on documents (coalesce(application_id, captain_id), kind)
  where state = 'accepted';
create unique index documents_one_open on documents (coalesce(application_id, captain_id), kind)
  where state <> 'accepted';

create table document_pictures (
  document_id uuid not null references documents on delete cascade,
  part integer not null check (part between 1 and 4),
  -- Encrypted with a key that is not in the database, and bound to this row. At most 600 KB, and what the
  -- encryption adds.
  picture bytea not null check (octet_length(picture) <= 600 * 1024 + 28),
  primary key (document_id, part)
);

-- A consent belongs to a customer or to an application, and stays when the application is erased: it holds
-- no name (INV-12).
alter table consents
  alter column customer_id drop not null,
  add column application_id uuid references applications,
  add column which text not null default 'service' check (which in ('service', 'joining', 'criminalRecord')),
  add column how text not null default 'app' check (how in ('app', 'paper', 'office')),
  -- Who of the staff ticked it or photographed the paper.
  add column given_to uuid references staff,
  add constraint consents_one_person check (num_nonnulls(customer_id, application_id) = 1),
  add constraint consents_which check ((which = 'service') = (customer_id is not null)),
  add constraint consents_given_to check ((given_to is null) = (how = 'app'));
create index consents_of_an_application on consents (application_id) where application_id is not null;

-- INV-10, LAW-7: a criminal record is kept only with a written consent.
create function check_a_picture() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select from public.documents d where d.id = new.document_id and d.kind = 'criminalRecord' and not exists (
      select from public.consents c where c.application_id = d.application_id and c.which = 'criminalRecord'
    )
  ) then
    raise exception 'transition_refused' using errcode = 'NW001',
      detail = 'No picture of a criminal record without a consent';
  end if;
  return new;
end
$$;
create trigger document_pictures_need_a_consent before insert or update on document_pictures
  for each row execute function check_a_picture();

-- Nobody becomes a captain while one thing is missing (CAP-1, CAP-2, CAP-9).
create function check_an_application() returns trigger
language plpgsql set search_path = '' as $$
declare
  lacking text;
begin
  if tg_op = 'INSERT' then
    if new.state not in ('draft', 'sent') then
      raise exception 'transition_refused' using errcode = 'NW001', detail = 'An application begins as a draft or sent';
    end if;
    return new;
  end if;
  if new.state = old.state then return new; end if;
  if not (case old.state
    when 'draft' then new.state in ('sent', 'erased')
    when 'sent' then new.state in ('rejected', 'activated', 'erased')
    when 'rejected' then new.state = 'erased'
    else false
  end) then
    raise exception 'transition_refused' using errcode = 'NW001', detail = 'This application was decided';
  end if;
  if new.state = 'activated' then
    select string_agg(kind, ', ') into lacking
      from unnest(public.papers_needed(old.vehicle_type, old.is_own_car) || array['agreement']) as kind
      where not exists (
        select from public.documents d
        where d.application_id = old.id and d.kind = kind.kind and d.state = 'accepted'
          and public.is_paper_valid(d.kind, d.printed_date)
      );
    if lacking is not null or new.face_matched_at is null or new.car_checked_at is null then
      raise exception 'transition_refused' using errcode = 'NW001',
        detail = concat_ws(', ', 'Missing: ' || lacking, case when new.face_matched_at is null then 'face' end,
          case when new.car_checked_at is null then 'car' end);
    end if;
  end if;
  return new;
end
$$;
create trigger applications_go_their_way before insert or update on applications
  for each row execute function check_an_application();

-- The portrait of a new captain as the phone or the browser made it.
alter table photos drop constraint photos_picture_check;
alter table photos add constraint photos_picture_check check (
  octet_length(picture) between 13 and 200 * 1024
  and (substring(picture from 1 for 3) = '\xffd8ff'
    or substring(picture from 1 for 4) = 'RIFF' and substring(picture from 9 for 4) = 'WEBP')
);

-- One car, one captain at work (CAP-8) --------------------------------------------------------------------

alter table captain_work add column car_type text, add column car_plate text;
-- Of invented captains who share a plate, only the first one stays at work.
update captain_work w set at_work_since = null, asked_at = null, missed = 0
  from (
    select w.captain_id, row_number() over (
      partition by c.vehicle_type, plate_key(c.plate) order by w.at_work_since, w.captain_id
    ) as place
    from captain_work w join captains c on c.id = w.captain_id where w.at_work_since is not null
  ) as turns
  where turns.captain_id = w.captain_id and turns.place > 1;
update captain_work w set car_type = c.vehicle_type, car_plate = plate_key(c.plate)
  from captains c where c.id = w.captain_id and w.at_work_since is not null;
alter table captain_work
  add constraint captain_work_car check (num_nonnulls(car_type, car_plate) = case when at_work_since is null then 0 else 2 end);
create unique index captain_work_one_per_car on captain_work (car_type, car_plate) where at_work_since is not null;

-- Whoever begins to work, by whichever way, takes the car with them, and leaves it with the work.
create function take_the_car() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.at_work_since is null then
    new.car_type := null;
    new.car_plate := null;
  elsif tg_op = 'INSERT' or old.at_work_since is null then
    select vehicle_type, public.plate_key(plate) into new.car_type, new.car_plate
      from public.captains where id = new.captain_id;
  end if;
  return new;
end
$$;
create trigger captain_work_takes_the_car before insert or update on captain_work
  for each row execute function take_the_car();

-- Settings and log ----------------------------------------------------------------------------------------

alter table setting_changes add constraint setting_changes_of_the_captains check (
  case name
    when 'criminalRecordMonths' then is_whole_between(value, 1, 12)
    when 'rejectedKeptDays' then is_whole_between(value, 1, 90)
    when 'draftKeptDays' then is_whole_between(value, 1, 90)
    when 'sentKeptDays' then is_whole_between(value, 30, 365)
    when 'officeAddress' then value = 'null'
      or coalesce(jsonb_typeof(value) = 'string' and value #>> '{}' ~ '\S' and length(value #>> '{}') <= 80, false)
    else true
  end
);
insert into setting_changes (name, value, effective_at, reason) values
  ('criminalRecordMonths', '3', '-infinity', 'Starting value: 3 months (CAP-1)'),
  ('rejectedKeptDays', '30', '-infinity', 'Starting value: 30 days (D-065)'),
  ('draftKeptDays', '30', '-infinity', 'Starting value: 30 days (D-065)'),
  ('sentKeptDays', '90', '-infinity', 'Starting value: 90 days (D-065)'),
  ('officeAddress', 'null', '-infinity', 'Starting value: none');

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
        'interview_set'
      ) then kind = 'people' and staff_id is not null and subject is not null
      -- What was opened or decided, or whether a tick was set or taken away.
      when action in (
        'document_opened', 'document_photographed', 'document_accepted', 'document_sent_back', 'face_matched',
        'car_checked'
      ) then kind = 'people' and staff_id is not null and subject is not null and new is not null
      else false
    end
  end
);

-- Without the clocks and the numbers: when something happened is the time of the database.
grant update (role, stopped_at) on staff to nawaina_server;
-- The token of a link is calculated from its ID.
grant insert (id) on staff_links to nawaina_server;
grant select, update (is_on, version) on role_permissions to nawaina_server;
grant
  select,
  insert (
    state, phone, first_name, last_name, vehicle_type, model, colour, plate, is_own_car, opened_by, code_id, sent_at,
    previous_id
  ),
  update (
    state, phone, first_name, last_name, vehicle_type, model, colour, plate, is_own_car, opened_by, code_id, sent_at,
    interview_at, interview_note, face_matched_by, face_matched_at, car_checked_by, car_checked_at, decided_by,
    decided_at, reason, captain_id, previous_id, version, changed_at
  )
  on applications to nawaina_server;
grant
  select,
  insert (application_id, kind, state, reason, printed_date, is_returned, photographed_by, decided_by, decided_at),
  update (
    application_id, captain_id, state, reason, printed_date, is_returned, photographed_by, decided_by, decided_at,
    version, changed_at
  ),
  delete
  on documents to nawaina_server;
grant select, insert, update (picture), delete on document_pictures to nawaina_server;
grant insert (application_id, which, how, given_to) on consents to nawaina_server;
grant insert (purpose) on sign_in_codes to nawaina_server;
