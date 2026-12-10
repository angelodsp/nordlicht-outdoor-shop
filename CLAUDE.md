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
- JavaScript: `website/js/app.js` (Menü, Produkte, Warenkorb, Ereignisse für die Statistik)
- Gemeinsamer Supabase-Client: `website/js/supabase-client.js` (`window.nordlichtDb`, speichert die Anmeldung; Menülink „Anmelden“/„Mein Konto“)
- Einwilligung und Tracking: `website/js/tracking.js` (Banner, `window.nordlichtTracking.ereignis()`; der ganze Tracking-Code steht nur hier)
- Konto: `website/anmelden.html`, `website/registrieren.html`, `website/konto.html` mit `website/js/konto.js`
- Verwaltung: `website/admin.html` mit `website/js/admin.js` (Produkte, Kunden, Statistik, Chatbot; nur Rolle `admin`, nicht im Menü, `noindex`)
- Datenschutz: `website/datenschutz.html` (Platzhalter, als Demo gekennzeichnet)
- Chatbot: `website/js/chat-widget.js` und `website/css/chat-widget.css` (Chatfenster unten rechts, auf jeder Seite), Funktion `supabase/functions/chat/index.ts` (liest Produkte und `faq` mit dem Publishable Key, eigene Bestellungen nur mit dem Login-Token; Secret Key nur für Protokoll und Anfragen), Protokoll `supabase/chat_protokoll.sql`, FAQ, Anfragen und Auswertungen `supabase/chatbot.sql` (nach `chat_protokoll.sql`), Testbestellung `supabase/testbestellung.sql` (Konto-ID nur im SQL Editor eintragen); Regeln und Testfragen in `chatbot-regeln.md` (Quelle von `SYSTEMANWEISUNG` und `SYSTEMANWEISUNG_VORSCHLAG`, dort zuerst ändern). Produkte, Preise und FAQ nie in die Systemanweisung. Der Claude-Schlüssel steht nur als Secret `ANTHROPIC_API_KEY` in Supabase.
- Schriften: `website/fonts/`
- Produktseiten: `website/produkte/`
- Warenkorb: `website/warenkorb.html`
- Favicon: `website/icons/` (SVG als Vorlage, PNGs daraus erzeugt; auf jeder Seite im `<head>` eingebunden)
- Supabase-Bibliothek: `website/js/vendor/supabase-2.120.0.js` (supabase-js, feste Version, lokal statt CDN; Lizenz daneben in `supabase-js-2.120.0-LICENSE.txt`)
- Supabase-Verbindung: `website/js/supabase-config.js` (Project URL und Publishable Key)
- Datenbank-SQL: `supabase/schema.sql` (Tabellen, Regeln, Rechte), `supabase/seed.sql` (Produkte), `supabase/tracking.sql` (Tracking, Cron, Statistik-Funktion; nach `schema.sql`) und `supabase/admin.sql` (macht ein Konto zum Admin; Adresse nur im SQL Editor eintragen)
- Prüfwerkzeuge: `werkzeuge/angriff_pruefen.py` (Rechte wie ein Angreifer, nur Publishable Key) und `werkzeuge/besucher_simulieren.py` (simulierte Besuche, Sitzungsnummern mit `00000000-0000-4000-`); nur Python-Standardbibliothek, gehören nicht zur Website
- Datenmodell: `datenmodell.md` (Plan für die Datenbank: Tabellen, Spalten, Schlüssel, ER-Diagramm)
- Tracking-Plan: `implementierungsplan.md` (Ziele, Kennzahlen, Messplan, Einwilligung, Datenfluss, Rollen, Tests, Grenzen)
- Doku: `doku/datenmodell.html` (Datenmodell als Übersicht für Onboarding, externe Entwickler und Partner; gehört nicht zur Website)
- Anleitungen: `doku/schritt-fuer-schritt.md` (Schritte in Supabase und Tests je Etappe) und `doku/tracking-anleitung.md` (Tracking zum Nachbauen, mit „Worauf achten“)

## Mehrere Seiten
- Dateinamen klein, mit Bindestrich, Umlaute ausgeschrieben (ä → ae, ö → oe, ü → ue, ß → ss), keine Sonderzeichen. Beispiel: `trekkingstoecke-skarv.html`.
- Alle Seiten nutzen dieselbe `css/style.css` und `js/app.js`. Unterseiten verweisen mit relativen Pfaden (`../`).
- Alle Seiten laden in dieser Reihenfolge, alle mit `defer`: `js/vendor/supabase-2.120.0.js`, `js/supabase-config.js`, `js/supabase-client.js`, `js/tracking.js`, `js/app.js`, danach je nach Seite `js/konto.js` oder `js/admin.js`, zuletzt `js/chat-widget.js`. Im `<head>` nach `css/style.css` auch `css/chat-widget.css`.
- Jede Seite hat dieselbe Content-Security-Policy. Verbindungen (`connect-src`) nur zur Supabase-Adresse; ändert sie sich, auf allen Seiten anpassen.
- Demo-Hinweis, Kopf, Menü und Fuß sind auf allen Seiten gleich. Wer sie ändert, ändert sie auf allen Seiten. Im Menü steht „Anmelden“ (`data-account-link`), im Fuß der Link „Datenschutz“ und der Button „Datenschutz-Einstellungen“ (`data-consent-open`).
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

## Konto und Verwaltung
- Anmelden und Registrieren über Supabase Auth. Passwörter sieht und speichert der Shop nie; mindestens 8 Zeichen.
- Die Rolle `admin` wird nur im SQL Editor vergeben (`supabase/admin.sql`). Die Verwaltung blendet nur die Oberfläche ein, geschützt sind die Daten durch RLS.
- Nach jedem Speichern mit `.select('id')` prüfen, ob genau eine Zeile geändert wurde. RLS blockiert leise mit 0 Zeilen.
- Fehlermeldungen auf Deutsch, über den Fehlercode zugeordnet.

## Tracking und Einwilligung
- Messplan, Kennzahlen und Grenzen stehen in `implementierungsplan.md`. Nur die 6 Ereignisse `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase`.
- Vor dem Ja im Banner wird nichts gezählt, gesendet oder gespeichert, außer der Entscheidung selbst (`localStorage` `nordlicht-einwilligung` = `ja`/`nein`, ohne Kennung).
- Erst nach dem Ja: `nordlicht-statistik-sitzung` mit zufälliger uuid, neu nach 30 Minuten ohne Aktivität. Widerruf: nichts mehr senden, Sitzungsnummer löschen.
- Ablehnen und Annehmen gleichwertig (gleich groß, gleich gestaltet), mit Tastatur bedienbar, auch bei 320 px. Die Banner-Texte nicht ändern.
- Keine Namen, keine E-Mail, keine IP, keine Konto-ID, keine Bestellnummer. Pfad relativ zur Startseite, ohne `?…` und `#…`.
- Eintragen ohne `.select()`. Fehler nur in der Konsole, der Shop läuft immer weiter. Ein angemeldeter Admin wird nicht gezählt.
- Neue Ereignisse nur über `window.nordlichtTracking.ereignis()` und erst nach einer Änderung an Messplan, `datenmodell.md` und den Prüfregeln in `tracking.sql`.
- Statistik nur über die Funktion `tracking_statistik()`: Die Datenbank zählt, nicht der Browser.
- Die Daten löscht die Datenbank nach 30 Tagen selbst (Cron-Auftrag `tracking-events-30-tage`).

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
