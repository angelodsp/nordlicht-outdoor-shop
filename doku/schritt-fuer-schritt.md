# Nordlicht Outdoor · Schritt für Schritt

Deine Schritte in Supabase und im Browser, Etappe für Etappe. Hak ab, was erledigt ist, und notier Auffälligkeiten.
Etappe 1 ist fertig gebaut. Ab Etappe 2 sind die Schritte geplant; ich ergänze sie, sobald die jeweilige Etappe gebaut ist.

**Ablauf**
1. Jede Etappe wird lokal unter `http://localhost:8002/website/` getestet. Claude startet den Server im Browser-Pane.
2. Claude übernimmt alles, was ohne deine Passwörter und ohne das Supabase-Dashboard geht. Du bekommst nur die Schritte bis zur nächsten Übergabe.
3. Erst nach Etappe 5 und deinem OK: committen, pushen, online auf GitHub Pages testen. Bis dahin bleibt die Live-Seite unverändert.

**Immer gilt**
- Den Secret Key (`sb_secret_…`) und das Datenbank-Passwort nie in den Chat, in eine Datei oder in den Browser.
- SQL führst du selbst im **SQL Editor** aus. Erst lesen, dann auf **Run**.
- Deine echte E-Mail-Adresse kommt in keine Datei, denn das Repository wird öffentlich.
- Commit und Push gibt es nur mit deinem OK.

---

## Etappe 1 · Login und Verwaltung · abgeschlossen am 04.12.2026

### 1.1 Datenbank prüfen · erledigt (Claude, 04.12.2026)
- [x] Die Tabelle `profiles` gibt es. Für Besucher ist sie gesperrt, so soll es sein.
- [x] „Confirm email“ ist aus (`mailer_autoconfirm: true` in den öffentlichen Auth-Einstellungen).

> Achtung: Gibt es `profiles` schon, führst du `schema.sql` nicht noch einmal aus.

### 1.2 Passwortlänge einstellen · du, erledigt
- [x] **Authentication > Sign In / Providers**: Den Eintrag **Email** öffnen, die Mindestlänge für Passwörter (Minimum password length) auf **8** setzen und auf **Save** klicken.

> Achtung: Die Mindestlänge in Supabase und auf der Seite muss gleich sein, also beide 8.
> Redirect URLs für `localhost` brauchst du nicht. Supabase nutzt sie nur für Links in E-Mails, und solche Mails gehen nicht raus, weil „Confirm email“ aus ist.

### 1.3 Shop lokal starten · erledigt (Claude)
- [x] Der Server `website-unterordner` läuft im Browser-Pane unter `http://localhost:8002/website/`.

> Achtung: Die Anmeldung gilt pro Adresse. Wer unter `localhost:8002` angemeldet ist, ist unter `localhost:8000` oder im normalen Chrome nicht angemeldet. Teste immer im Browser-Pane.

### 1.4 Zwei Testkonten anlegen · du, im Browser-Pane, erledigt
- [x] Auf `registrieren.html` Konto 1 mit deiner Adresse plus `+admin` vor dem @ anlegen.
- [x] In Mein Konto auf **Abmelden** klicken.
- [x] Über **Anmelden > Registrieren** Konto 2 mit deiner Adresse plus `+kunde` anlegen und angemeldet bleiben.

> Achtung: Supabase lehnt `example.org` ab, darum nimmst du deine eigene Adresse mit Zusatz.
> Die meisten Anbieter wie Gmail und Outlook stellen `+…`-Mails an dich zu. Weil „Confirm email“ aus ist, wird aber ohnehin keine Mail verschickt.
> Merk dir beide Passwörter, zum Beispiel im Passwort-Manager.

### 1.5 Admin-Konto freischalten · du, erledigt
- [x] Im **SQL Editor** den Inhalt von `supabase/admin.sql` einfügen.
- [x] `DEINE-ADRESSE+admin@example.org` durch deine echte `+admin`-Adresse ersetzen.
- [x] Auf **Run** klicken: Die Kontrollabfrage zeigt genau eine Zeile mit deiner `+admin`-Adresse.

