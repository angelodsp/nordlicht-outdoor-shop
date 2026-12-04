# Tracking mit Einwilligung · Anleitung

Für den Kurs: So baust du in den Nordlicht-Shop eine Statistik ein, die nur mit Einwilligung zählt. Jede Etappe hat Schritte und einen Abschnitt „Worauf achten“.

**Ausgangslage:** Login, Registrierung, Mein Konto und die Verwaltung für den Admin laufen und sind getestet. In Supabase gibt es `products`, `profiles`, `orders` und `order_items` mit Zeilenschutz, ein Konto ist Admin.

**Die Etappen:**
1. Plan und Datenbank: erst denken, dann bauen
2. Banner und Tracking: zählen nach dem Ja
3. Statistik: Zahlen für den Admin
4. Testen: auch wie ein Angreifer

---

## Etappe 1 · Plan und Datenbank

### Schritt 1: Den Plan schreiben (`implementierungsplan.md`)

Bevor du eine Zeile Code schreibst, klärst du im Plan:

| Abschnitt | Leitfrage |
|---|---|
| Ziele und Fragen | Was will der Shop wissen? Was will er ausdrücklich **nicht** wissen? |
| Kennzahlen | Mit welcher Formel wird gerechnet? Was ist die Basis jeder Quote? |
| Messplan | Welches Ereignis, wann ausgelöst, mit welchen Details, für welche Frage? |
| Einwilligung | Was passiert vor dem Ja, nach dem Ja, beim Widerruf? |
| Datenfluss | Welcher Weg führt vom Browser zur Datenbank und wieder zum Admin? |
| Rollen | Wer darf eintragen, lesen, löschen? |
| Umsetzung und Tests | Welche Dateien, welche Reihenfolge, woran erkennst du, dass es stimmt? |
| Grenzen | Was kann die Lösung **nicht** verhindern? |

Die drei Kennzahlen im Shop:
- **Warenkorb-Quote** = Sitzungen mit `add_to_cart` / alle Sitzungen
- **Bestellquote** = Sitzungen mit `purchase` / alle Sitzungen
- **Abbruch im Warenkorb** = Sitzungen mit `add_to_cart` ohne `purchase` / Sitzungen mit `add_to_cart`

Der Messplan hat sechs Ereignisse: `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart` und `purchase`.

**Worauf achten**
- Jedes Ereignis muss eine Frage beantworten. Ein Ereignis ohne Frage ist überflüssig, ein solches Datum lässt man weg (Datensparsamkeit).
- Gezählt werden **Sitzungen**, nicht Personen. Die Sitzungsnummer ist eine Zufallszahl und wechselt nach 30 Minuten ohne Aktivität.
- Den Pfad ohne `?…` und `#…` speichern, denn dort können Suchbegriffe oder Eingaben stehen.
- Eine Quote mit Basis 0 zeigt „–“, nicht „0 %“ und keinen Fehler.
- Schreib die Grenze ehrlich auf: Der Publishable Key ist öffentlich, also kann jeder Ereignisse eintragen.

### Schritt 2: Das Datenmodell zuerst (`datenmodell.md`)

Bevor du SQL schreibst, ergänzt du das Datenmodell:
- die Tabelle `tracking_events` mit Spalten, Typen und Regeln
- die Linie im ER-Diagramm: `products |o--o{ tracking_events`
- was beim Löschen passiert
- eine Zeile in der Rechte-Matrix
- die Prüfliste und „Erledigt und offen“

Die Tabelle:

| Spalte | Typ | Regel |
|---|---|---|
| `id` | bigint | Primärschlüssel, vergibt die Datenbank |
| `created_at` | timestamptz | setzt nur die Datenbank |
| `session_id` | uuid | Pflicht, Zufallszahl aus dem Browser |
| `event_name` | text | nur die 6 Namen |
| `path` | text | nur bei `page_view`, sonst leer |
| `product_id` | text | nur bei `view_item`, `add_to_cart` und `remove_from_cart`, sonst leer; Fremdschlüssel auf `products.id` |
| `value_cents` | integer | außer bei `page_view` Pflicht, 0 bis 1.000.000 |

**Worauf achten**
- **Keine** Verbindung zu `profiles`, keine Konto-ID, keine IP-Adresse. Die Statistik soll nicht wissen, wer etwas getan hat.
- Die Zeit (`created_at`) setzt die Datenbank, nicht der Browser. Sonst könnte jeder Ereignisse in die Vergangenheit oder Zukunft legen.
- Geld in Cent als ganze Zahl, wie überall im Shop.
- `value_cents` hält den Wert zum Zeitpunkt des Ereignisses fest. Das ist eine Ausnahme von der Normalisierung mit Absicht, wie der Preis in einer Bestellung.

### Schritt 3: Das SQL (`supabase/tracking.sql`)

Das Skript hat vier Teile:

**1. Tabelle** mit `create table if not exists`.

