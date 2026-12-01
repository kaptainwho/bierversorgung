# Bierversorgung Regensburg

Web-App zum gemeinsamen Bewerten von Restaurants in der Regensburger Altstadt.
Sie zeigt die Top 3 und Flop 3 und hat ein Eingabefeld für neue Restaurants,
ein Bewertungsfeld und eine Löschfunktion.

- **Frontend:** reine HTML/CSS/JS-Dateien (`index.html`, `style.css`, `app.js`, `config.js`), ohne Build-Schritt. Gehostet über GitHub Pages.
- **Daten:** Supabase-Projekt `bierversorgung` (Region Frankfurt).

## Bewertungsschema

Wie in `Bierversorgung.xlsx`:

| Kriterium | Gewicht |
|---|---|
| Essen | 1,3 |
| Trinken | 1,2 |
| Service | 1,2 |
| Preis | 1,2 |
| Location | 1,0 |
| Lage | 0,5 |
| Vegan-Angebot | 0,8 |
| Freisitz (ja = 5, sonst 3) | 0,8 |

Punkte = Summe ÷ 8 (maximal 5). Bei mehreren Bewertungen wird pro Kriterium der Durchschnitt genommen.

## Zugriff

- **Lesen:** jeder, der die Seite öffnet.
- **Eintragen, Bewerten, Löschen:** nur mit dem Gruppencode. Die App prüft ihn über Datenbankfunktionen (`add_restaurant`, `add_rating`, `delete_restaurant`). In der Datenbank liegt der Code nur als Hash.
- Der Publishable Key in `config.js` ist öffentlich und darf im Repo stehen.

### Gruppencode ändern

Im Supabase-Dashboard unter **SQL Editor** ausführen und `NEUER-CODE` ersetzen:

```sql
update public.app_secret
set code_hash = extensions.crypt('NEUER-CODE', extensions.gen_salt('bf'))
where id = 1;
```

## Lokal starten

```bash
python3 -m http.server 8765
```

Dann http://localhost:8765 öffnen.

## Datenbank neu aufsetzen

`supabase/01_schema.sql` und danach `supabase/02_seed.sql` im SQL Editor eines neuen Supabase-Projekts ausführen. Anschließend den Gruppencode wie oben setzen und URL und Key in `config.js` eintragen.