> Achtung: Die Adresse nur im SQL Editor ersetzen, nicht in der Datei speichern.
> Zeigt die Abfrage keine Zeile, stimmt die Adresse nicht genau, etwa wegen eines Tippfehlers oder anderer Groß- und Kleinschreibung.

### 1.6 Testen · Claude im Browser-Pane, du meldest nur an
Claude testet als Kunde. Danach meldest du dich als Admin an, und Claude testet weiter.

Als Kunde (Claude, 04.12.2026, bestanden):
- [x] Mein Konto zeigt Name und E-Mail.
- [x] Eine Postleitzahl mit 4 Ziffern wird abgelehnt.
- [x] Eine gültige Adresse wird gespeichert und steht nach dem Neuladen noch da.
- [x] Im Menü steht „Mein Konto“. Einen Link „Zur Verwaltung“ gibt es nicht.
- [x] `…/website/admin.html` direkt aufgerufen zeigt „Kein Zugriff“, ohne Produkte und Kunden.

Als Admin (du meldest an, Claude testet, 04.12.2026, bestanden):
- [x] Mein Konto zeigt „Zur Verwaltung“.
- [x] Tab „Produkte“: Preis ändern und speichern (Trinkflasche 24,90 → 24,95), die Startseite zeigt den neuen Preis. Danach zurückgesetzt.
- [x] Ein ungültiger Preis wie „24,999“ wird abgelehnt.
- [x] „Im Shop“ abhaken: Die Karte verschwindet von der Startseite, die Produktseite zeigt einen Hinweis, der Button ist gesperrt. Danach zurückgesetzt.
- [x] Tab „Kunden“ zeigt beide Konten mit Ort und Rolle.
- [x] Pfeiltasten, Pos1 und Ende wechseln die Tabs.
- [x] Die Datenbank hat danach wieder dieselben Preise wie das HTML, alle 4 Produkte im Shop.

Ohne Login (Claude, bestanden):
- [x] Nach dem Abmelden steht im Menü wieder „Anmelden“, die Anmeldung ist aus dem Browser gelöscht.

> Achtung: Setz Preise und „im Shop“ nach dem Test zurück. Sonst passen die Werte im HTML nicht mehr zur Datenbank.

Notizen:

---

## Etappe 2 · Plan und Datenbank · abgeschlossen am 04.12.2026

Ab hier gibt es zusätzlich die Anleitung für die Schüler: [tracking-anleitung.md](tracking-anleitung.md).

### 2.1 Plan und Datenmodell · erledigt (Claude, 04.12.2026)
- [x] `implementierungsplan.md` geschrieben.
- [x] `datenmodell.md` um `tracking_events` ergänzt.
- [x] `supabase/tracking.sql` geschrieben.

### 2.2 Region prüfen · du, erledigt
- [x] In den Projekteinstellungen nachsehen, ob das Projekt in **Frankfurt (eu-central-1)** liegt.

> Achtung: Die Datenschutzerklärung nennt Frankfurt. Liegt das Projekt woanders, sag Bescheid.

### 2.3 Tracking-SQL ausführen · du, erledigt
- [x] Im **SQL Editor** eine neue Abfrage anlegen, den ganzen Inhalt von `supabase/tracking.sql` einfügen und auf **Run** klicken.
- [x] Unten stehen 6 Zeilen: `cron` mit `tracking-events-30-tage | 17 * * * * | aktiv`, 4 × `policy` und `tabelle` mit `Zeilenschutz an`.
- [ ] Ein zweites Mal auf **Run** klicken: wieder ohne Fehler, wieder dieselben 6 Zeilen.

> Achtung: Das Skript schaltet `pg_cron` selbst ein. Bei einem Fehler wird nichts übernommen; schick mir den genauen Text.
> Der SQL Editor umgeht alle Rechte. Ob Besucher nur eintragen dürfen, prüfe ich danach über die Website.

