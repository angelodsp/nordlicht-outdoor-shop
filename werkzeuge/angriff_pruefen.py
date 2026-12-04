"""Nordlicht Outdoor · werkzeuge/angriff_pruefen.py

Prüft die Rechte der Datenbank so, wie ein Angreifer es versuchen würde:
nur mit dem öffentlichen Publishable Key aus website/js/supabase-config.js,
ohne Anmeldung. Nur Standardbibliothek, nichts installieren.

Aufruf im Projektordner:
    python werkzeuge/angriff_pruefen.py

Erwartet: alle Zeilen "OK", am Ende "Alle Prüfungen bestanden".
Das eine gültige Testereignis trägt eine simulierte Sitzungsnummer
(00000000-0000-4000-…) und lässt sich mit derselben SQL-Zeile löschen wie die
Daten des Simulators (siehe doku/tracking-anleitung.md).

Achtung: Hier nie den Secret Key (sb_secret_…) eintragen. Der umgeht alle
Rechte, und der Test wäre wertlos.
"""

import json
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path

CONFIG = Path(__file__).resolve().parent.parent / "website" / "js" / "supabase-config.js"
SIM_PRAEFIX = "00000000-0000-4000-8"


def config_lesen():
    text = CONFIG.read_text(encoding="utf-8")
    # Ein echter Secret Key hat nach "sb_secret_" viele Zeichen; im Kommentar steht nur "sb_secret_…"
    if re.search(r"sb_secret_[A-Za-z0-9_-]{8,}", text):
        sys.exit("ABBRUCH: In supabase-config.js steht ein Secret Key. Sofort entfernen und in Supabase neu erzeugen.")
    url = re.search(r"url:\s*'(https://[a-z0-9]+\.supabase\.co)'", text)
    key = re.search(r"publishableKey:\s*'(sb_publishable_[A-Za-z0-9_-]+)'", text)
    if not url or not key:
        sys.exit("ABBRUCH: Project URL oder Publishable Key nicht in supabase-config.js gefunden.")
    return url.group(1), key.group(1)


URL, KEY = config_lesen()


def anfrage(methode, pfad, daten=None, prefer=None):
    """Schickt eine Anfrage an die REST-API. Gibt (Status, Antwort) zurück."""
    kopf = {"apikey": KEY, "Content-Type": "application/json"}
    if prefer:
        kopf["Prefer"] = prefer
    body = json.dumps(daten).encode("utf-8") if daten is not None else None
    req = urllib.request.Request(URL + pfad, data=body, headers=kopf, method=methode)
    try:
        with urllib.request.urlopen(req, timeout=15) as antwort:
            text = antwort.read().decode("utf-8")
            status = antwort.status
    except urllib.error.HTTPError as fehler:
        text = fehler.read().decode("utf-8")
        status = fehler.code
    try:
        inhalt = json.loads(text) if text else None
    except json.JSONDecodeError:
        inhalt = text
    return status, inhalt


def sim_sitzung():
    return SIM_PRAEFIX + secrets.token_hex(2)[1:] + "-" + secrets.token_hex(6)


def ereignis(**felder):
    zeile = {"session_id": sim_sitzung(), "event_name": "page_view", "path": "index.html"}
    zeile.update(felder)
    return zeile


def code(inhalt):
    return inhalt.get("code") if isinstance(inhalt, dict) else None


def abgelehnt(status, inhalt):
    """Fehler oder leere Antwort, aber nie Daten."""
    return status >= 400 or inhalt in ([], None)


ergebnisse = []


def pruefen(name, bestanden, status, inhalt):
    ergebnisse.append(bestanden)
    zeichen = "OK    " if bestanden else "FEHLER"
    hinweis = f"HTTP {status}"
    if code(inhalt):
        hinweis += f", Code {code(inhalt)}"
    print(f"{zeichen} {name:<52} {hinweis}")


print(f"Ziel: {URL}")
print(f"Key:  {KEY[:20]}… (Publishable Key, öffentlich)\n")

# 1. Lesen: keine Daten
s, i = anfrage("GET", "/rest/v1/tracking_events?select=*&limit=5")
pruefen("Ereignisse lesen liefert keine Daten", abgelehnt(s, i), s, i)

# 2. Statistik-Funktion: nur für den Admin
s, i = anfrage("POST", "/rest/v1/rpc/tracking_statistik", {})
pruefen("Statistik-Funktion aufrufen wird abgelehnt", s >= 400, s, i)

