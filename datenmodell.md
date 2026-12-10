# Datenmodell Nordlicht Outdoor

Demo-Shop im Kurs, alle Daten erfunden. Stand: 10.12.2026.

Dieses Dokument ist der Plan für die Datenbank des Shops. Änderungen am Datenmodell kommen zuerst hierher, dann in die Datenbank.

Grundlage: Steckbrief, Produktseiten, Warenkorb und Demo-Bestellung. Seit 02.12.2026 dazu: Login, Registrierung und Rechte (Abschnitte 5 und 6). Seit 04.12.2026 dazu: Tracking mit Einwilligung (Abschnitt 7), Plan in `implementierungsplan.md`. Seit 10.12.2026 dazu: Chatbot mit Protokoll, FAQ und Anfragen (Abschnitt 8), Regeln in `chatbot-regeln.md`.

Umsetzung für Supabase: `supabase/schema.sql` (Tabellen, Schlüssel, Prüfregeln, Rechte), `supabase/seed.sql` (Produkte) und `supabase/tracking.sql` (Tracking, läuft nach `schema.sql`), für den Chatbot `supabase/chat_protokoll.sql` und danach `supabase/chatbot.sql`. Alle Dateien dürfen mehrfach laufen. `seed.sql` legt nur fehlende Produkte an; vorhandene Produkte (z. B. vom Admin geänderte Preise oder deaktivierte Produkte) bleiben unverändert.

## 1. Überblick

| Tabelle | Inhalt | Quelle im Shop |
|---|---|---|
| `products` | Produkte | Produktseiten |
| `profiles` | Kundenprofile mit Name und Lieferadresse | Kundenkonto, angelegt bei der Registrierung |
| `orders` | Bestellungen | Warenkorb und Demo-Bestellung |
| `order_items` | Bestellpositionen: welches Produkt, wie viel, zu welchem Preis | Warenkorb |
| `tracking_events` | Ereignisse der Statistik, nur mit Einwilligung, ohne Personenbezug | Banner und `js/tracking.js` |
| `chat_protokoll` | eine Zeile je Aufruf von Claude: Kennzahlen, Kosten, ohne Login auch Frage und Antwort | Funktion `chat` |
| `faq` | häufige Fragen: Versand, Rückgabe, Kontakt; Wissen des Chatbots | Service-Bereich der Startseite |
| `anfragen` | Anfragen aus dem Kontaktformular im Chat | Chatfenster (`js/chat-widget.js`) |

Passwörter stehen in keiner dieser Tabellen. Konten mit E-Mail-Adresse und Passwort verwaltet der Login-Dienst der Datenbank (Supabase Auth, Tabelle `auth.users`).

Bleibt im Browser: der Warenkorb bis zur Bestellung, die Entscheidung im Banner und die Sitzungsnummer der Statistik. Bilder bleiben Dateien im Projekt; in der Tabelle stehen nur Pfad und Alternativtext.

## 2. ER-Diagramm

```mermaid
erDiagram
    profiles ||--o{ orders : "gibt auf"
    orders ||--|{ order_items : "enthält"
    products ||--o{ order_items : "steckt in"
    products |o--o{ tracking_events : "betrifft"

    profiles {
        uuid id PK "ID des Login-Kontos"
        text first_name
        text last_name
        text street "mit Hausnummer"
        text postal_code "5 Ziffern"
        text city
        text role "kunde oder admin"
        timestamptz created_at
    }
    products {
        text id PK "Artikelnummer, z. B. fjell-28"
        text name
        text category
        text description
        integer price_cents "Preis in Cent"
        text image_path
        text image_alt
        jsonb details
        boolean active
        timestamptz created_at
    }
    orders {
        bigint id PK "fortlaufend ab 1001"
        uuid customer_id FK
        text status "eingegangen, versendet, storniert"
        integer shipping_cents
        integer total_cents
        timestamptz created_at
    }
    order_items {
        bigint id PK
        bigint order_id FK
        text product_id FK
        integer quantity "1 bis 10"
        integer unit_price_cents "Preis zum Kaufzeitpunkt"
    }
    tracking_events {
        bigint id PK
        timestamptz created_at "setzt die Datenbank"
        uuid session_id "zufällig, je Besuch"
        text event_name "6 erlaubte Namen"
        text path "nur bei page_view"
        text product_id FK "nur bei Produkt-Ereignissen"
        integer value_cents "Wert in Cent"
    }
```