### 2.4 Rechte von außen prüfen · Claude, bestanden
- [x] Mit dem Publishable Key, 9 Prüfungen, alle wie erwartet (Tabelle in [tracking-anleitung.md](tracking-anleitung.md), Schritt 5).
- [x] Dabei ist **eine** Testzeile entstanden (`page_view`, Sitzung `00000000-0000-4000-8000-000000000001`). Sie wird mit den simulierten Daten in Etappe 5 gelöscht.

Notizen:

---

## Etappe 3 · Banner und Tracking · abgeschlossen am 04.12.2026

Ausführlich mit „Worauf achten“: [tracking-anleitung.md](tracking-anleitung.md), Etappe 2.

### 3.1 Gebaut · Claude
- [x] `website/js/tracking.js`: Banner, Einwilligung, Sitzungsnummer, eine Funktion für alle Ereignisse.
- [x] `website/datenschutz.html` als Platzhalter, als Demo gekennzeichnet.
- [x] Alle 11 Seiten: `tracking.js` geladen, im Fuß „Datenschutz“ und „Datenschutz-Einstellungen“.
- [x] `website/js/app.js`: `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase`.
- [x] `website/css/style.css`: Banner, Fuß-Button, Datenschutzseite.

### 3.2 Getestet · Claude im Browser-Pane, bestanden
- [x] Erster Besuch: Banner da, nichts gespeichert, keine Anfrage an `tracking_events`.
- [x] Ablehnen und Annehmen gleich groß, mit Tab und Enter bedienbar.
- [x] Als Admin mit Ja: keine neue Zeile.
- [x] Als Besucher mit Nein: keine Anfrage an `tracking_events`.
- [x] Annehmen über den Fuß: Seitenaufruf und Produktansicht genau einmal nachgeholt.
- [x] Ein ganzer Kauf mit Ja: 12 Zeilen, jedes Ereignis genau einmal, Werte richtig.
- [x] Widerruf: Sitzungsnummer gelöscht, danach nichts mehr gesendet.
- [x] 320 × 640 px: nichts zu breit, Knöpfe sichtbar und gleich groß.
- [x] Keine Fehler in der Konsole.

> Achtung: In der Tabelle stehen jetzt 13 Zeilen: die Testzeile aus Etappe 2 und 12 Zeilen aus dem Test-Kauf (Sitzung beginnt mit `f8205c10`). Sie bleiben für die Statistik in Etappe 4 stehen und verschwinden nach 30 Tagen von selbst.

### 3.3 Selbst ansehen · du, freiwillig
- [ ] Im **Table Editor** die Tabelle `tracking_events` öffnen: 13 Zeilen, ohne Namen, ohne E-Mail, ohne IP.
- [ ] Im Browser-Pane unten im Fuß auf **Datenschutz-Einstellungen** klicken und das Banner ansehen.

Notizen:

---

## Etappe 4 · Statistik · abgeschlossen am 04.12.2026

Ausführlich mit „Worauf achten“: [tracking-anleitung.md](tracking-anleitung.md), Etappe 3.

### 4.1 Gebaut · Claude
- [x] Funktion `tracking_statistik()` in `supabase/tracking.sql`.
- [x] Tab „Statistik“ in `admin.html` und `admin.js`: 8 Kacheln, Trichter mit CSS-Balken, Tabelle je Produkt.
- [x] `doku/datenmodell.html` und `CLAUDE.md` nachgezogen.

### 4.2 SQL ausführen · du, erledigt
- [x] Neue Fassung von `supabase/tracking.sql` im SQL Editor ausgeführt: 7 Prüfzeilen, `funktion | tracking_statistik | Besucher: nein | Angemeldete: ja`.

> Achtung: Die Funktion nicht im SQL Editor aufrufen. Der Editor ist kein Admin-Konto, sie bricht dort absichtlich mit Fehler 42501 ab.

