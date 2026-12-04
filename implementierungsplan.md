# Implementierungsplan Tracking · Nordlicht Outdoor

Demo-Shop im Kurs, alle Daten erfunden. Stand: 04.12.2026.

Ausgangslage: Login, Registrierung, Mein Konto und die Verwaltung für den Admin sind fertig und getestet. Jetzt kommt eine Statistik dazu, die nur mit Einwilligung zählt.

## 1. Ziele und Fragen

Ziel: Der Admin sieht, wie der Shop genutzt wird und wo Besucher abbrechen, ohne zu wissen, wer sie sind.

Die Statistik beantwortet diese Fragen:
1. Wie viele Besuche (Sitzungen) gibt es, und wie viele Seiten werden aufgerufen?
2. Welche Produkte werden angesehen, und welche kommen in den Warenkorb?
3. Wie viele Sitzungen legen etwas in den Warenkorb, wie viele bestellen?
4. Wie viele brechen im Warenkorb ab?

Nicht gefragt wird: Wer ist der Besucher? Woher kommt er? Was hat er früher gemacht? Dafür braucht es keine Namen, keine IP-Adresse und keine Konto-ID.

## 2. Kennzahlen

Eine **Sitzung** ist ein Besuch in einem Browser. Sie endet nach 30 Minuten ohne Aktivität.

| Kennzahl | Formel |
|---|---|
| Sitzungen | Anzahl verschiedener `session_id` |
| Seitenaufrufe | Anzahl `page_view` |
| Produktansichten | Anzahl `view_item` |
| Warenkorb-Quote | Sitzungen mit `add_to_cart` / alle Sitzungen |
| Bestellquote | Sitzungen mit `purchase` / alle Sitzungen |
| Abbruch im Warenkorb | Sitzungen mit `add_to_cart` ohne `purchase` / Sitzungen mit `add_to_cart` |
| Demo-Bestellungen | Anzahl `purchase` |
| Demo-Umsatz | Summe `value_cents` aller `purchase` |

Ist die Basis einer Quote 0, zeigt die Statistik „–“ statt einer Zahl.

Beispiel: 200 Sitzungen, davon legen 50 etwas in den Warenkorb, 10 bestellen. Warenkorb-Quote 25 %, Bestellquote 5 %, Abbruch im Warenkorb 40 von 50 = 80 %.

## 3. Messplan

| Ereignis | Auslöser | Details | Beantwortet Frage |
|---|---|---|---|
| `page_view` | jede Seite beim Laden | Pfad | 1 |
| `view_item` | Produktseite, nachdem die Datenbank das Produkt bestätigt hat | Artikelnummer, Preis in Cent | 2 |
| `add_to_cart` | Klick „In den Warenkorb“ | Artikelnummer, Wert in Cent | 2, 3 |
| `remove_from_cart` | Klick „Entfernen“ im Warenkorb | Artikelnummer, Wert = Preis × Menge in Cent | 4 |
| `view_cart` | Warenkorbseite beim Laden | Warenwert in Cent | 3, 4 |
| `purchase` | Demo-Bestellung | Warenwert vor dem Leeren in Cent, ohne Versand, ohne Bestellnummer | 3, 4 |

Plus und Minus im Warenkorb lösen kein Ereignis aus. Der Messplan braucht sie nicht.

Datensparsam:
- Der Pfad ist relativ zur Startseite, zum Beispiel `index.html` oder `produkte/regenjacke-fonna.html`. Ohne `?…` und ohne `#…`, denn dort können Eingaben stehen.
- Keine IP-Adresse, keine Konto-ID, keine E-Mail, keine Eingaben aus Formularen, keine Bestellnummer.
- Die Sitzungsnummer ist eine Zufallszahl (uuid v4). Sie entsteht erst nach dem Ja und wird nach 30 Minuten ohne Aktivität durch eine neue ersetzt. So lassen sich Besuche nicht über Tage verknüpfen.

## 4. Einwilligung

- Beim ersten Besuch erscheint auf jeder Seite ein Banner. „Ablehnen“ und „Annehmen“ sind gleich groß und gleich gestaltet und mit der Tastatur erreichbar, auch bei 320 px Breite.
- Vor dem Ja wird nichts gezählt, nichts gesendet und nichts gespeichert. Gespeichert wird nur die Entscheidung selbst, ohne Kennung: `localStorage` `nordlicht-einwilligung` = `ja` oder `nein`.
- Erst nach dem Ja kommt `nordlicht-statistik-sitzung` = `{ id, zuletzt }` dazu.
- „Datenschutz-Einstellungen“ im Fuß jeder Seite öffnet das Banner wieder.
- Widerruf (Ablehnen nach einem Ja): ab sofort nichts mehr senden, die Sitzungsnummer löschen.
- Rechtsgrundlage ist die Einwilligung. Die Datenschutzerklärung (`datenschutz.html`, Platzhalter) erklärt, was gezählt wird, wozu, wo es liegt (Supabase in Frankfurt) und dass es nach 30 Tagen gelöscht wird.

## 5. Datenfluss