Linienenden: Zwei Striche heißen genau eins, Kreis mit Krähenfuß keins oder viele, Strich mit Krähenfuß eins oder viele. Am Kasten steht das Höchstens, davor das Mindestens.

Beziehungen:
- Kundenprofil zu Bestellungen: 1 : n. Ein Kunde gibt keine oder viele Bestellungen auf, jede Bestellung gehört zu genau einem Kunden. Fremdschlüssel `orders.customer_id`.
- Bestellungen zu Produkten: n : m. Aufgelöst über die Zwischentabelle `order_items`: Eine Bestellung hat eine oder viele Positionen, ein Produkt steckt in keiner oder vielen Positionen. Fremdschlüssel `order_id` und `product_id`.

- Produkte zu Ereignissen: 1 : n, auf der Produktseite freiwillig. Ein Ereignis betrifft kein oder genau ein Produkt (`page_view`, `view_cart` und `purchase` haben keins), ein Produkt steckt in keinem oder vielen Ereignissen. Fremdschlüssel `tracking_events.product_id`.

`tracking_events` hat bewusst keine Verbindung zu `profiles`: Die Statistik weiß nicht, wer etwas getan hat.

Dazu kommt die Verbindung zum Login-Dienst: Login-Konto zu Kundenprofil 1 : 1. `profiles.id` ist zugleich Fremdschlüssel auf `auth.users.id`.

Beim Löschen:
- Wird ein Login-Konto gelöscht, wird sein Kundenprofil mitgelöscht (Kaskade). Hat das Profil Bestellungen, greift die nächste Regel, und das Konto lässt sich nicht löschen.
- Ein Kundenprofil mit Bestellungen kann nicht gelöscht werden (verhindern).
- Wird eine Bestellung gelöscht, werden ihre Positionen mitgelöscht (Kaskade).
- Ein Produkt, das in Bestellungen steckt, kann nicht gelöscht werden (verhindern); es wird stattdessen auf `active` = falsch gesetzt.
- Wird ein Produkt gelöscht, werden seine Ereignisse mitgelöscht (Kaskade). Sie sind ohne das Produkt wertlos und sollen das Löschen nicht blockieren.
- Ereignisse löscht die Datenbank selbst, sobald sie älter als 30 Tage sind (Abschnitt 7).

## 3. Tabellen

Datentypen: `text` Text, `integer` ganze Zahl, `bigint` große ganze Zahl, `boolean` wahr oder falsch, `timestamptz` Zeitpunkt mit Zeitzone, `uuid` zufällige Kennung, `jsonb` mehrere Angaben als Name und Wert.

### products (Produkte)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | text | Primärschlüssel; Artikelnummer wie `data-id` im HTML; nur Kleinbuchstaben, Ziffern und Bindestriche | `fjell-28` |
| `name` | text | Pflicht | Wanderrucksack Fjell 28 |
| `category` | text | Pflicht; wie `data-category` im HTML | `rucksaecke` |
| `description` | text | freiwillig; Kurztext der Produktseite | 28 Liter, wasserabweisend und angenehm leicht. … |
| `price_cents` | integer | Pflicht, mindestens 0; Preis in Cent | 8990 (= 89,90 €) |
| `image_path` | text | Pflicht; Pfad zur Bilddatei im Projekt | `bilder/wanderrucksack-fjell-28.webp` |
| `image_alt` | text | Pflicht; Alternativtext | Wanderrucksack Fjell 28, dunkelblau, mit Fronttasche |
| `details` | jsonb | Pflicht, Standard leer; technische Daten als Name und Wert | {"Volumen": "28 Liter", "Gewicht": "1,1 kg", …} |
| `active` | boolean | Pflicht, Standard wahr; nur aktive Produkte erscheinen im Shop | wahr |
| `created_at` | timestamptz | Pflicht, Standard: jetzt | wird automatisch gesetzt |