### 4.3 Getestet · Claude, bestanden
- [x] Als Admin: Zahlen stimmen mit den 13 Testzeilen überein (2 Sitzungen, 50 % / 50 % / 0 %, 129,00 €).
- [x] Als Besucher mit dem Publishable Key: `permission denied for function tracking_statistik`.
- [x] 320 px: Kacheln und Trichter untereinander, nichts zu breit.
- [x] Als Kunde: kein Statistik-Tab, keine Daten (getestet in Etappe 5, 5.3).

Notizen:

---

## Etappe 5 · Testen und Veröffentlichen

Ausführlich mit „Worauf achten“: [tracking-anleitung.md](tracking-anleitung.md), Etappe 4.

### 5.1 Prüfskripte · Claude, bestanden
- [x] `python werkzeuge/angriff_pruefen.py`: 14 von 14 Prüfungen „OK“. Lesen, Ändern, Löschen und die Statistik-Funktion: 401. Falscher Name, Pfad mit 101 Zeichen, Pfad mit `?…`, Artikelnummer mit 51 Zeichen, Wert zu hoch: 400. Gültiges Ereignis: 201.
- [x] Statistik vorher festgehalten: 3 Sitzungen, 6 Seitenaufrufe, 129,00 €.
- [x] `python werkzeuge/besucher_simulieren.py --seed 7`: 200 Sitzungen, 889 Ereignisse.
- [x] Statistik als Admin danach: 203 Sitzungen, 503 Seitenaufrufe, 248 Produktansichten, 14 Bestellungen, 1.438,80 €, Trichter 203 → 58 → 44 → 14. Genau vorher + Simulation, auch je Produkt.

### 5.2 Lokal getestet · Claude im Browser-Pane, bestanden
- [x] Erster Besuch (Startseite, Produktseite, Warenkorb) wie bei Webbkoll: nur der eigene Server und `dbqjascrxnsashmkockd.supabase.co`, keine Anfrage an `tracking_events`, nichts im Speicher, keine Cookies.
- [x] Als Admin mit Ja: Seitenaufrufe in der Verwaltung kommen nicht in die Statistik.
- [x] Ohne Login auf `admin.html`: „Kein Zugriff“, kein Statistik-Tab, Funktion antwortet mit 42501.
- [x] Check vor dem Veröffentlichen: kein Secret Key, kein Passwort, keine `.env`-Datei, keine privaten E-Mail-Adressen, keine absoluten Pfade. Alle 11 Seiten: eine `h1`, dieselbe CSP, Demo-Hinweis, `tracking.js`, alle Links und Dateien unter `/website/` erreichbar.

### 5.3 Als Kunde testen · du und Claude, bestanden
- [x] Im Browser-Pane im Tab `http://127.0.0.1:8002/website/anmelden.html` mit dem **Kundenkonto** angemeldet (Rolle `kunde`), im Banner Annehmen.
- [x] `admin.html`: „Kein Zugriff“, kein Statistik-Tab, Funktion antwortet mit 42501, `tracking_events` lesen liefert eine leere Liste.
- [x] Produktseite Fonna, In den Warenkorb, Warenkorb: 5 Anfragen mit 201. In der Statistik genau +2 Seitenaufrufe, +1 Produktansicht, +1 Sitzung mit Warenkorb, +1 Warenkorb angesehen, keine neue Sitzung.

> Achtung: `127.0.0.1` und `localhost` sind für den Browser zwei verschiedene Seiten mit getrenntem Speicher. So bleibt der Admin im anderen Tab angemeldet.

### 5.4 Veröffentlichen
- [ ] Den Commit-Vorschlag von Claude lesen und OK geben. Erst dann committet und pusht Claude, direkt auf `main`.
- [ ] **Authentication > URL Configuration**: **Site URL** auf die GitHub-Pages-Adresse setzen, zum Beispiel `https://DEIN-NAME.github.io/REPO/website/`. Bei **Redirect URLs** dieselbe Adresse mit `**` am Ende eintragen.
- [ ] Online-Test mit dem Handy und im privaten Fenster am Rechner: Banner, Anmeldung, Warenkorb, Statistik als Admin.