**2. Prüfregeln (`check`).** Sie sind die wichtigste Verteidigung, denn eintragen darf jeder:
- nur die 6 Ereignisnamen
- Pfad nur bei `page_view`, Format `^[a-z0-9-]+(/[a-z0-9-]+)*\.html$`, höchstens 100 Zeichen
- Artikelnummer nur bei Produkt-Ereignissen, Format wie `products.id`, höchstens 50 Zeichen
- Wert zwischen 0 und 1.000.000 Cent

**3. Rechte und Policies.**

| Wer | Recht (`grant`) | Policy |
|---|---|---|
| `anon` | `insert` nur auf `session_id, event_name, path, product_id, value_cents` | `with check (true)` |
| `authenticated` | dasselbe `insert` | `with check (not private.is_admin())` |
| `authenticated` | `select`, `delete` | `using (private.is_admin())` |

**4. Löschen nach 30 Tagen** mit Supabase Cron:

```sql
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'tracking-events-30-tage',
  '17 * * * *',
  $$ delete from public.tracking_events where created_at < now() - interval '30 days' $$
);
```

**Worauf achten**
- **Das Skript muss mehrfach laufen dürfen, ohne Daten zu löschen.** Darum `create table if not exists`, `drop policy if exists` vor `create policy` und `drop constraint if exists` vor `add constraint`. Kein `drop table`.
- `create table if not exists` ändert eine bestehende Tabelle **nicht**. Wer später eine Regel ändert, braucht `alter table`. Darum stehen die Prüfregeln einzeln im Skript.
- Erst `revoke all`, dann gezielt `grant`. Supabase gibt neuen Tabellen sonst automatisch weitreichende Rechte.
- Das `grant insert` nur auf die 5 gesendeten Spalten. So kann niemand `created_at` oder `id` selbst setzen.
- RLS einschalten (`enable row level security`). Ohne RLS gilt keine Policy.
- **Der Browser trägt ohne `.select()` ein.** Mit `.select()` will er die Zeile zurücklesen. Das darf er nicht, und das Eintragen scheitert mit einem Fehler.
- `cron.schedule` mit demselben Namen ersetzt den alten Auftrag (laut Supabase-Doku). Darum entstehen beim zweiten Lauf keine doppelten Aufträge.
- Der Zeitplan läuft in UTC. Stündlich statt täglich, damit kein Ereignis länger als 30 Tage und eine Stunde bleibt.
- `with check (true)` für `anon` ist Absicht, keine Lücke. Supabase warnt dazu eventuell im Security Advisor. Die Begründung steht im Plan unter „Grenzen“.

### Schritt 4: In Supabase ausführen und prüfen

1. Prüf, wo dein Projekt liegt: in den Projekteinstellungen muss die Region **Frankfurt (eu-central-1)** stehen. Das schreibst du später in die Datenschutzerklärung.
2. **SQL Editor** öffnen, eine neue Abfrage anlegen, den ganzen Inhalt von `supabase/tracking.sql` einfügen.
3. Auf **Run** klicken.
4. Unten stehen 6 Zeilen:
   - `cron` · `tracking-events-30-tage | 17 * * * * | aktiv`
   - 4 × `policy`: `DELETE`, 2 × `INSERT`, `SELECT`
   - `tabelle` · `Zeilenschutz an`
5. Im **Table Editor** steht die Tabelle `tracking_events`, noch leer.
6. Unter **Integrations > Cron** steht der Auftrag `tracking-events-30-tage`.
7. Lass das Skript ein zweites Mal laufen. Es muss wieder ohne Fehler durchlaufen und dieselben 6 Zeilen zeigen. Das beweist: Es darf mehrfach laufen.

**Worauf achten**
- `tracking.sql` braucht `schema.sql`, denn es nutzt `public.products` und `private.is_admin()`. Fehlt eins davon, bricht das Skript mit „does not exist“ ab.
- Das Skript läuft in einer Transaktion (`begin` … `commit`). Bei einem Fehler wird **nichts** übernommen. Fehlertext lesen, Ursache beheben, noch einmal ausführen.
- **Der SQL Editor umgeht alle Rechte.** Er arbeitet als `postgres`. Ein Test-Insert im SQL Editor klappt immer und sagt nichts darüber, was Besucher dürfen. Die Rechte testest du über die Website oder mit dem Publishable Key (Etappe 4).
- Nie den Secret Key (`sb_secret_…`) oder das Datenbank-Passwort in den Code oder in den Chat.

### Schritt 5: Die Rechte von außen prüfen

So sieht die Tabelle für einen Besucher aus: Er schickt Anfragen nur mit dem Publishable Key an die REST-Schnittstelle `https://<projekt>.supabase.co/rest/v1/tracking_events`. Diese Ergebnisse hatten wir:

| Versuch | Antwort | Warum |
|---|---|---|
| Lesen | 401, `permission denied` (42501) | kein `select`-Recht für `anon` |
| Löschen | 401, `permission denied` (42501) | kein `delete`-Recht für `anon` |
| Eintrag mit eigenem `created_at` | 401, `permission denied` (42501) | `insert` nur auf die 5 gesendeten Spalten |
| Ereignisname `login` | 400, verletzt `tracking_events_name_values` (23514) | Prüfregel: nur 6 Namen |
| Pfad `index.html?email=x` | 400, verletzt `tracking_events_path_format` (23514) | Prüfregel: kein `?…` |
| Artikelnummer `gibt-es-nicht` | 409, verletzt den Fremdschlüssel (23503) | nur echte Produkte |
| Wert 2.000.000 Cent | 400, verletzt `tracking_events_value_rule` (23514) | Prüfregel: höchstens 1.000.000 |
| Gültig, **mit** Zurücklesen (`.select()`) | 401, `permission denied` (42501) | Zurücklesen braucht `select` |
| Gültig, **ohne** Zurücklesen | 201, eingetragen | so soll der Shop senden |

Beispiel für den letzten, gültigen Versuch in der Git Bash (`URL` und `KEY` aus `website/js/supabase-config.js`):

```bash
curl -s -w " HTTP %{http_code}\n" -X POST "$URL/rest/v1/tracking_events" \
  -H "apikey: $KEY" -H "Content-Type: application/json" -H "Prefer: return=minimal" \
  -d '{"session_id":"00000000-0000-4000-8000-000000000001","event_name":"page_view","path":"index.html"}'
```

**Worauf achten**
- **Den Hinweis in der Fehlermeldung nicht befolgen.** Supabase schlägt bei 42501 vor: „GRANT SELECT ON public.tracking_events TO anon“. Genau das wäre die Lücke: Dann könnte jeder alle Ereignisse lesen. Die Ablehnung ist hier das gewünschte Ergebnis.
- Ein „permission denied“ beim Eintragen **mit** `.select()` heißt nicht, dass die Rechte kaputt sind. Lass `.select()` weg.
- Testzeilen bekommen eine Sitzungsnummer, die mit `00000000-0000-4000-` beginnt. So lassen sie sich später mit einer Zeile löschen, ohne echte Besuche zu treffen:
  `delete from public.tracking_events where session_id::text like '00000000-0000-4000-%';`

---

## Etappe 2 · Banner und Tracking

Dateien:
- neu: `website/js/tracking.js` und `website/datenschutz.html`
- geändert: alle Seiten (Skript und Fuß), `website/js/app.js` (Ereignisse) und `website/css/style.css` (Banner)

### Schritt 1: `tracking.js`, eine Datei für alles

Der ganze Tracking-Code steht in einer Datei. Der Shop ruft nur eine Funktion auf:

```js
window.nordlichtTracking.ereignis('add_to_cart', { product_id: 'fonna', value_cents: 12900 });
```

Was die Datei tut, in dieser Reihenfolge:
1. **Entscheidung lesen:** `localStorage` `nordlicht-einwilligung` ist `ja`, `nein` oder fehlt. Fehlt sie, zeigt die Datei das Banner.
2. **Ereignis prüfen:** Name, Pfad, Artikelnummer und Wert mit denselben Regeln wie die Datenbank. Passt etwas nicht, gibt es nur eine Warnung in der Konsole.
3. **Ohne Ja:** nichts senden, nichts speichern. Nur die Anfangsereignisse der aktuellen Seite (`page_view`, `view_item`, `view_cart`) merkt sich die Datei im Arbeitsspeicher. Kommt das Ja auf dieser Seite, werden sie einmal nachgeholt.
4. **Mit Ja:** Sitzungsnummer holen oder neu anlegen (uuid v4 aus `crypto.getRandomValues`, neu nach 30 Minuten ohne Aktivität).
5. **Admin?** Einmal pro Seite die Rolle lesen. Bis die Antwort da ist, warten die Ereignisse in einer Schlange. Ist es der Admin, wird nichts gesendet.
6. **Senden:** `db.from('tracking_events').insert(zeile)`, ohne `.select()`. Ein Fehler landet nur in der Konsole.

Der Pfad wird relativ zur Startseite gebildet. Den Ordner der Startseite kennt die Datei über ihre eigene Adresse:

```js
var basis = new URL('../', document.currentScript.src); // …/website/js/tracking.js -> …/website/
```

So stimmt der Pfad lokal (`/website/`) und auf GitHub Pages (`/repo/website/`). Aus `/` wird `index.html`, `?…` und `#…` fallen weg.

**Worauf achten**
- **Vor dem Ja nichts speichern außer der Entscheidung.** Die Sitzungsnummer entsteht erst nach dem Ja. Prüfen: F12 > Anwendung > Lokaler Speicher.
- **Widerruf:** Bei „Ablehnen“ sofort die Sitzungsnummer löschen und die Schlange leeren.
- **Ohne `.select()` eintragen.** Mit `.select()` antwortet die Datenbank mit „permission denied“ (siehe Etappe 1, Schritt 5).
- **Der Shop darf nie wegen der Statistik abbrechen.** `ereignis()` steht in `try … catch`, Fehler nur mit `console.error`.
- **Den Admin vor dem Senden erkennen**, sonst lehnt die Datenbank jeden seiner Einträge mit einem Fehler ab. Die Datenbank-Regel bleibt trotzdem: Sie ist der Schutz, die Prüfung im Browser nur die Höflichkeit.
- Werte über 1.000.000 Cent (ein Warenkorb über 10.000 €) passen nicht zur Prüfregel. Die Datei sendet sie nicht und warnt in der Konsole.