### profiles (Kundenprofile)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | uuid | Primärschlüssel; dieselbe ID wie das Login-Konto, Fremdschlüssel auf `auth.users.id` | vergibt der Login-Dienst |
| `first_name` | text | Pflicht, Standard leer, höchstens 100 Zeichen; leer (`''`), wenn die Registrierung keinen Vornamen liefert | Mia |
| `last_name` | text | Pflicht, Standard leer, höchstens 100 Zeichen; leer (`''`), wenn die Registrierung keinen Nachnamen liefert | Beispiel |
| `street` | text | freiwillig, für die Lieferung; Straße mit Hausnummer; höchstens 200 Zeichen | Musterweg 1 |
| `postal_code` | text | genau 5 Ziffern; Text, damit die führende Null bleibt | 01099 |
| `city` | text | freiwillig, höchstens 100 Zeichen | Dresden |
| `role` | text | Pflicht: `kunde` oder `admin`, Standard `kunde`; nur im SQL Editor änderbar (Abschnitt 5) | kunde |
| `created_at` | timestamptz | Pflicht, Standard: jetzt | wird automatisch gesetzt |

Nicht gespeichert: Passwort, Geburtsdatum, Telefonnummer.

### orders (Bestellungen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel; Bestellnummer, fortlaufend ab 1001, vergibt die Datenbank | 1001 |
| `customer_id` | uuid | Pflicht; Fremdschlüssel auf `profiles.id`; ein Profil mit Bestellungen kann nicht gelöscht werden | ID von Mia Beispiel |
| `status` | text | Pflicht: `eingegangen`, `versendet` oder `storniert`, Standard `eingegangen` | versendet |
| `shipping_cents` | integer | Pflicht, mindestens 0; Versand zum Bestellzeitpunkt | 490 |
| `total_cents` | integer | Pflicht, mindestens 0; Warenwert plus Versand | 2980 |
| `created_at` | timestamptz | Pflicht, Standard: jetzt | wird automatisch gesetzt |

Versand: 4,90 €, ab 50 € Warenwert versandkostenfrei, wie im Warenkorb angegeben. Beispiel: eine Trinkflasche Tind zu 2490 Cent plus 490 Cent Versand ergibt `total_cents` = 2980.

### order_items (Bestellpositionen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, vergibt die Datenbank | 1 |
| `order_id` | bigint | Pflicht; Fremdschlüssel auf `orders.id`; wird mit der Bestellung gelöscht | 1001 |
| `product_id` | text | Pflicht; Fremdschlüssel auf `products.id`; ein Produkt in Bestellungen kann nicht gelöscht werden | `fjell-28` |
| `quantity` | integer | Pflicht, 1 bis 10 | 1 |
| `unit_price_cents` | integer | Pflicht, mindestens 0; Preis zum Kaufzeitpunkt | 8990 |

`order_id` und `product_id` sind zwei eigene Spalten und zusammen eindeutig: Jedes Produkt steht je Bestellung nur einmal, mehrere Stück stehen in `quantity`.

### tracking_events (Ereignisse der Statistik)

Nur mit Einwilligung im Banner. Ohne Namen, ohne E-Mail, ohne IP-Adresse, ohne Konto-ID, ohne Bestellnummer.

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, vergibt die Datenbank | 1 |
| `created_at` | timestamptz | Pflicht, Standard: jetzt; setzt nur die Datenbank, der Browser darf sie nicht senden | wird automatisch gesetzt |
| `session_id` | uuid | Pflicht; Zufallszahl aus dem Browser, neu nach 30 Minuten ohne Aktivität | 3f1c…-4…-… |
| `event_name` | text | Pflicht: `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart` oder `purchase` | `add_to_cart` |
| `path` | text | nur bei `page_view` Pflicht, sonst leer; relativ zur Startseite, Kleinbuchstaben, Ziffern, Bindestriche und `/`, endet auf `.html`, höchstens 100 Zeichen | `produkte/regenjacke-fonna.html` |
| `product_id` | text | bei `view_item`, `add_to_cart` und `remove_from_cart` Pflicht, sonst leer; Format wie `products.id`, höchstens 50 Zeichen; Fremdschlüssel auf `products.id` | `fonna` |
| `value_cents` | integer | bei allen außer `page_view` Pflicht, sonst leer; 0 bis 1.000.000 | 12900 |