### 5.5 Aufräumen · du
- [ ] Die simulierten Daten im **SQL Editor** löschen:
  `delete from public.tracking_events where session_id::text like '00000000-0000-4000-%';`

> Achtung: Diese Zeile löscht nur simulierte Sitzungen und die Testzeilen der Prüfskripte. Echte Besuche bleiben.

Notizen:

---

## Etappe 6 · Chatbot · Branch `develop`

Chatfenster unten rechts auf jeder Seite. Weg einer Frage: Chatfenster → Funktion `chat` bei Supabase → Claude-API → zurück. Jede Antwort wird eine Zeile in `chat_protokoll`. Regeln und Testfragen: `chatbot-regeln.md`.

### 6.1 Gebaut · Claude
- [x] `chatbot-regeln.md`: Systemanweisung und sechs Testfragen, nur mit Angaben aus dem Projekt.
- [x] `supabase/functions/chat/index.ts`, `supabase/chat_protokoll.sql`, `website/js/chat-widget.js`, `website/css/chat-widget.css`, auf allen 11 Seiten eingebunden.
- [x] CSP erlaubt die Funktion (`connect-src` Supabase), Pfade in `produkte/` mit `../`.

### 6.2 In Supabase einrichten · du, erledigt
- [x] **SQL Editor > New query**: Inhalt von `supabase/chat_protokoll.sql` einfügen, **Run**.
- [x] **Edge Functions > Deploy a new function > Via Editor**: Inhalt von `supabase/functions/chat/index.ts` einfügen, unten bei **Function name** `chat` eintragen, **Deploy function**. Die Adresse oben im Browser muss danach auf `/functions/chat/` enden.
- [x] Bei der Funktion `chat` im Reiter **Settings** den Schalter **Verify JWT with legacy secret** ausschalten, **Save changes**.
- [x] **Edge Functions > Secrets**: Key `ANTHROPIC_API_KEY`, Value: dein Claude-Schlüssel, **Save**.

> Achtung: Umbenennen ändert die Adresse nicht. Heißt die Funktion in der Adresse anders (z. B. `swift-action`), die Funktion löschen und mit dem Namen `chat` neu anlegen.

> Achtung: Der Claude-Schlüssel kommt nur in das Secret: nie in eine Datei, einen Commit, den Chat oder einen Screenshot.

### 6.3 Testen · Claude im Browser-Pane, bestanden (09.12.2026)
- [x] KI-Hinweis mit Datenschutz-Link vor der ersten Frage sichtbar.
- [x] Alle sechs Testfragen aus `chatbot-regeln.md` wie erwartet beantwortet (lokal, `http://localhost:8002`).
- [x] 320 px: Fenster füllt den Bildschirm mit 8 px Rand, Senden sichtbar, kein seitliches Scrollen, Escape schließt.
- [ ] Du: **Table Editor > `chat_protokoll`**: 6 Zeilen aus einem Gespräch, `nachricht_nr` 1 bis 6, `status` ok.

Notizen:

---

## Etappe 7 · Chatbot-Ausbau · abgeschlossen am 10.12.2026

Der Chatbot holt sein Wissen aus der Datenbank, zeigt ein Kontaktformular, kennt die eigenen Bestellungen angemeldeter Kunden und hat einen Bereich in der Verwaltung. Regeln und Testfragen: `chatbot-regeln.md`. Tabellen: `datenmodell.md`, Abschnitt 8.