### Schritt 2: Das Banner

`tracking.js` baut das Banner selbst, mit `createElement` und `textContent`. In den HTML-Seiten steht davon nichts.

- **Texte** genau wie vorgegeben: Überschrift, Erklärung, Hinweis auf „Datenschutz-Einstellungen“, Link „Mehr in der Datenschutzerklärung“.
- **Knöpfe:** „Ablehnen“ und „Annehmen“ mit derselben Klasse `btn`, gleich groß, gleiche Farbe. Darunter bei 420 px oder weniger untereinander.
- **Platz im DOM:** direkt nach dem Demo-Hinweis, also früh. Mit Tab erreicht man es nach dem Sprunglink.
- **Platz auf dem Bildschirm:** `position: fixed` unten. Damit es nichts dauerhaft verdeckt, bekommt die Seite unten so viel Abstand, wie das Banner hoch ist. Den Wert setzt JS über `document.body.style.setProperty('--consent-hoehe', …)`.
- **Wieder öffnen:** `<button data-consent-open>` „Datenschutz-Einstellungen“ im Fuß jeder Seite. Der Fokus springt auf die Überschrift des Banners und nach der Entscheidung zurück zum Button.
- **Rückmeldung** nach der Entscheidung über die gemeinsame Meldung mit `role="status"`.

**Worauf achten**
- **Kein Inline-Style, kein Inline-Skript.** Die Content-Security-Policy (`style-src 'self'; script-src 'self'`) verbietet `<div style="…">` und `onclick="…"`. Erlaubt ist, Werte über JavaScript zu setzen (`el.style.setProperty`).
- **Gleichwertig heißt wirklich gleich:** kein grauer „Ablehnen“-Link neben einem großen grünen „Annehmen“-Button.
- **Beim ersten Besuch den Fokus nicht ins Banner ziehen.** Das Banner steht früh im DOM, das reicht. Nur beim Öffnen über den Fuß springt der Fokus hinein.
- Der Button im Fuß ist im HTML `hidden`. JavaScript blendet ihn ein, denn ohne JavaScript gibt es nichts zu entscheiden.

### Schritt 3: Die Ereignisse im Shop (`app.js`)

`app.js` bekommt eine kleine Hilfsfunktion und sechs Aufrufe:

```js
function zaehlen(name, angaben) {
  if (window.nordlichtTracking) window.nordlichtTracking.ereignis(name, angaben);
}
```

| Ereignis | Stelle in `app.js` | Wert |
|---|---|---|
| `page_view` | kommt aus `tracking.js` selbst | – |
| `view_item` | nachdem die Datenbank das Produkt bestätigt hat, nur auf der Produktseite | Preis |
| `add_to_cart` | Klick „In den Warenkorb“, nach dem Hineinlegen | Preis |
| `remove_from_cart` | Klick „Entfernen“, **vor** dem Entfernen | Preis × Menge |
| `view_cart` | Warenkorbseite nach dem ersten Zeichnen | Warenwert |
| `purchase` | Demo-Bestellung, **vor** dem Leeren | Warenwert ohne Versand |

**Worauf achten**
- **Die Reihenfolge zählt:** Nach `entfernen()` oder `leeren()` ist der Wert weg. Darum vorher zählen.
- `view_item` erst nach der Antwort der Datenbank. Ein inaktives Produkt wird nicht als angesehen gezählt.
- Plus und Minus im Warenkorb lösen nichts aus, der Messplan braucht sie nicht.
- `tracking.js` lädt vor `app.js`. Fehlt es trotzdem, prüft `zaehlen()` das und tut nichts.

### Schritt 4: Seiten anpassen

Auf **jeder** Seite:
- Skript nach `supabase-client.js`: `<script src="js/tracking.js" defer></script>`, auf Produktseiten mit `../`.
- Im Fuß den Link „Datenschutz“ auf `datenschutz.html` setzen und den Button „Datenschutz-Einstellungen“ ergänzen.

Neu ist `datenschutz.html`, ein Platzhalter, als Demo gekennzeichnet. Inhalt: was gezählt wird und wozu, Einwilligung als Grundlage, Supabase als Auftragsverarbeiter in Frankfurt, 30 Tage, Widerruf über den Fuß, und was ohne Einwilligung im Browser liegt (Warenkorb, Anmeldung, Entscheidung im Banner).

**Worauf achten**
- Kopf, Menü, Demo-Hinweis und Fuß sind auf allen Seiten gleich. Eine Seite vergessen heißt: Dort fehlt der Widerruf.
- Neue Seiten werden von der Startseite aus verlinkt. Hier über den Fuß.

### Schritt 5: Testen

So haben wir getestet, und das kam heraus (04.12.2026):