Was `value_cents` je Ereignis bedeutet:

| Ereignis | `value_cents` |
|---|---|
| `view_item` | Preis des Produkts |
| `add_to_cart` | Preis des Produkts (ein Stück je Klick) |
| `remove_from_cart` | Preis × Menge der entfernten Position |
| `view_cart` | Warenwert im Warenkorb |
| `purchase` | Warenwert vor dem Leeren, ohne Versand |

## 4. Normalisierung geprüft

| Prüffrage | Antwort im Datenmodell |
|---|---|
| Steht in einer Zelle mehr als ein Wert, als Liste oder zusammengesetzt? | Nein. Vor- und Nachname stehen getrennt, die Adresse in Straße, Postleitzahl und Ort; jedes Produkt einer Bestellung hat eine eigene Zeile in `order_items`. Straße und Hausnummer bleiben zusammen, weil der Shop sie nie getrennt braucht. Ausnahme mit Absicht: `details` sammelt technische Daten, die nur angezeigt und nicht ausgewertet werden. |
| Steht dieselbe Angabe in mehreren Zeilen? | Nein. Name und Adresse stehen nur in `profiles`, Produktname und Preis nur in `products`. Ausnahmen mit Absicht: `unit_price_cents` (Preis beim Kauf), `shipping_cents` und `total_cents` (wie ein Beleg); `tracking_events.value_cents` (Wert zum Zeitpunkt des Ereignisses, auch wenn sich der Preis später ändert). Der Produktname steht nicht in `tracking_events`, nur die Artikelnummer. |
| Hängt eine Spalte nur an einem Teil des Schlüssels? | Nein. In `order_items` hängen `quantity` und `unit_price_cents` an Bestellung und Produkt zusammen; Produktname und Preis stehen in `products`. |
| Steht in `anfragen.name` mehr als ein Wert? | Ja, mit Absicht: Vor- und Nachname in einem Feld, wie die Person ihn eingibt. Er dient nur der Anrede in der Antwort, wird nie sortiert oder ausgewertet und hängt an keinem Konto. Die Anfrage ist ein Beleg wie eine E-Mail. |
| Hängt eine Spalte an einer anderen Spalte statt am Schlüssel? | Nein. Name und Adresse gehören zum Kunden und stehen in `profiles`; die Bestellung kennt den Kunden nur über `customer_id`. |

## 5. Rechte (Zeilenschutz)

Jede Tabelle hat Zeilenschutz (Row Level Security). Die Datenbank prüft bei jeder Anfrage, welche Zeilen jemand sehen oder ändern darf. Zusätzlich sind die Rechte pro Tabelle ausdrücklich vergeben (`grant`), alles andere ist entzogen.

| Tabelle | Besucher (`anon`) | Angemeldet (`authenticated`) | Admin |
|---|---|---|---|
| `products` | aktive lesen | aktive lesen | alle lesen, anlegen, ändern, löschen |
| `profiles` | – | eigenes lesen; Name und Adresse ändern | alle lesen |
| `orders` | – | eigene lesen | alle lesen |
| `order_items` | – | Positionen eigener Bestellungen lesen | alle lesen |
| `tracking_events` | eintragen (nur die 5 gesendeten Spalten) | eintragen (nur die 5 gesendeten Spalten) | nicht eintragen; alle lesen und löschen |
| `chat_protokoll` | – | – | alle lesen |
| `faq` | aktive lesen | aktive lesen | alle lesen; ändern im Table Editor |
| `anfragen` | – | – | alle lesen, nur `status` ändern |

