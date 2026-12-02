# Nordlicht Outdoor

## Projekt
Demo-Shop „Nordlicht Outdoor“, Onlineshop für Wanderausrüstung für Tageswanderer. Alle Produkte, Preise und Daten sind erfunden. Keine echten personenbezogenen Daten verwenden.

## Arbeitsweise
- Knapp, sachlich, auf Deutsch.
- Bei Unklarheiten zuerst nachfragen, nicht raten.
- Gestaltungsentscheidungen in einem Satz begründen.

## Stil
Klar, natürlich, ruhig.

## Farben
- Nachtblau `#1B3A5C` für Logo, Kopfbereich und Überschriften.
- Tannengrün `#1F6F5C` nur für Buttons und Links.
- Hellgrau `#F7F7F5` als Hintergrund.
- `#222222` für Text.

## Schrift
Genau eine Schriftart, lokal aus `website/fonts/`. Nichts von fremden Servern laden.

## Pflicht
- Kontrast nach WCAG AA.
- Preise immer mit dem Hinweis „inkl. MwSt., zzgl. Versand“.
- Oben auf jeder Seite der Hinweis „Demo-Shop: keine echten Bestellungen“.

## Shop-Texte
Kurz und freundlich, Kunden mit „du“ ansprechen.

## Struktur
- HTML: `website/index.html`
- CSS: `website/css/style.css`
- JavaScript: `website/js/app.js`
- Schriften: `website/fonts/`
- Produktseiten: `website/produkte/`
- Warenkorb: `website/warenkorb.html`
- Favicon: `website/icons/` (SVG als Vorlage, PNGs daraus erzeugt; auf jeder Seite im `<head>` eingebunden)
- Supabase-Bibliothek: `website/js/vendor/supabase-2.120.0.js` (supabase-js, feste Version, lokal statt CDN; Lizenz daneben in `supabase-js-2.120.0-LICENSE.txt`)
- Supabase-Verbindung: `website/js/supabase-config.js` (Project URL und Publishable Key)
- Datenbank-SQL: `supabase/schema.sql` (Tabellen, Regeln, Rechte) und `supabase/seed.sql` (Produkte)
- Datenmodell: `datenmodell.md` (Plan für die Datenbank: Tabellen, Spalten, Schlüssel, ER-Diagramm)
- Doku: `doku/datenmodell.html` (Datenmodell als Übersicht für Onboarding, externe Entwickler und Partner; gehört nicht zur Website)

## Mehrere Seiten
- Dateinamen klein, mit Bindestrich, Umlaute ausgeschrieben (ä → ae, ö → oe, ü → ue, ß → ss), keine Sonderzeichen. Beispiel: `trekkingstoecke-skarv.html`.
- Alle Seiten nutzen dieselbe `css/style.css` und `js/app.js`. Unterseiten verweisen mit relativen Pfaden (`../`).
- Seiten mit Produkten laden vor `js/app.js` zusätzlich `js/vendor/supabase-2.120.0.js` und `js/supabase-config.js`, alle mit `defer`.
- Jede Seite hat dieselbe Content-Security-Policy. Verbindungen (`connect-src`) nur zur Supabase-Adresse; ändert sie sich, auf allen Seiten anpassen.
- Demo-Hinweis, Kopf, Menü und Fuß sind auf allen Seiten gleich. Wer sie ändert, ändert sie auf allen Seiten.
- Jede Seite hat einen eigenen `<title>`, eine eigene `meta description` und genau eine `<h1>`.
- Produktdaten kommen aus der Tabelle `products`, nur aktive Produkte. Startseite: Name und Preis. Produktseite: Name, Preis, Kurztext und technische Daten (Reihenfolge der Zeilen aus dem HTML, neue Angaben ans Ende).
- Die Werte im HTML bleiben als Vorlage für Seiten ohne JavaScript und Suchmaschinen stehen und sollen zur Datenbank passen. Name, Preis und `data-*`-Attribute auf Karte und Produktseite müssen übereinstimmen.
- Inaktive Produkte: Auf der Startseite verschwindet die Karte, auf der Produktseite erscheint ein Hinweis und der Button bleibt gesperrt.
- Jede Unterseite hat einen sichtbaren Weg zurück zur Übersicht.
- Neue Seiten werden von der Startseite aus verlinkt.

## Warenkorb
- Gespeichert nur im `localStorage` unter dem Schlüssel `nordlicht-warenkorb`, nur Artikel (`id`, `name`, `preisCent`, `menge`), nie persönliche Daten.
- Erst beim ersten Hineinlegen speichern. Ist der Warenkorb leer, wird der Schlüssel gelöscht.
- Name und Preis kommen aus den `data-*`-Attributen am `[data-product]`-Element; `app.js` setzt sie nach dem Laden aus der Datenbank. Keine Produktliste im JavaScript.
- „In den Warenkorb“ legt erst etwas hinein, wenn die Datenbank geantwortet hat. Antwortet sie nicht (nach spätestens 8 Sekunden), erscheint ein Hinweis und der Button bleibt gesperrt.
- Daten aus der Datenbank vor der Nutzung prüfen und nur mit `textContent` anzeigen, nie als HTML.
- Rechnen nur in ganzen Cent. Anzeige mit `Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })`, z. B. „19,99 €“.
- Daten aus dem Speicher vor der Nutzung prüfen und nur mit `textContent` anzeigen, nie als HTML.
- Rückmeldungen über die gemeinsame Meldung mit `role="status"`, damit Screenreader sie ansagen.
- Keine zusätzlichen Pakete oder Bibliotheken. Einzige Ausnahme: supabase-js als lokale Datei mit fester Version und Lizenz, nie über ein CDN.
- Die Demo-Bestellung sendet nie Daten, sie zeigt nur eine Bestätigung und leert den Warenkorb.

## Datenmodell
- Änderungen am Datenmodell kommen zuerst in `datenmodell.md`, dann in die Datenbank. Danach `doku/datenmodell.html` anpassen.
- Namen von Tabellen und Spalten klein, ohne Leerzeichen und Umlaute, Wörter mit Unterstrich (z. B. `price_cents`).
- Geld in Cent als ganze Zahl, Zeitpunkte mit Zeitzone (`timestamptz`), Postleitzahlen als Text.
- Normalisiert bis zur 3. Normalform: atomare Werte (z. B. Vor- und Nachname getrennt), jede Information an einer Stelle. Ausnahme mit Absicht: Werte, die beim Kauf galten (Preis, Versand, Summe), werden in der Bestellung festgehalten.
- Keine Passwörter in eigenen Tabellen; Konten verwaltet der Login-Dienst von Supabase (`auth.users`), das Profil in `profiles` hängt daran.
- Nur erfundene Beispieldaten, E-Mail-Adressen mit `example.org`.

## Sicherheit
API-Schlüssel, Passwörter und Zugangsdaten nie in den Code, sondern nur in eine `.env`-Datei, die in `.gitignore` steht.
- Ausnahme: Die Supabase Project URL und der Publishable Key (`sb_publishable_…`) sind öffentlich und stehen in `website/js/supabase-config.js`. Was man damit darf, regeln die Rechte (RLS) in der Datenbank.
- Der Secret Key (`sb_secret_…`, früher `service_role`) umgeht alle Rechte. Er kommt nie in die Website, nie ins Repository, nie in den Browser.

## Git
Nur nach ausdrücklicher Absprache einrichten oder committen.