| Test | Ergebnis |
|---|---|
| Erster Besuch | Banner da, `localStorage` leer, keine Anfrage an `tracking_events` |
| Tastatur | Tab: Sprunglink → Link Datenschutzerklärung → Ablehnen → Annehmen; Enter wählt |
| Admin angemeldet, Annehmen, Produkt, Warenkorb, Bestellung | keine neue Zeile in der Tabelle |
| Besucher, Ablehnen, Produkt, Warenkorb, Bestellung | keine Anfrage an `tracking_events`, im Speicher nur `nein` |
| Über den Fuß auf Annehmen | Seitenaufruf und Produktansicht genau einmal nachgeholt |
| Annehmen, dann einmal durch den ganzen Kauf | 12 Zeilen, eine Sitzungsnummer, alle Werte richtig, Plus zählt nicht |
| Widerruf, dann weiterklicken | Sitzungsnummer gelöscht, keine Anfrage mehr |
| 320 × 640 px | nichts zu breit, Banner ohne eigenes Scrollen, Knöpfe gleich groß |
| Konsole | keine Fehler aus dem Shop |

**Worauf achten beim Testen**
- **Der Browser-Cache zeigt alte Dateien.** Nach jeder Änderung an JS oder CSS mit Strg + F5 neu laden oder in F12 > Netzwerk „Cache deaktivieren“ anhaken.
- **Besucher und Admin gleichzeitig testen:** `http://localhost:8002` und `http://127.0.0.1:8002` sind für den Browser zwei verschiedene Adressen mit getrenntem Speicher. Im einen Fenster bleibt der Admin angemeldet und kann die Tabelle lesen, im anderen ist man Besucher.
- Ein frischer erster Besuch: privates Fenster, oder in F12 > Anwendung den Eintrag `nordlicht-einwilligung` löschen.
- Die Zeilen können in anderer Reihenfolge ankommen als gesendet, etwa `view_item` vor `page_view`. Für die Statistik ist das egal.
- Was in der Tabelle steht, sieht nur der Admin: im Table Editor von Supabase oder angemeldet als Admin.

## Etappe 3 · Statistik

Dateien:
- geändert: `supabase/tracking.sql` (neue Funktion), `website/admin.html` und `website/js/admin.js` (Tab „Statistik“), `website/css/style.css`
- nachgezogen: `doku/datenmodell.html` und `CLAUDE.md`

### Schritt 1: In der Datenbank zählen (`tracking_statistik()`)

Die Statistik rechnet **nicht** im Browser. Supabase liefert pro Anfrage höchstens 1000 Zeilen. Holt der Browser die Ereignisse selbst und zählt sie, stimmen die Zahlen ab der 1001. Zeile nicht mehr, ohne dass es jemand merkt. Darum zählt eine Funktion in der Datenbank und gibt nur Summen als `jsonb` zurück.

```sql
create or replace function public.tracking_statistik()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception 'Die Statistik ist nur für Admins.' using errcode = '42501';
  end if;
  -- … zählen mit count(*) filter (where …) und bool_or(…) je Sitzung …
end;
$$;

revoke all on function public.tracking_statistik() from public, anon, authenticated;
grant execute on function public.tracking_statistik() to authenticated;
```

Was sie zurückgibt:
- Sitzungen, Seitenaufrufe, Produktansichten, Demo-Bestellungen, Demo-Umsatz in Cent
- Sitzungen mit Warenkorb, mit Bestellung und mit Abbruch (Warenkorb ohne Bestellung)
- drei Stufen für den Trichter
- je Produkt: angesehen und in den Warenkorb
- Zeitraum der Daten (`von`, `bis`)

**Worauf achten**
- **`security invoker`, nicht `security definer`.** Mit `invoker` läuft die Funktion mit den Rechten des Aufrufers. Die Policies auf `tracking_events` gelten also weiter. Mit `definer` würde sie alle Rechte umgehen.
- **Trotzdem selbst prüfen und abbrechen.** Ohne die Prüfung bekäme ein Kunde 0 Sitzungen zurück, weil er keine Zeile lesen darf. Das sieht aus wie echte Zahlen. Ein Fehler 42501 ist ehrlicher.
- **Funktionen darf in Postgres sonst jeder ausführen.** Darum `revoke all … from public, anon, authenticated` und dann nur `authenticated` erlauben.
- **Sitzungen zählen, nicht Ereignisse.** Für die Quoten wird je Sitzung mit `bool_or()` geprüft, ob es ein Ereignis gab. Wer dreimal „In den Warenkorb“ klickt, ist trotzdem eine Sitzung mit Warenkorb.
- **Trichter:** Jede Stufe zählt nur Sitzungen, die auch alle Stufen davor erreicht haben. Sonst kann eine untere Stufe größer sein als eine obere, und der Trichter ergibt keinen Sinn.
- **Nicht im SQL Editor aufrufen.** Der Editor ist kein Admin-Konto, `private.is_admin()` ist dort falsch, und die Funktion bricht ab. Getestet wird in `admin.html`.
- `set search_path = ''` und alle Namen mit Schema (`public.tracking_events`), wie bei den anderen Funktionen.

