-- What a customer changes about themselves and keeps for the next order (F001, F002, S-013).
create table customer_photos (
  customer_id uuid primary key references customers,
  -- Changes with every photo, so that a phone knows whether it has this one.
  version uuid not null default uuidv7(),
  -- WebP or JPEG. The app makes it small enough for a slow connection.
  picture bytea not null check (
    octet_length(picture) between 13 and 64 * 1024
    and (substring(picture from 1 for 3) = '\xffd8ff'
      or substring(picture from 1 for 4) = 'RIFF' and substring(picture from 9 for 4) = 'WEBP')
  )
);

create table saved_places (
  id uuid primary key default uuidv7(),
  customer_id uuid not null references customers,
  kind text not null check (kind in ('home', 'work', 'other')),
  -- What the customer calls it. Home and work have their word already.
  name text check (name ~ '\S' and length(name) <= 40),
  place geography(point, 4326) not null,
  -- The landmark or street beside it.
  place_name text check (place_name ~ '\S' and length(place_name) <= 80),
  constraint saved_places_name check ((name is not null) = (kind = 'other'))
);
create unique index saved_places_one_home_one_work on saved_places (customer_id, kind) where kind <> 'other';
create index saved_places_of_a_customer on saved_places (customer_id);

-- The way of the captain to the customer, for the map of the customer.
alter table rides add column arrival_line geography(linestring, 4326);

create or replace function tell_about_a_ride() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- What a captain does not have to hear about their own phone.
  own constant text[] := '{version,arrival_seconds,arrival_asked_at,arrival_line,next_step_at}';
begin
  if tg_op = 'UPDATE' and new.version = old.version then return null; end if;
  perform pg_notify('live', new.customer_id::text);
  if tg_op = 'UPDATE' and to_jsonb(new) - own is distinct from to_jsonb(old) - own then
    perform pg_notify('live', captain::text)
      from (select new.captain_id union select old.captain_id) as both_captains (captain)
      where captain is not null;
  end if;
  return null;
end
$$;

grant update (number, first_name, last_name, gender, birth_date) on customers to nawaina_server;
grant select, insert (customer_id, picture), update (version, picture), delete on customer_photos to nawaina_server;
grant select, insert (customer_id, kind, name, place, place_name), delete on saved_places to nawaina_server;
grant update (arrival_line) on rides to nawaina_server;