- Admin ist, wer in `profiles.role` den Wert `admin` hat. Die Rolle steht nur dort.
- Die Rolle wird nur im SQL Editor vergeben: `update public.profiles set role = 'admin' where id = '…';`. Angemeldete dürfen nur die Spalten `first_name`, `last_name`, `street`, `postal_code` und `city` ändern, nie `role`.
- Die Admin-Prüfung ist die Funktion `private.is_admin()`. Das Schema `private` ist nicht über die API erreichbar.
- Bestellungen legt im Demo-Shop niemand über die API an; die Demo-Bestellung sendet keine Daten.
- `tracking_events`: Besucher und Kunden dürfen nur eintragen, nichts lesen, auch nicht die eigenen Einträge. Darum trägt der Browser ohne `.select()` ein. Der Admin wird nicht gezählt: Die Datenbank lehnt seine Einträge ab.

## 6. Registrierung

- Beim Registrieren legt ein Trigger auf `auth.users` das Profil an (Funktion `private.handle_new_user()`).
- Vor- und Nachname kommen aus den Registrierungsangaben: `supabase.auth.signUp({ email, password, options: { data: { first_name, last_name } } })`.
- Fehlt ein Name, bleibt das Feld leer (`''`). Ist ein Name länger als 100 Zeichen, kürzt der Trigger ihn auf 100. Die Registrierung scheitert nie am Trigger; den Namen trägt man in „Mein Konto“ nach.
- Die Längengrenzen in `profiles` verhindern, dass jemand über Registrierung oder „Mein Konto“ beliebig lange Texte speichert.
- Neue Profile haben immer die Rolle `kunde`.

## 7. Tracking

- Gezählt wird nur nach dem Ja im Banner. Vorher sendet und speichert der Browser nichts außer der Entscheidung selbst (`nordlicht-einwilligung`, ohne Kennung).
- Messplan, Kennzahlen und Grenzen stehen in `implementierungsplan.md`.
- Löschen nach 30 Tagen: Der Cron-Auftrag `tracking-events-30-tage` (Supabase Cron, `pg_cron`) löscht jede Stunde alle Ereignisse, die älter als 30 Tage sind. Stündlich statt täglich, damit kein Ereignis länger als 30 Tage und eine Stunde bleibt.
- Statistik: Die Funktion `tracking_statistik()` zählt in der Datenbank und gibt nur Summen zurück (`jsonb`). Sie läuft mit den Rechten des Aufrufers (`security invoker`) und bricht für alle außer dem Admin mit Fehler 42501 ab. Ausführen dürfen sie nur Angemeldete.
- Simulierte Daten (Prüfskripte in `werkzeuge/`) haben Sitzungsnummern, die mit `00000000-0000-4000-` beginnen, und lassen sich so getrennt von echten Besuchen löschen.
- Grenze: Mit dem öffentlichen Publishable Key kann jeder Ereignisse eintragen. Die Prüfregeln begrenzen das, verhindern es nicht.

## 8. Chatbot

Weg einer Frage: Chatfenster → Funktion `chat` (Supabase Edge Function) → Claude bei Anthropic → zurück. Regeln und Systemanweisung in `chatbot-regeln.md`.

Die drei Tabellen sind nicht über Fremdschlüssel mit den anderen verbunden. `anfragen.gespraech_id` und `chat_protokoll.gespraech_id` tragen dieselbe zufällige Gesprächsnummer; das ist ein Hinweis zum Nachsehen, kein Schlüssel, denn ein Gespräch hat viele Protokollzeilen.