### Schritt 2: Der Tab „Statistik“

Der Browser ruft die Funktion mit `db.rpc('tracking_statistik')` auf, sobald jemand den Tab öffnet, und wieder über „Neu laden“.

Er zeigt:
- **8 Kacheln:** Sitzungen, Seitenaufrufe, Produktansichten, Warenkorb-Quote, Bestellquote, Abbruch im Warenkorb, Demo-Bestellungen, Demo-Umsatz. Unter jeder Quote steht „x von y Sitzungen“.
- **Trichter:** Sitzungen → In den Warenkorb gelegt → Warenkorb angesehen → Demo-Bestellung, je mit Anzahl, Anteil an allen Sitzungen und einem Balken.
- **Tabelle je Produkt:** angesehen, in den Warenkorb.

Die Balken sind reines CSS. JavaScript setzt nur eine Variable:

```js
fuellung.style.setProperty('--anteil', (anteil * 100).toFixed(1) + '%');
```
```css
.balken-fuellung { width: var(--anteil, 0%); }
```

**Worauf achten**
- **Keine Diagramm-Bibliothek.** Jede neue Datei vergrößert den Shop und muss in die CSP. Balken aus CSS reichen.
- **Kein `style="width: 50%"` im HTML.** Das verbietet die CSP (`style-src 'self'`). `el.style.setProperty()` aus einem erlaubten Skript ist dagegen erlaubt.
- **Quote mit Basis 0:** „–“ anzeigen, nicht „0 %“ und nicht „NaN %“.
- **Die Antwort prüfen**, bevor etwas angezeigt wird: Sind alle Zahlen ganze Zahlen ab 0? Produktnamen nur mit `textContent`.
- **Die Zahlen stehen auch als Text**, die Balken sind `aria-hidden`. Ein Screenreader liest „1 Sitzung · 50 %“.
- **Klare Fehlermeldungen:** Fehlt die Funktion (Fehlercode `PGRST202`), sagt der Tab, dass `tracking.sql` laufen muss. Bei 42501 steht „Keine Berechtigung“.
- Geld wie überall in Cent und mit `Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })` anzeigen.

### Schritt 3: Dokumentation nachziehen

- `datenmodell.md` ist schon aus Etappe 1 aktuell.
- `doku/datenmodell.html`: eine Karte für `tracking_events`, ein eigenes kleines ER-Diagramm, Beziehung und Löschregel, Spalten, Rechte und Grundregeln.
- `CLAUDE.md`: Struktur, Ladereihenfolge für **alle** Seiten, Abschnitte „Konto und Verwaltung“ und „Tracking und Einwilligung“.

**Worauf achten**
- Reihenfolge: erst `datenmodell.md`, dann die Datenbank, dann `doku/datenmodell.html`.
- Das große ER-Diagramm in `doku/datenmodell.html` ist ein fertig gezeichnetes SVG. Statt es neu zu erzeugen, bekommt das Tracking ein eigenes kleines Diagramm. Das passt auch inhaltlich, weil `tracking_events` bewusst nicht mit den Kunden verbunden ist.

### Schritt 4: Testen

So haben wir getestet (04.12.2026), mit den 13 Testzeilen aus Etappe 1 und 2:

| Test | Ergebnis |
|---|---|
| Tab ohne Funktion in der Datenbank | Meldung „Die Statistik-Funktion fehlt …“ |
| `tracking.sql` zweites Mal ausgeführt | 7 Prüfzeilen, keine Daten verloren |
| Admin öffnet den Tab | 2 Sitzungen, 5 Seitenaufrufe, 2 Produktansichten, Quoten je 50 %, Abbruch 0 %, 1 Bestellung, 129,00 € |
| Trichter | 2 → 1 → 1 → 1, Balken 100 % / 50 % / 50 % / 50 % |
| Je Produkt | Fonna 1 / 1, Tind 1 / 1, die anderen 0 / 0 |
| Besucher ruft die Funktion mit dem Publishable Key auf | 401, `permission denied for function tracking_statistik` |
| 320 px | Kacheln und Trichter untereinander, nichts zu breit |

Rechne die erwarteten Zahlen vorher von Hand aus den Zeilen in der Tabelle aus und vergleiche dann. Nur so merkst du, ob eine Formel falsch ist.

## Etappe 4 · Testen

**Ziel:** Bevor die Seite online geht, weißt du: Ohne Ja wird nichts gezählt, Fremde kommen nicht an die Daten, und die Statistik rechnet richtig.

### Schritt 1: Wie ein Angreifer prüfen (`werkzeuge/angriff_pruefen.py`)

Ein Angreifer hat dasselbe wie jeder Besucher: die Project URL und den Publishable Key aus `website/js/supabase-config.js`. Das Skript nimmt genau diese beiden Werte und versucht, was ein Angreifer versuchen würde.

```powershell
python werkzeuge/angriff_pruefen.py
```

So sah es bei uns aus (04.12.2026):

