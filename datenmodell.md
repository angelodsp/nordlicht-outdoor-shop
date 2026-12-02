# Datenmodell Nordlicht Outdoor

Demo-Shop im Kurs, alle Daten erfunden. Stand: 02.12.2026.

Dieses Dokument ist der Plan für die Datenbank des Shops. Änderungen am Datenmodell kommen zuerst hierher, dann in die Datenbank.

Grundlage: Steckbrief, Produktseiten, Warenkorb und Demo-Bestellung. Seit 02.12.2026 dazu: Login, Registrierung und Rechte (Abschnitte 5 und 6). Tracking folgt.

Umsetzung für Supabase: `supabase/schema.sql` (Tabellen, Schlüssel, Prüfregeln, Rechte) und `supabase/seed.sql` (Produkte). Beide Dateien dürfen mehrfach laufen. `seed.sql` legt nur fehlende Produkte an; vorhandene Produkte (z. B. vom Admin geänderte Preise oder deaktivierte Produkte) bleiben unverändert.

## 1. Überblick

| Tabelle | Inhalt | Quelle im Shop |
|---|---|---|
| `products` | Produkte | Produktseiten |
| `profiles` | Kundenprofile mit Name und Lieferadresse | Kundenkonto, angelegt bei der Registrierung |
| `orders` | Bestellungen | Warenkorb und Demo-Bestellung |
| `order_items` | Bestellpositionen: welches Produkt, wie viel, zu welchem Preis | Warenkorb |

Passwörter stehen in keiner dieser Tabellen. Konten mit E-Mail-Adresse und Passwort verwaltet der Login-Dienst der Datenbank (Supabase Auth, Tabelle `auth.users`).

Bleibt im Browser: der Warenkorb bis zur Bestellung. Bilder bleiben Dateien im Projekt; in der Tabelle stehen nur Pfad und Alternativtext.

## 2. ER-Diagramm

```mermaid
erDiagram
    profiles ||--o{ orders : "gibt auf"
    orders ||--|{ order_items : "enthält"
    products ||--o{ order_items : "steckt in"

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
```

Linienenden: Zwei Striche heißen genau eins, Kreis mit Krähenfuß keins oder viele, Strich mit Krähenfuß eins oder viele. Am Kasten steht das Höchstens, davor das Mindestens.

Beziehungen:
- Kundenprofil zu Bestellungen: 1 : n. Ein Kunde gibt keine oder viele Bestellungen auf, jede Bestellung gehört zu genau einem Kunden. Fremdschlüssel `orders.customer_id`.
- Bestellungen zu Produkten: n : m. Aufgelöst über die Zwischentabelle `order_items`: Eine Bestellung hat eine oder viele Positionen, ein Produkt steckt in keiner oder vielen Positionen. Fremdschlüssel `order_id` und `product_id`.

Dazu kommt die Verbindung zum Login-Dienst: Login-Konto zu Kundenprofil 1 : 1. `profiles.id` ist zugleich Fremdschlüssel auf `auth.users.id`.

Beim Löschen:
- Wird ein Login-Konto gelöscht, wird sein Kundenprofil mitgelöscht (Kaskade). Hat das Profil Bestellungen, greift die nächste Regel, und das Konto lässt sich nicht löschen.
- Ein Kundenprofil mit Bestellungen kann nicht gelöscht werden (verhindern).
- Wird eine Bestellung gelöscht, werden ihre Positionen mitgelöscht (Kaskade).
- Ein Produkt, das in Bestellungen steckt, kann nicht gelöscht werden (verhindern); es wird stattdessen auf `active` = falsch gesetzt.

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

## 4. Normalisierung geprüft

| Prüffrage | Antwort im Datenmodell |
|---|---|
| Steht in einer Zelle mehr als ein Wert, als Liste oder zusammengesetzt? | Nein. Vor- und Nachname stehen getrennt, die Adresse in Straße, Postleitzahl und Ort; jedes Produkt einer Bestellung hat eine eigene Zeile in `order_items`. Straße und Hausnummer bleiben zusammen, weil der Shop sie nie getrennt braucht. Ausnahme mit Absicht: `details` sammelt technische Daten, die nur angezeigt und nicht ausgewertet werden. |
| Steht dieselbe Angabe in mehreren Zeilen? | Nein. Name und Adresse stehen nur in `profiles`, Produktname und Preis nur in `products`. Ausnahmen mit Absicht: `unit_price_cents` (Preis beim Kauf), `shipping_cents` und `total_cents` (wie ein Beleg). |
| Hängt eine Spalte nur an einem Teil des Schlüssels? | Nein. In `order_items` hängen `quantity` und `unit_price_cents` an Bestellung und Produkt zusammen; Produktname und Preis stehen in `products`. |
| Hängt eine Spalte an einer anderen Spalte statt am Schlüssel? | Nein. Name und Adresse gehören zum Kunden und stehen in `profiles`; die Bestellung kennt den Kunden nur über `customer_id`. |