# 3. Löschen: löscht nichts
s, i = anfrage("DELETE", "/rest/v1/tracking_events?id=gt.0", prefer="return=representation")
pruefen("Ereignisse löschen löscht nichts", abgelehnt(s, i), s, i)

# 4. Ändern: ändert nichts
s, i = anfrage("PATCH", "/rest/v1/tracking_events?id=gt.0", {"event_name": "purchase"},
               prefer="return=representation")
pruefen("Ereignisse ändern ändert nichts", abgelehnt(s, i), s, i)

# 5. Falscher Ereignisname
s, i = anfrage("POST", "/rest/v1/tracking_events", ereignis(event_name="login"), prefer="return=minimal")
pruefen("Falscher Ereignisname wird abgelehnt", s == 400 and code(i) == "23514", s, i)

# 6. Zu langer Pfad (101 Zeichen, sonst gültiges Format)
s, i = anfrage("POST", "/rest/v1/tracking_events", ereignis(path="a" * 96 + ".html"), prefer="return=minimal")
pruefen("Pfad mit 101 Zeichen wird abgelehnt", s == 400 and code(i) == "23514", s, i)

# 7. Pfad mit Abfrage (könnte persönliche Daten enthalten)
s, i = anfrage("POST", "/rest/v1/tracking_events", ereignis(path="index.html?email=test@example.org"),
               prefer="return=minimal")
pruefen("Pfad mit ?… wird abgelehnt", s == 400 and code(i) == "23514", s, i)

# 8. Zu lange Artikelnummer (51 Zeichen)
s, i = anfrage("POST", "/rest/v1/tracking_events",
               ereignis(event_name="view_item", path=None, product_id="a" * 51, value_cents=100),
               prefer="return=minimal")
pruefen("Artikelnummer mit 51 Zeichen wird abgelehnt", s == 400 and code(i) == "23514", s, i)

# 9. Zu hoher Wert
s, i = anfrage("POST", "/rest/v1/tracking_events",
               ereignis(event_name="purchase", path=None, value_cents=1000001), prefer="return=minimal")
pruefen("Wert über 1.000.000 Cent wird abgelehnt", s == 400 and code(i) == "23514", s, i)

# 10. Zeitpunkt selbst setzen (z. B. um das Löschen nach 30 Tagen zu umgehen)
s, i = anfrage("POST", "/rest/v1/tracking_events",
               ereignis(created_at="2030-01-01T00:00:00Z"), prefer="return=minimal")
pruefen("Eigenes created_at wird abgelehnt", s >= 400, s, i)

# 11. Gültig, aber Zeile zurück verlangen: braucht Leserecht, darum Fehler
s, i = anfrage("POST", "/rest/v1/tracking_events", ereignis(), prefer="return=representation")
pruefen("Gültig mit return=representation wird abgelehnt", s >= 400, s, i)

# 12. Profile lesen: keine Daten
s, i = anfrage("GET", "/rest/v1/profiles?select=*&limit=5")
pruefen("Profile lesen liefert keine Daten", abgelehnt(s, i), s, i)

# 13. Preis ändern. Gesendet wird der aktuelle Preis: Selbst wenn das Recht
#     fehlerhaft wäre, ändert sich nichts, aber die Antwort zeigt das Loch.
s, i = anfrage("GET", "/rest/v1/products?select=id,price_cents&active=eq.true&limit=1")
if s == 200 and i:
    produkt = i[0]
    s, i = anfrage("PATCH", f"/rest/v1/products?id=eq.{produkt['id']}",
                   {"price_cents": produkt["price_cents"]}, prefer="return=representation")
    pruefen("Produktpreis ändern ändert nichts", abgelehnt(s, i), s, i)
else:
    pruefen("Produktpreis ändern (keine Produkte gelesen)", False, s, i)

# 14. Ein gültiges Ereignis wie vom Browser: muss klappen
s, i = anfrage("POST", "/rest/v1/tracking_events", ereignis(), prefer="return=minimal")
pruefen("Gültiges Ereignis wird eingetragen", s == 201, s, i)

print()
if all(ergebnisse):
    print(f"Alle Prüfungen bestanden ({len(ergebnisse)} von {len(ergebnisse)}).")
    sys.exit(0)
print(f"{ergebnisse.count(False)} von {len(ergebnisse)} Prüfungen FEHLGESCHLAGEN. Rechte in tracking.sql/schema.sql prüfen.")
sys.exit(1)