| Versuch | Erwartet | Ergebnis |
|---|---|---|
| Ereignisse lesen | keine Daten | 401, Code 42501 |
| Statistik-Funktion aufrufen | abgelehnt | 401, Code 42501 |
| Ereignisse löschen / ändern | nichts passiert | 401, Code 42501 |
| Falscher Ereignisname (`login`) | abgelehnt | 400, Code 23514 |
| Pfad mit 101 Zeichen / Pfad mit `?email=…` | abgelehnt | 400, Code 23514 |
| Artikelnummer mit 51 Zeichen | abgelehnt | 400, Code 23514 |
| Wert über 1.000.000 Cent | abgelehnt | 400, Code 23514 |
| Eigenes `created_at` | abgelehnt | 401, Code 42501 |
| Gültig, aber mit `return=representation` | abgelehnt | 401, Code 42501 |
| Profile lesen / Produktpreis ändern | nichts | 401, Code 42501 |
| Gültiges Ereignis | eingetragen | 201 |

Am Ende steht „Alle Prüfungen bestanden (14 von 14)“.

**Worauf achten**
- **Nur Python-Standardbibliothek** (`urllib`, `json`, `re`). Nichts installieren, dann läuft es auf jedem Rechner im Kurs.
- **Nie mit dem Secret Key testen.** Der umgeht alle Rechte, und jeder Test wäre „bestanden“. Das Skript bricht ab, wenn in der Config ein Secret Key steht.
- **Der letzte Test muss klappen.** Wenn alles abgelehnt wird, ist die Seite zwar sicher, aber das Tracking kaputt.
- **Codes lesen:** 401/42501 heißt „kein Recht“, 400/23514 heißt „Prüfregel verletzt“. Beides ist hier richtig.
- Beim Preis sendet das Skript den **aktuellen** Preis. Wäre die Regel kaputt, ändert sich trotzdem nichts, aber die Antwort zeigt das Loch.

### Schritt 2: Besuche simulieren (`werkzeuge/besucher_simulieren.py`)

Mit drei Testbesuchen sieht man nicht, ob eine Quote falsch rechnet. Der Simulator schickt 200 Sitzungen mit einem Trichter wie in einem kleinen Shop: Alle sehen die Startseite, etwa 60 % ein Produkt, ein Teil legt etwas in den Warenkorb, ein Teil davon bestellt. Er rechnet dabei selbst aus, was die Statistik zeigen muss.

1. Als Admin in `admin.html` den Tab „Statistik“ öffnen und die Zahlen notieren (bei uns: 3 Sitzungen, 6 Seitenaufrufe, 129,00 €).
2. Simulator starten:
   ```powershell
   python werkzeuge/besucher_simulieren.py --seed 7
   ```
   Mit `--trocken` rechnet er nur und sendet nichts. Mit `--seed` entstehen bei jedem Lauf dieselben Besuche.
3. Er gibt aus, was dazukommt. Bei uns: 200 Sitzungen, 497 Seitenaufrufe, 246 Produktansichten, 13 Bestellungen, 1.309,80 €, Trichter 200 → 57 → 43 → 13.
4. In der Statistik auf „Neu laden“ klicken. Vorher + Simulation muss genau stimmen. Bei uns: 203 Sitzungen, 503 Seitenaufrufe, 248 Produktansichten, 14 Bestellungen, 1.438,80 €, Trichter 203 → 58 → 44 → 14, auch je Produkt.

**Worauf achten**
- **Simulierte Daten erkennbar machen.** Alle Sitzungsnummern beginnen mit `00000000-0000-4000-`. Eine echte, zufällige uuid fängt praktisch nie so an. So lassen sie sich später mit einer Zeile löschen, echte Besuche bleiben (Schritt 6).
- **Der Simulator schickt dasselbe wie der Browser:** nur die 5 Spalten, ohne `.select()` (`Prefer: return=minimal`), nur aktive Produkte aus der Datenbank. Den Pfad zur Produktseite liest er aus dem `data-id` im HTML.
- **Mehrere Sitzungen pro Anfrage** (hier 25) statt einer Anfrage je Ereignis. Sonst dauert es lange.
- **Die Quoten der Simulation stimmen nicht mit der Statistik überein**, wenn schon andere Daten drin sind. Vergleiche die Anzahlen, nicht die Prozente.

### Schritt 3: Im Browser testen

Am einfachsten mit zwei Tabs: einer unter `http://localhost:8002/…`, einer unter `http://127.0.0.1:8002/…`. Für den Browser sind das zwei verschiedene Seiten mit getrenntem Speicher. So bleibt der Admin im einen Tab angemeldet, im anderen bist du Gast oder Kunde.