```mermaid
flowchart LR
    B[Browser] -->|Banner: Ja| T[js/tracking.js]
    T -->|insert, Publishable Key| D[(tracking_events<br>Supabase Frankfurt)]
    C[Cron, stündlich] -->|löscht älter als 30 Tage| D
    A[Admin in admin.html] -->|tracking_statistik| D
```

1. Der Browser lädt die Seite. Ohne Ja passiert nichts.
2. Nach dem Ja ruft der Shop für jedes Ereignis `window.nordlichtTracking.ereignis(name, angaben)` auf.
3. `tracking.js` trägt eine Zeile in `tracking_events` ein, ohne die Zeile zurückzulesen (kein `.select()`).
4. Die Datenbank setzt die Zeit selbst (`created_at`) und prüft jeden Wert mit Prüfregeln.
5. Ein Cron-Auftrag löscht jede Stunde alles, was älter als 30 Tage ist.
6. Der Admin ruft die Funktion `tracking_statistik()` auf. Sie zählt in der Datenbank und gibt nur Summen zurück.

## 6. Rollen und Rechte

| Wer | Darf in `tracking_events` |
|---|---|
| Besucher (`anon`) | eintragen, nur die gesendeten Spalten |
| Kunde (`authenticated`) | eintragen, nur die gesendeten Spalten |
| Admin | nicht eintragen; lesen, löschen, Statistik abrufen |
| Datenbank (Cron) | nach 30 Tagen löschen |

- Der Admin wird nicht gezählt: `tracking.js` sendet nichts, und die Datenbank lehnt seine Einträge ab.
- Besucher und Kunden können nichts lesen, auch nicht ihre eigenen Einträge.
- `created_at` und `id` setzt nur die Datenbank. Wer sie mitschickt, bekommt einen Fehler.

## 7. Umsetzung

| Etappe | Was | Dateien |
|---|---|---|
| 2 | Plan und Datenbank | `implementierungsplan.md`, `datenmodell.md`, `supabase/tracking.sql` |
| 3 | Banner und Tracking | `js/tracking.js`, `datenschutz.html`, Fuß auf allen Seiten, Ereignisse in `js/app.js`, `css/style.css` |
| 4 | Statistik | Funktion `tracking_statistik()` in `tracking.sql`, Tab „Statistik“ in `js/admin.js`, `doku/datenmodell.html`, `CLAUDE.md` |
| 5 | Testen | `werkzeuge/angriff_pruefen.py`, `werkzeuge/besucher_simulieren.py`, Prüfung vor dem Veröffentlichen |

Ladereihenfolge auf allen Seiten, alle mit `defer`: `vendor/supabase-2.120.0.js` → `supabase-config.js` → `supabase-client.js` → `tracking.js` → `app.js` → `konto.js` oder `admin.js`.

Regeln für den Code:
- Ein Fehler beim Senden landet nur in der Konsole. Der Shop läuft immer weiter.
- Texte nur mit `textContent`, keine Inline-Skripte, keine Inline-Styles, keine neue Bibliothek. Die Content-Security-Policy bleibt.
- Die Statistik zählt in der Datenbank. Supabase liefert sonst höchstens 1000 Zeilen, und die Zahlen wären falsch.

## 8. Tests

| Test | Erwartet |
|---|---|
| Ablehnen, dann durch den Shop klicken | keine Zeile in `tracking_events` |
| Annehmen, dann je ein Ereignis auslösen | jedes Ereignis genau einmal |
| Widerruf, dann weiterklicken | keine neue Zeile |
| Als Admin angemeldet, Annehmen | keine Zeile |
| Ohne Login und als Kunde `admin.html` | kein Statistik-Tab, keine Daten |
| F12 > Netzwerk vor dem Ja | keine Anfrage an `tracking_events` |
| Prüfskript mit dem Publishable Key | Lesen liefert nichts, Löschen löscht nichts, falscher Name und zu lange Werte werden abgelehnt, ein gültiges Ereignis klappt |
| Simulator mit 200 Sitzungen | Statistik zeigt die erwarteten Kennzahlen |
| Erster Besuch, alle Anfragen | nur die eigene Seite und Supabase |

## 9. Grenzen

- **Jeder kann Ereignisse eintragen.** Der Publishable Key steht öffentlich in `supabase-config.js`. Wer ihn kennt, kann ohne den Shop Ereignisse senden. Die Prüfregeln begrenzen, was eingetragen werden kann (nur 6 Namen, kurze Werte, nur echte Artikelnummern). Sie verhindern aber nicht, dass jemand viele erfundene Ereignisse schickt. Die Statistik ist darum ein Anhaltspunkt, kein Beweis.
- **Wer ablehnt, fehlt.** Die Zahlen zeigen nur Besucher mit Ja. Sie sind eine Untergrenze.
- **Sitzungen sind keine Personen.** Wer mit Handy und Laptop kommt, zählt doppelt. Wer nach 30 Minuten weitermacht, zählt als neue Sitzung.
- **Werbeblocker** können die Anfragen an Supabase blockieren.
