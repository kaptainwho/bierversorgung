-- Bierversorgung: Tabellen, Zugriffsregeln und Schreibfunktionen
create extension if not exists pgcrypto with schema extensions;

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  kat text not null default '' check (length(kat) <= 60),
  freisitz text not null default '' check (freisitz in ('', 'ja', 'nein')),
  created_at timestamptz not null default now()
);
create unique index restaurants_name_uniq on public.restaurants (lower(trim(name)));

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  rater text not null default 'anonym' check (length(rater) <= 60),
  essen numeric not null check (essen between 1 and 5),
  trinken numeric not null check (trinken between 1 and 5),
  service numeric not null check (service between 1 and 5),
  preis numeric not null check (preis between 1 and 5),
  location numeric not null check (location between 1 and 5),
  lage numeric not null check (lage between 1 and 5),
  vegan numeric not null check (vegan between 1 and 5),
  created_at timestamptz not null default now()
);
create index ratings_restaurant_idx on public.ratings (restaurant_id);

-- Gruppencode (nur als Hash, für niemanden direkt lesbar)
create table public.app_secret (
  id int primary key default 1 check (id = 1),
  code_hash text not null
);

alter table public.restaurants enable row level security;
alter table public.ratings enable row level security;
alter table public.app_secret enable row level security;

-- Lesen darf jeder, Schreiben nur über die Funktionen unten
create policy "Restaurants lesen" on public.restaurants for select to anon, authenticated using (true);
create policy "Bewertungen lesen" on public.ratings for select to anon, authenticated using (true);
revoke all on public.app_secret from anon, authenticated;
revoke insert, update, delete on public.restaurants, public.ratings from anon, authenticated;

create or replace function public.check_code(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_secret s where s.code_hash = extensions.crypt(p_code, s.code_hash));
$$;

create or replace function public.add_restaurant(p_code text, p_name text, p_kat text default '', p_freisitz text default '')
returns public.restaurants language plpgsql security definer set search_path = '' as $$
declare r public.restaurants;
begin
  if not public.check_code(p_code) then raise exception 'Falscher Gruppencode' using errcode = '28000'; end if;
  insert into public.restaurants (name, kat, freisitz)
  values (trim(p_name), coalesce(trim(p_kat), ''), coalesce(p_freisitz, ''))
  returning * into r;
  return r;
end $$;

create or replace function public.add_rating(p_code text, p_restaurant_id uuid, p_rater text,
  p_essen numeric, p_trinken numeric, p_service numeric, p_preis numeric,
  p_location numeric, p_lage numeric, p_vegan numeric, p_freisitz text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.check_code(p_code) then raise exception 'Falscher Gruppencode' using errcode = '28000'; end if;
  insert into public.ratings (restaurant_id, rater, essen, trinken, service, preis, location, lage, vegan)
  values (p_restaurant_id, coalesce(nullif(trim(p_rater), ''), 'anonym'), p_essen, p_trinken, p_service, p_preis, p_location, p_lage, p_vegan);
  if p_freisitz in ('ja', 'nein') then
    update public.restaurants set freisitz = p_freisitz where id = p_restaurant_id;
  end if;
end $$;

create or replace function public.delete_restaurant(p_code text, p_restaurant_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.check_code(p_code) then raise exception 'Falscher Gruppencode' using errcode = '28000'; end if;
  delete from public.restaurants where id = p_restaurant_id;
end $$;

revoke execute on function public.check_code(text), public.add_restaurant(text, text, text, text),
  public.add_rating(text, uuid, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, text),
  public.delete_restaurant(text, uuid) from public;
grant execute on function public.check_code(text), public.add_restaurant(text, text, text, text),
  public.add_rating(text, uuid, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, text),
  public.delete_restaurant(text, uuid) to anon, authenticated;