| Test | Erwartet |
|---|---|
| Erster Besuch, F12 > Netzwerk | Banner da, keine Anfrage an `tracking_events`, im Speicher nichts |
| Ablehnen | keine Anfrage an `tracking_events`, auch nicht auf der nächsten Seite |
| Annehmen, dann Produkt, Warenkorb, Bestellen | jedes Ereignis genau einmal |
| Widerruf über „Datenschutz-Einstellungen“ | Sitzungsnummer gelöscht, danach keine Anfrage mehr |
| Als Admin mit Ja | keine neue Zeile, die Seitenaufrufe in der Statistik bleiben gleich |
| Ohne Login auf `admin.html` | „Kein Zugriff“, kein Statistik-Tab, `rpc` antwortet mit 42501 |
| Als Kunde auf `admin.html` | „Kein Zugriff“, kein Statistik-Tab, `rpc` antwortet mit 42501 |
| Als Kunde mit Ja | jedes Ereignis genau einmal |

**Worauf achten**
- **„Kein Zugriff“ allein reicht nicht.** Die Seite blendet nur aus. Prüfe in der Konsole (F12) auch, dass die Datenbank nichts liefert: `await nordlichtDb.rpc('tracking_statistik')` muss einen Fehler mit Code `42501` geben.
- **Speicher leeren für einen echten ersten Besuch:** F12 > Anwendung > Lokaler Speicher > löschen, oder ein privates Fenster.

### Schritt 4: Erster Besuch wie bei Webbkoll

[Webbkoll](https://webbkoll.5july.net/) zeigt, welche fremden Server eine Seite beim ersten Besuch anfragt. Lokal geht das in der Konsole auf einer frisch geladenen Seite:

```js
[...new Set(performance.getEntriesByType('resource').map(r => new URL(r.name).host))]
```

Bei uns auf Startseite, Produktseite und Warenkorb: nur der eigene Server und `dbqjascrxnsashmkockd.supabase.co` (für die Produkte). Keine Cookies, nichts im Speicher.

Zusätzlich im Code nach fremden Adressen suchen:

```bash
grep -rnoE "https?://[^\"' )<>]+" website --exclude-dir=vendor
```

Erlaubt sind die Supabase-Adresse, `http://www.w3.org/2000/svg` (nur ein Name im SVG, wird nicht geladen) und die Links in der Lizenz der Schrift.

**Worauf achten**
- **Online noch einmal mit Webbkoll prüfen.** Lokal fehlen Dinge, die erst GitHub Pages hinzufügt.
- Die Supabase-Anfrage beim ersten Besuch ist in Ordnung: Sie lädt nur Produkte, ohne Kennung und ohne Cookie.

### Schritt 5: Check vor dem Veröffentlichen

Das Repository wird öffentlich. Was einmal gepusht ist, bleibt in der Git-Geschichte, auch wenn man es später löscht.

- [ ] Kein Secret Key, kein Passwort: `grep -rnE "sb_secret_[A-Za-z0-9_-]{8,}|service_role" .`
- [ ] Keine `.env`-Datei im Projekt, `.env` steht in `.gitignore`.
- [ ] Keine echten E-Mail-Adressen, nur `example.org`. `supabase/admin.sql` hat noch den Platzhalter.
- [ ] Keine absoluten Pfade (`href="/…"`). GitHub Pages liegt in einem Unterordner (`/REPO/website/`), dort zeigen sie ins Leere.
- [ ] Alle Seiten lokal unter `/website/` geöffnet, keine Fehler in der Konsole.
- [ ] `git status` ansehen: Ist nur drin, was rein soll?

**Worauf achten**
- **Der Publishable Key darf rein.** Er ist öffentlich, was man damit darf, regeln die Rechte. Darum Schritt 1.
- **Testen wie GitHub Pages:** Den lokalen Server im Projektordner starten, nicht in `website/`. Dann liegt die Seite wie online in einem Unterordner, und falsche Pfade fallen auf.

### Schritt 6: Veröffentlichen, online testen, aufräumen

1. Commit und Push auf `main`. GitHub Pages baut die Seite in 1 bis 2 Minuten neu.
2. In Supabase unter **Authentication > URL Configuration** die **Site URL** auf die GitHub-Pages-Adresse setzen (z. B. `https://DEIN-NAME.github.io/REPO/website/`), bei **Redirect URLs** dieselbe Adresse mit `**` am Ende.
3. Online testen, im privaten Fenster und mit dem Handy:
   - Banner erscheint, Ablehnen und Annehmen gleich groß.
   - Annehmen, ein Produkt ansehen, in den Warenkorb, bestellen.
   - Als Admin anmelden, Statistik: die neuen Zahlen sind da.
   - Webbkoll mit der Startseite.
4. Simulierte Daten im SQL Editor löschen:
   ```sql
   delete from public.tracking_events where session_id::text like '00000000-0000-4000-%';
   ```

**Worauf achten**
- **Privates Fenster und Handy** sind ein echter erster Besuch: kein Speicher, keine Anmeldung.
- **Nach dem Push hart neu laden** (Strg + Umschalt + R). Sonst zeigt der Browser noch die alte Fassung aus dem Cache.
- **Nach dem Löschen** zeigt die Statistik nur noch echte Besuche. Die Testzeilen aus Etappe 1 bis 3 löscht der Cron-Auftrag nach 30 Tagen von selbst.