## 5. Rechte (Zeilenschutz)

Jede Tabelle hat Zeilenschutz (Row Level Security). Die Datenbank prüft bei jeder Anfrage, welche Zeilen jemand sehen oder ändern darf. Zusätzlich sind die Rechte pro Tabelle ausdrücklich vergeben (`grant`), alles andere ist entzogen.

| Tabelle | Besucher (`anon`) | Angemeldet (`authenticated`) | Admin |
|---|---|---|---|
| `products` | aktive lesen | aktive lesen | alle lesen, anlegen, ändern, löschen |
| `profiles` | – | eigenes lesen; Name und Adresse ändern | alle lesen |
| `orders` | – | eigene lesen | alle lesen |
| `order_items` | – | Positionen eigener Bestellungen lesen | alle lesen |

- Admin ist, wer in `profiles.role` den Wert `admin` hat. Die Rolle steht nur dort.
- Die Rolle wird nur im SQL Editor vergeben: `update public.profiles set role = 'admin' where id = '…';`. Angemeldete dürfen nur die Spalten `first_name`, `last_name`, `street`, `postal_code` und `city` ändern, nie `role`.
- Die Admin-Prüfung ist die Funktion `private.is_admin()`. Das Schema `private` ist nicht über die API erreichbar.
- Bestellungen legt im Demo-Shop niemand über die API an; die Demo-Bestellung sendet keine Daten.

## 6. Registrierung

- Beim Registrieren legt ein Trigger auf `auth.users` das Profil an (Funktion `private.handle_new_user()`).
- Vor- und Nachname kommen aus den Registrierungsangaben: `supabase.auth.signUp({ email, password, options: { data: { first_name, last_name } } })`.
- Fehlt ein Name, bleibt das Feld leer (`''`). Ist ein Name länger als 100 Zeichen, kürzt der Trigger ihn auf 100. Die Registrierung scheitert nie am Trigger; den Namen trägt man in „Mein Konto“ nach.
- Die Längengrenzen in `profiles` verhindern, dass jemand über Registrierung oder „Mein Konto“ beliebig lange Texte speichert.
- Neue Profile haben immer die Rolle `kunde`.

## 7. Prüfliste

- [x] Jede Tabelle hat einen Primärschlüssel.
- [x] Beziehungen laufen über Fremdschlüssel; n : m über die Zwischentabelle `order_items`.
- [x] Geld in Cent als ganze Zahl, Zeitpunkte mit Zeitzone, Postleitzahl als Text.
- [x] Normalisiert bis zur 3. Normalform (Abschnitt 4); Ausnahmen mit Absicht: Preis beim Kauf, Versand und Summe.
- [x] Keine Passwörter in unseren Tabellen.
- [x] Für jede Beziehung ist festgelegt, was beim Löschen passiert.
- [x] Jede Linie im ER-Diagramm in beide Richtungen gelesen.
- [x] Zeilenschutz auf allen Tabellen, Rechte ausdrücklich vergeben (Abschnitt 5).

## 8. Erledigt und offen

Erledigt am 02.12.2026:
- Login: `profiles.id` ist die ID des Login-Kontos (1 : 1); beim Registrieren legt die Datenbank das Profil automatisch an (Abschnitt 6).
- Rechte: Rollen-Matrix in Abschnitt 5; die Rolle `admin` wird im SQL Editor vergeben.
- Beispieldaten: Produkte aus den Produktseiten in `supabase/seed.sql`.

Offen:
- Beispieldaten: erfundene Testkunden mit E-Mail-Adressen auf `example.org`.
- Tracking: eine eigene Tabelle für die Ereignisse der Statistik, ohne Kunden-ID und ohne Namen.
- Bilder: Die Pfade folgen der Musterlösung von Tag 46 (`website/bilder`); in diesem Projekt zeigen die Seiten noch Illustrationen, die Bilddateien fehlen noch.
- `details`: `jsonb` merkt sich die Reihenfolge der Angaben nicht. Soll der Shop die technischen Daten aus der Datenbank in fester Reihenfolge zeigen, braucht es eine Liste statt eines Objekts.
