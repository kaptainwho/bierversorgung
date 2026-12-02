-- Erst ausführen, wenn die neue Seite (mit add_rating_v2) auf GitHub Pages live ist:
-- entfernt die alte Spalte "vegan" und die alte Funktion add_rating.
drop function if exists public.add_rating(text, uuid, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, text);
alter table public.ratings drop column if exists vegan;