```mermaid
erDiagram
    chat_protokoll }o..o| anfragen : "gleiche gespraech_id"

    chat_protokoll {
        bigint id PK
        timestamptz erstellt_am
        uuid gespraech_id "zufällig, je Gespräch"
        integer nachricht_nr
        text art "chat oder vorschlag"
        text status "ok, abgeschnitten, abgelehnt, ..."
        text modell
        integer tokens_eingabe
        integer tokens_ausgabe
        numeric kosten_usd
        text frage "nur ohne Login, 30 Tage"
        text antwort "nur ohne Login, 30 Tage"
    }
    faq {
        bigint id PK
        text thema "eindeutig, z. B. versand"
        text frage
        text antwort
        integer reihenfolge
        boolean aktiv
        timestamptz erstellt_am
    }
    anfragen {
        bigint id PK
        timestamptz erstellt_am
        uuid gespraech_id "kann leer sein"
        text name
        text email
        text anliegen "10 bis 1000 Zeichen"
        text seite
        text status "offen oder erledigt"
        timestamptz erledigt_am "setzt die Datenbank"
    }
```

### chat_protokoll (Chat-Protokoll)

Eine Zeile je Aufruf von Claude, auch bei Fehlern. Schreibt nur die Funktion `chat` mit dem Secret Key. Alle Spalten mit Kommentaren in `supabase/chat_protokoll.sql`; neu am 10.12.2026:

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `art` | text | Pflicht, Standard `chat`: `chat` (Antwort im Chatfenster) oder `vorschlag` (Antwortvorschlag in der Verwaltung) | `chat` |
| `status` | text | zusätzlich erlaubt: `abgelehnt` (Claude lehnt die Antwort ab) | `ok` |

- Ist ein Kunde angemeldet, bleiben `frage` und `antwort` leer, weil darin Bestelldaten stehen können. Bei `vorschlag` ebenso.
- Texte löscht die Datenbank nach 30 Tagen (Trigger), Kennzahlen bleiben.

### faq (Häufige Fragen)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, vergibt die Datenbank | 1 |
| `thema` | text | Pflicht, eindeutig; Kleinbuchstaben, Ziffern und Bindestriche | `versand` |
| `frage` | text | Pflicht, 1 bis 300 Zeichen | Was kostet der Versand und wie lange dauert er? |
| `antwort` | text | Pflicht, 1 bis 1000 Zeichen | Der Versand kostet 4,90 €, ab 50 € … |
| `reihenfolge` | integer | Pflicht, Standard 0; kleinere Zahl zuerst | 10 |
| `aktiv` | boolean | Pflicht, Standard wahr; nur aktive sind öffentlich | wahr |
| `erstellt_am` | timestamptz | Pflicht, Standard: jetzt | wird automatisch gesetzt |

Startwerte: `versand`, `rueckgabe`, `kontakt` aus dem Service-Bereich der Startseite (bisher in der Systemanweisung).

### anfragen (Kontaktformular)

| Spalte | Datentyp | Regel | Beispiel |
|---|---|---|---|
| `id` | bigint | Primärschlüssel, vergibt die Datenbank | 1 |
| `erstellt_am` | timestamptz | Pflicht, Standard: jetzt | wird automatisch gesetzt |
| `gespraech_id` | uuid | freiwillig; Gesprächsnummer des Chats | 3f1c…-4…-… |
| `name` | text | Pflicht, 2 bis 100 Zeichen (Ausnahme vom atomaren Wert, Abschnitt 4) | Mia Beispiel |
| `email` | text | Pflicht, höchstens 254 Zeichen, Form `…@….…` | mia@example.org |
| `anliegen` | text | Pflicht, 10 bis 1000 Zeichen | Meine Bestellung ist noch nicht da. |
| `seite` | text | freiwillig; Pfad ab `/`, höchstens 200 Zeichen | `/produkte/regenjacke-fonna.html` |
| `status` | text | Pflicht, Standard `offen`: `offen` oder `erledigt` | `offen` |
| `erledigt_am` | timestamptz | setzt die Datenbank beim Wechsel auf `erledigt`, leer bei `offen` | wird automatisch gesetzt |

- Schreiben nur die Funktion `chat` nach Prüfung der Eingaben (Secret Key). Besucher dürfen weder lesen noch direkt schreiben.
- Löschen: Bei jeder neuen Anfrage löscht die Datenbank alle Anfragen, die seit mehr als 30 Tagen erledigt sind (Trigger).

### Auswertungen für die Verwaltung