### 7.1 Gebaut · Claude
- [x] Funktion `chat` liest bei jeder Frage aktive Produkte und `faq` mit dem Publishable Key (Regeln wie für Besucher). Produkte und Preise stehen nicht mehr in der Systemanweisung; die Daten sind als Daten gekennzeichnet.
- [x] Structured Outputs: Antwort mit `antwort` und `aktion` (`keine` oder `kontaktformular`), `effort` bleibt `medium`.
- [x] Kontaktformular im Chatfenster (Name, E-Mail, Anliegen, Datenschutz-Hinweis). Die Funktion prüft die Eingaben und speichert sie in `anfragen`.
- [x] Angemeldete Kunden: Das Chatfenster schickt das Login-Token mit, die Funktion liest damit nur die eigenen letzten 5 Bestellungen. Ohne Login keine Bestellungen, nie mit dem Secret Key. Mit Login speichert das Protokoll keine Texte.
- [x] Verwaltung, Bereich **Chatbot**: Kosten heute und im Monat mit Hochrechnung, je Gespräch, Tokens, Fehlerquote, teuerste Gespräche, Anfragen mit Status und Knopf **Antwortvorschlag** (nur Admins, nichts wird gesendet).
- [x] Jeder Aufruf von Claude steht mit Tokens und Kosten im Protokoll, auch Fehler und Antwortvorschläge (`art` = `vorschlag`).
- [x] `supabase/chat_protokoll.sql` erweitert, `supabase/chatbot.sql` neu, `supabase/testbestellung.sql` für die Gegenprobe. Datenschutz, `datenmodell.md`, `doku/datenmodell.html` nachgezogen.

### 7.2 In Supabase einrichten · du, erledigt
- [x] **SQL Editor > New query**: ganzen Inhalt von `supabase/chat_protokoll.sql` einfügen, **Run**. Erwartet: „Success. No rows returned“.
- [x] **SQL Editor > New query**: ganzen Inhalt von `supabase/chatbot.sql` einfügen, **Run**. Erwartet: „Success. No rows returned“.
- [x] **Edge Functions > chat > Code**: alles markieren und durch den Inhalt von `supabase/functions/chat/index.ts` ersetzen, **Deploy updates**.
- [x] Für die Gegenprobe als Kunde: **Authentication > Users**, beim Kundenkonto die **UID** kopieren. **SQL Editor > New query**: Inhalt von `supabase/testbestellung.sql` einfügen, beide Platzhalter `KONTO-ID` **nur im Editor** durch die UID ersetzen, **Run**. Erwartet: eine Zeile mit `rolle` = `kunde` und `bestellungen` = 1.

> Achtung: Reihenfolge einhalten: erst `chat_protokoll.sql`, dann `chatbot.sql`, dann Deploy. Die neue Funktion schreibt die Spalte `art` und liest die Tabelle `faq`; ohne SQL meldet der Chat „gerade nicht verfügbar“.

> Achtung: Kein neues Secret nötig. Den Publishable und den Secret Key gibt Supabase der Funktion selbst mit. `ANTHROPIC_API_KEY` bleibt, wie er ist.

> Achtung: Die UID nicht in `testbestellung.sql` speichern. Das Repository ist öffentlich.

> Achtung: Bleibt ein Platzhalter stehen, legt ein Skript mit E-Mail-Adresse still keine Bestellung an. Mit der UID bricht es mit einer Fehlermeldung ab. Darum die UID.

> Achtung: Jede Änderung an `index.ts` (auch an der Systemanweisung) wirkt erst nach **Deploy updates**. SQL-Dateien dürfen mehrfach laufen.

