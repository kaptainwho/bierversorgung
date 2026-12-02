-- Änderung Dezember 2026:
-- * "Vegan-Angebot" entfällt aus der Punktewertung. Neu ist "Veggie-friendly":
--   wird erfasst und angezeigt, zählt aber nicht zu den Punkten.
--   Die bisherigen Vegan-Werte werden als Veggie-Werte übernommen.
-- * Alle bis jetzt gespeicherten Bewertungen werden als Altbewertungen markiert.
--   Ihr Durchschnitt zählt bei neuen Bewertungen nur noch mit Faktor 0,5.
-- Die alte Spalte "vegan" und die alte Funktion add_rating bleiben vorerst,
-- damit die bisherige Seite bis zum Update weiterläuft (Aufräumen: 04_aufraeumen.sql).

alter table public.ratings add column veggie numeric check (veggie between 1 and 5);
update public.ratings set veggie = vegan;
alter table public.ratings alter column vegan drop not null;
alter table public.ratings add column legacy boolean not null default false;
update public.ratings set legacy = true;

create function public.add_rating_v2(p_code text, p_restaurant_id uuid, p_rater text,
  p_essen numeric, p_trinken numeric, p_service numeric, p_preis numeric,
  p_location numeric, p_lage numeric, p_veggie numeric, p_freisitz text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.check_code(p_code) then raise exception 'Falscher Gruppencode' using errcode = '28000'; end if;
  insert into public.ratings (restaurant_id, rater, essen, trinken, service, preis, location, lage, veggie)
  values (p_restaurant_id, coalesce(nullif(trim(p_rater), ''), 'anonym'), p_essen, p_trinken, p_service, p_preis, p_location, p_lage, p_veggie);
  if p_freisitz in ('ja', 'nein') then
    update public.restaurants set freisitz = p_freisitz where id = p_restaurant_id;
  end if;
end $$;

revoke execute on function public.add_rating_v2(text, uuid, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, text) from public;
grant execute on function public.add_rating_v2(text, uuid, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, text) to anon, authenticated;