Views mit `security_invoker`: Sie laufen mit den Rechten des Aufrufers, also zählen nur für Admins. Besucher dürfen sie nicht abfragen.

| View | Inhalt |
|---|---|
| `chat_admin_uebersicht` | eine Zeile: Kosten heute und im Monat, Hochrechnung, je Gespräch (Durchschnitt, teuerstes), Tokens für Eingabe, Ausgabe und Cache, Fehlerquote, offene Anfragen |
| `chat_admin_gespraeche` | Gespräche im laufenden Monat, teuerste zuerst |
| `chat_kosten_je_gespraech`, `chat_kosten_je_tag` | aus der Vorlage, für den Table Editor |

### Wer liest was mit welchem Schlüssel

| Daten | Schlüssel in der Funktion `chat` |
|---|---|
| aktive Produkte und FAQ | Publishable Key, Regeln wie für Besucher |
| eigene Bestellungen | Publishable Key plus Login-Token des Kunden; RLS liefert nur seine, zusätzlich Filter auf die eigene ID |
| Rolle und Anfrage beim Antwortvorschlag | Publishable Key plus Login-Token des Admins |
| Protokoll schreiben, Anfrage speichern | Secret Key |

## 9. Prüfliste

- [x] Jede Tabelle hat einen Primärschlüssel.
- [x] Beziehungen laufen über Fremdschlüssel; n : m über die Zwischentabelle `order_items`.
- [x] Geld in Cent als ganze Zahl, Zeitpunkte mit Zeitzone, Postleitzahl als Text.
- [x] Normalisiert bis zur 3. Normalform (Abschnitt 4); Ausnahmen mit Absicht: Preis beim Kauf, Versand und Summe.
- [x] Keine Passwörter in unseren Tabellen.
- [x] Für jede Beziehung ist festgelegt, was beim Löschen passiert.
- [x] Jede Linie im ER-Diagramm in beide Richtungen gelesen.
- [x] Zeilenschutz auf allen Tabellen, Rechte ausdrücklich vergeben (Abschnitt 5).
- [x] Tracking ohne Personenbezug: keine Verbindung zu `profiles`, keine IP, keine Konto-ID; Zeit setzt die Datenbank; Löschen nach 30 Tagen (Abschnitt 7).
- [x] Chatbot: Zeilenschutz auf `chat_protokoll`, `faq` und `anfragen`; Auswertungen mit `security_invoker`; Löschfristen für Texte und erledigte Anfragen (Abschnitt 8).

## 10. Erledigt und offen

Erledigt am 02.12.2026:
- Login: `profiles.id` ist die ID des Login-Kontos (1 : 1); beim Registrieren legt die Datenbank das Profil automatisch an (Abschnitt 6).
- Rechte: Rollen-Matrix in Abschnitt 5; die Rolle `admin` wird im SQL Editor vergeben.
- Beispieldaten: Produkte aus den Produktseiten in `supabase/seed.sql`.

Erledigt am 04.12.2026:
- Tracking: Tabelle `tracking_events`, Rechte, Prüfregeln und Löschen nach 30 Tagen (Abschnitte 3, 5 und 7).
- Statistik: Funktion `tracking_statistik()` in `supabase/tracking.sql`, zählt in der Datenbank, nur für den Admin (Abschnitt 7).

Erledigt am 10.12.2026:
- Chatbot: `chat_protokoll.art`, Tabellen `faq` und `anfragen`, Auswertungen für die Verwaltung (Abschnitt 8).

Offen:
- Beispieldaten: erfundene Testkunden mit E-Mail-Adressen auf `example.org`.
- Bilder: Die Pfade folgen der Musterlösung von Tag 46 (`website/bilder`); in diesem Projekt zeigen die Seiten noch Illustrationen, die Bilddateien fehlen noch.
- `details`: `jsonb` merkt sich die Reihenfolge der Angaben nicht. Soll der Shop die technischen Daten aus der Datenbank in fester Reihenfolge zeigen, braucht es eine Liste statt eines Objekts.