### 7.3 Live-Test · Claude im Browser-Pane, bestanden (10.12.2026, lokal `http://localhost:8002`)
- [x] **Rechte als Besucher** (Publishable Key): `faq` lesen ja; `anfragen` lesen und direkt eintragen, `chat_protokoll`, `chat_admin_uebersicht`, `chat_admin_gespraeche`, `orders`: 42501.
- [x] **Testfragen 1 bis 9** aus `chatbot-regeln.md` ohne Login wie erwartet (1,5 bis 3,7 Sekunden je Antwort).
- [x] **„Ich will einen Menschen“:** Formular erscheint, Anfrage `Test Person` / `test@example.org` gespeichert, „Danke! Deine Anfrage ist angekommen …“.
- [x] **Prüfung in der Funktion:** falsche E-Mail 400, unsichtbares Feld gefüllt 200 ohne Speichern, Vorschlag ohne Login 401, unbekannter Typ 400.
- [x] **Verwaltung > Chatbot** als Admin: Kosten, Hochrechnung, Gespräche, Tokens, Fehlerquote, teuerste Gespräche, 1 offene Anfrage.
- [x] **Antwortvorschlag:** Text mit „Hallo,“ und Lücke in eckigen Klammern, nichts gesendet; im Protokoll `art` = `vorschlag` ohne Text.
- [x] **Status:** erledigt und wieder offen; `erledigt_am` gesetzt und geleert. Admin darf Name nicht ändern und nicht löschen (42501).
- [x] **Preis ändern:** Fjell 28 auf 79,90 €, Chat nennt sofort 79,90 €. Zurück auf 89,90 €.
- [x] **Gegenprobe als Admin** (keine eigenen Bestellungen): „angemeldet, keine Bestellungen“, nichts von anderen.
- [x] **Gegenprobe als Kunde:** nennt die Testbestellung (10.12.2026, Fjell 28, 89,90 €, versendet); Bestellungen anderer abgelehnt. Formular mit Login: Name und E-Mail vorausgefüllt. Kunde liest `chat_protokoll` und `anfragen` als leere Liste.
- [x] **Gegenprobe ohne Login** und mit gefälschtem Token: keine Bestellung, Hinweis auf Anmelden.
- [x] **Protokoll:** Zeilen mit Login ohne `frage` und `antwort`.
- [ ] Du, freiwillig: **FAQ ändern** im **Table Editor > `faq`** (`rueckgabe` auf „Ja, innerhalb von 60 Tagen.“), im Chat „Wie lange kann ich zurückgeben?“ fragen: 60 Tage. Danach zurück auf 30 Tage.
- [ ] Du, freiwillig: eine Frage auf GitHub Pages im Handy stellen.

> Achtung: Gefunden und behoben im Test: Die FAQ-Regel rief `private.is_admin()` auch für Besucher auf (42501, Chat „nicht verfügbar“). Jetzt zwei Regeln wie bei `products`. Und: Claude las „keine Bestellungen“ als „nicht angemeldet“. Jetzt drei eindeutige Zustände mit je einer Regel.

> Achtung: Grenze: Der Bot erwähnt das Formular manchmal, ohne `aktion` = `kontaktformular` zu setzen. Dann erscheint keins. Die Regel steht in der Systemanweisung, ein Sprachmodell hält sie nicht immer ein.

> Achtung: Der SQL Editor umgeht alle Rechte. Ob Besucher `anfragen` und `chat_protokoll` nicht lesen können, zeigt nur der Test über die Website oder mit dem Publishable Key.

Notizen:

---

## Abschlussliste Supabase

- [ ] `schema.sql` ausgeführt
- [ ] Region Frankfurt geprüft
- [ ] `tracking.sql` ausgeführt
- [ ] Cron-Auftrag `tracking-events-30-tage` vorhanden
- [ ] Confirm email aus, Passwortlänge 8
- [ ] Site URL und Redirect URLs auf GitHub Pages
- [ ] Zwei Testkonten registriert
- [ ] `admin.sql` ausgeführt, genau ein Admin
- [ ] Simulierte Daten gelöscht
- [x] `chat_protokoll.sql` ausgeführt
- [x] Funktion `chat` deployt, JWT-Prüfung aus
- [x] Secret `ANTHROPIC_API_KEY` angelegt
- [x] `chat_protokoll.sql` neu ausgeführt (Stand 10.12.2026), danach `chatbot.sql`
- [x] Funktion `chat` mit neuem Code deployt (Deploy updates)
- [x] Testbestellung für das Kundenkonto angelegt
