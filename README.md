# Bierversorgung Regensburg

Web-App zum gemeinsamen Bewerten von Restaurants in der Regensburger Altstadt.
Sie zeigt die Top 3 und Flop 3 und hat ein Eingabefeld für neue Restaurants,
ein Bewertungsfeld und eine Löschfunktion.

- **Frontend:** reine HTML/CSS/JS-Dateien (`index.html`, `style.css`, `app.js`, `config.js`), ohne Build-Schritt. Gehostet über GitHub Pages.
- **Daten:** Supabase-Projekt `bierversorgung` (Region Frankfurt).

## Bewertungsschema

| Kriterium | Gewicht |
|---|---|
| Essen | 1,3 |
| Trinken | 1,2 |
| Service | 1,2 |
| Preis | 1,2 |
| Location | 1,0 |
| Lage | 0,5 |
| Freisitz (ja = 5, sonst 3) | 0,8 |

Punkte = Summe ÷ 7,2 (maximal 5).

- **Veggie-friendly** wird mitbewertet und in der Liste als eigene Spalte angezeigt, zählt aber nicht zu den Punkten. Es ersetzt das frühere Kriterium „Vegan-Angebot“, dessen Werte übernommen wurden.
- **Altbewertungen:** Alle Bewertungen von vor Dezember 2026 (`legacy = true`) bilden pro Restaurant einen Block. Sobald neue Bewertungen dazukommen, zählt der Durchschnitt dieses Blocks nur mit Faktor 0,5, jede neue Bewertung mit Faktor 1. Beispiel: alter Schnitt 4,0, eine neue Bewertung 3,0 → (0,5 × 4,0 + 3,0) ÷ 1,5 = 3,33.
- Mehrere neue Bewertungen werden pro Kriterium gemittelt.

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

## Supabase wachhalten

Supabase pausiert kostenlose Projekte nach etwa einer Woche mit zu wenig Aktivität. Der Workflow `.github/workflows/supabase-wachhalten.yml` fragt deshalb viermal täglich die Datenbank ab (nur lesend, über `scripts/wachhalten.sh`). Eine Garantie gegen das Pausieren ist das nicht.

- **Von Hand starten:** auf GitHub unter **Actions → Supabase wachhalten → Run workflow**.
- **60-Tage-Grenze:** GitHub schaltet Zeitpläne in öffentlichen Repos ab, wenn 60 Tage lang nichts im Repo passiert. Dann auf derselben Seite **Enable workflow** anklicken.
- **Roter Lauf:** Die Datenbank hat nicht geantwortet. Im Supabase-Dashboard nachsehen, ob das Projekt pausiert ist, und es dort wieder starten.

## Lokal starten

```bash
python3 -m http.server 8765
```

Dann http://localhost:8765 öffnen.

## Datenbank neu aufsetzen

`supabase/01_schema.sql` und danach `supabase/02_seed.sql` im SQL Editor eines neuen Supabase-Projekts ausführen. Anschließend den Gruppencode wie oben setzen und URL und Key in `config.js` eintragen.
