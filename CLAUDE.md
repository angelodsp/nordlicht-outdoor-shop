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
- Datenmodell: `datenmodell.md` (Plan für die Datenbank: Tabellen, Spalten, Schlüssel, ER-Diagramm)
- Doku: `doku/datenmodell.html` (Datenmodell als Übersicht für Onboarding, externe Entwickler und Partner; gehört nicht zur Website)

## Mehrere Seiten
- Dateinamen klein, mit Bindestrich, Umlaute ausgeschrieben (ä → ae, ö → oe, ü → ue, ß → ss), keine Sonderzeichen. Beispiel: `trekkingstoecke-skarv.html`.
- Alle Seiten nutzen dieselbe `css/style.css` und `js/app.js`. Unterseiten verweisen mit relativen Pfaden (`../`).
- Demo-Hinweis, Kopf, Menü und Fuß sind auf allen Seiten gleich. Wer sie ändert, ändert sie auf allen Seiten.
- Jede Seite hat einen eigenen `<title>`, eine eigene `meta description` und genau eine `<h1>`.
- Produktdaten stehen fest im HTML, keine Datendatei. Name, Preis und `data-*`-Attribute auf Karte und Produktseite müssen übereinstimmen.
- Jede Unterseite hat einen sichtbaren Weg zurück zur Übersicht.
- Neue Seiten werden von der Startseite aus verlinkt.

## Warenkorb
- Gespeichert nur im `localStorage` unter dem Schlüssel `nordlicht-warenkorb`, nur Artikel (`id`, `name`, `preisCent`, `menge`), nie persönliche Daten.
- Erst beim ersten Hineinlegen speichern. Ist der Warenkorb leer, wird der Schlüssel gelöscht.
- Name und Preis kommen aus den `data-*`-Attributen am `[data-product]`-Element. Keine Produktliste im JavaScript.
- Rechnen nur in ganzen Cent. Anzeige mit `Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })`, z. B. „19,99 €“.
- Daten aus dem Speicher vor der Nutzung prüfen und nur mit `textContent` anzeigen, nie als HTML.
- Rückmeldungen über die gemeinsame Meldung mit `role="status"`, damit Screenreader sie ansagen.
- Keine zusätzlichen Pakete oder Bibliotheken.
- Die Demo-Bestellung sendet nie Daten, sie zeigt nur eine Bestätigung und leert den Warenkorb.

## Datenmodell
- Änderungen am Datenmodell kommen zuerst in `datenmodell.md`, dann in die Datenbank. Danach `doku/datenmodell.html` anpassen.
- Namen von Tabellen und Spalten klein, ohne Leerzeichen und Umlaute, Wörter mit Unterstrich (z. B. `price_cents`).
- Geld in Cent als ganze Zahl, Zeitpunkte mit Zeitzone (`timestamptz`), Postleitzahlen als Text.
- Normalisiert bis zur 3. Normalform: atomare Werte (z. B. Vor- und Nachname getrennt), jede Information an einer Stelle. Ausnahme mit Absicht: Werte, die beim Kauf galten (Preis, Versand, Summe), werden in der Bestellung festgehalten.
- Keine Passwörter in eigenen Tabellen; Konten verwaltet ab morgen der Login-Dienst.
- Nur erfundene Beispieldaten, E-Mail-Adressen mit `example.org`.

## Sicherheit
API-Schlüssel, Passwörter und Zugangsdaten nie in den Code, sondern nur in eine `.env`-Datei, die in `.gitignore` steht.

## Git
Nur nach ausdrücklicher Absprache einrichten oder committen.
