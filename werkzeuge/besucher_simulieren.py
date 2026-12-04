"""Nordlicht Outdoor · werkzeuge/besucher_simulieren.py

Simuliert Besuche mit Einwilligung und schickt ihre Ereignisse in die Tabelle
tracking_events, genau wie der Browser: nur mit dem Publishable Key aus
website/js/supabase-config.js, ohne Anmeldung. Nur Standardbibliothek.

Aufruf im Projektordner:
    python werkzeuge/besucher_simulieren.py                 200 Sitzungen
    python werkzeuge/besucher_simulieren.py --sitzungen 50  50 Sitzungen
    python werkzeuge/besucher_simulieren.py --seed 7        immer dieselben Besuche
    python werkzeuge/besucher_simulieren.py --trocken       nur rechnen, nichts senden

Am Ende stehen die Kennzahlen, die diese Simulation zur Statistik dazugibt.
Vergleich: Statistik in admin.html vorher und nachher ansehen, der Unterschied
muss genau diese Zahlen ergeben.

Alle simulierten Sitzungsnummern beginnen mit 00000000-0000-4000-. Löschen im
Supabase SQL Editor, echte Besuche bleiben:
    delete from public.tracking_events where session_id::text like '00000000-0000-4000-%';
"""

import argparse
import json
import random
import re
import sys
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path

PROJEKT = Path(__file__).resolve().parent.parent
CONFIG = PROJEKT / "website" / "js" / "supabase-config.js"
PRODUKTSEITEN = PROJEKT / "website" / "produkte"
SIM_PRAEFIX = "00000000-0000-4000-8"
PAKET = 25  # Sitzungen je Anfrage

# Trichter: Anteile wie in einem kleinen Onlineshop (erfunden)
P_PRODUKT_ANSEHEN = 0.60   # sieht mindestens ein Produkt an
P_WARENKORB = 0.35         # davon: legt etwas in den Warenkorb
P_KORB_ANSEHEN = 0.75      # davon: öffnet den Warenkorb
P_ENTFERNEN = 0.15         # davon: entfernt einen Artikel
P_BESTELLEN = 0.50         # davon: bestellt (wenn noch etwas im Korb ist)
P_NUR_KORB = 0.05          # ohne Artikel: schaut trotzdem in den leeren Warenkorb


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


def anfrage(url, key, methode, pfad, daten=None):
    kopf = {"apikey": key, "Content-Type": "application/json", "Prefer": "return=minimal"}
    body = json.dumps(daten).encode("utf-8") if daten is not None else None
    req = urllib.request.Request(url + pfad, data=body, headers=kopf, method=methode)
    try:
        with urllib.request.urlopen(req, timeout=20) as antwort:
            return antwort.status, antwort.read().decode("utf-8")
    except urllib.error.HTTPError as fehler:
        return fehler.code, fehler.read().decode("utf-8")
    except urllib.error.URLError as fehler:
        sys.exit(f"ABBRUCH: Datenbank nicht erreichbar ({fehler.reason}).")


def produkte_laden(url, key):
    """Aktive Produkte aus der Datenbank, Pfad der Produktseite aus dem HTML."""
    status, text = anfrage(url, key, "GET", "/rest/v1/products?select=id,name,price_cents&active=eq.true&order=id")
    if status != 200:
        sys.exit(f"ABBRUCH: Produkte nicht lesbar (HTTP {status}): {text}")
    seiten = {}
    for datei in PRODUKTSEITEN.glob("*.html"):
        treffer = re.search(r'data-id="([a-z0-9-]+)"', datei.read_text(encoding="utf-8"))
        if treffer:
            seiten[treffer.group(1)] = f"produkte/{datei.name}"
    produkte = [p for p in json.loads(text) if p["id"] in seiten]
    if not produkte:
        sys.exit("ABBRUCH: Keine aktiven Produkte mit Produktseite gefunden.")
    for p in produkte:
        p["pfad"] = seiten[p["id"]]
    return produkte


def sitzung_bauen(zufall, nummer, produkte):
    """Eine Sitzung als Liste von Ereignissen, in der Reihenfolge wie im Browser."""
    sid = f"{SIM_PRAEFIX}{nummer:03x}-{zufall.getrandbits(48):012x}"
    ev = []

    def neu(name, path=None, product_id=None, value_cents=None):
        ev.append({"session_id": sid, "event_name": name, "path": path,
                   "product_id": product_id, "value_cents": value_cents})

    neu("page_view", path="index.html")
    korb = {}  # product_id -> Menge

    if zufall.random() < P_PRODUKT_ANSEHEN:
        angesehen = zufall.sample(produkte, k=zufall.randint(1, min(3, len(produkte))))
        for p in angesehen:
            neu("page_view", path=p["pfad"])
            neu("view_item", product_id=p["id"], value_cents=p["price_cents"])
        if zufall.random() < P_WARENKORB:
            for p in zufall.sample(angesehen, k=zufall.randint(1, min(2, len(angesehen)))):
                neu("add_to_cart", product_id=p["id"], value_cents=p["price_cents"])
                korb[p["id"]] = korb.get(p["id"], 0) + 1

    preise = {p["id"]: p["price_cents"] for p in produkte}

    def summe():
        return sum(preise[i] * m for i, m in korb.items())

    if (korb and zufall.random() < P_KORB_ANSEHEN) or (not korb and zufall.random() < P_NUR_KORB):
        neu("page_view", path="warenkorb.html")
        neu("view_cart", value_cents=summe())
        if korb and zufall.random() < P_ENTFERNEN:
            weg = zufall.choice(sorted(korb))
            neu("remove_from_cart", product_id=weg, value_cents=preise[weg] * korb.pop(weg))
        if korb and zufall.random() < P_BESTELLEN:
            neu("purchase", value_cents=summe())
    return ev


def kennzahlen(ereignisse, produkte):
    """Rechnet wie public.tracking_statistik() in tracking.sql."""
    je_sitzung = {}
    for e in ereignisse:
        s = je_sitzung.setdefault(e["session_id"], set())
        s.add(e["event_name"])
    namen = Counter(e["event_name"] for e in ereignisse)
    warenkorb = [s for s in je_sitzung.values() if "add_to_cart" in s]
    ansichten = Counter(e["product_id"] for e in ereignisse if e["event_name"] == "view_item")
    korb = Counter(e["product_id"] for e in ereignisse if e["event_name"] == "add_to_cart")
    return {
        "sitzungen": len(je_sitzung),
        "seitenaufrufe": namen["page_view"],
        "produktansichten": namen["view_item"],
        "sitzungen_warenkorb": len(warenkorb),
        "sitzungen_bestellt": sum("purchase" in s for s in je_sitzung.values()),
        "sitzungen_abbruch": sum("purchase" not in s for s in warenkorb),
        "trichter_warenkorb": len(warenkorb),
        "trichter_angesehen": sum("view_cart" in s for s in warenkorb),
        "trichter_bestellt": sum("view_cart" in s and "purchase" in s for s in warenkorb),
        "bestellungen": namen["purchase"],
        "umsatz_cents": sum(e["value_cents"] for e in ereignisse if e["event_name"] == "purchase"),
        "produkte": [(p["name"], ansichten[p["id"]], korb[p["id"]]) for p in produkte],
        "ereignisse": namen,
    }


def quote(teil, basis):
    return "–" if basis == 0 else f"{teil / basis * 100:.1f} %".replace(".", ",")


def euro(cent):
    text = f"{cent / 100:,.2f}".replace(",", " ").replace(".", ",").replace(" ", ".")
    return f"{text} €"


def ausgeben(k):
    s = k["sitzungen"]
    print("\nDiese Simulation gibt zur Statistik dazu:")
    print(f"  Sitzungen            {s}")
    print(f"  Seitenaufrufe        {k['seitenaufrufe']}")
    print(f"  Produktansichten     {k['produktansichten']}")
    print(f"  Bestellungen         {k['bestellungen']}")
    print(f"  Umsatz               {euro(k['umsatz_cents'])}  (ohne Versand)")
    print("\nQuoten, nur für diese Simulation (die Statistik zeigt sie für alle Daten):")
    print(f"  Warenkorb-Quote      {quote(k['sitzungen_warenkorb'], s)}  ({k['sitzungen_warenkorb']} von {s} Sitzungen)")
    print(f"  Bestellquote         {quote(k['sitzungen_bestellt'], s)}  ({k['sitzungen_bestellt']} von {s} Sitzungen)")
    print(f"  Abbruchquote         {quote(k['sitzungen_abbruch'], k['sitzungen_warenkorb'])}"
          f"  ({k['sitzungen_abbruch']} von {k['sitzungen_warenkorb']} mit Warenkorb)")
    print("\nTrichter (jede Stufe nur mit allen Stufen davor):")
    print(f"  Alle Sitzungen       {s}")
    print(f"  In den Warenkorb     {k['trichter_warenkorb']}")
    print(f"  Warenkorb angesehen  {k['trichter_angesehen']}")
    print(f"  Bestellt             {k['trichter_bestellt']}")
    print("\nJe Produkt (angesehen / in den Warenkorb):")
    for name, ans, korb in k["produkte"]:
        print(f"  {name:<28} {ans:>4} / {korb:>3}")
    print("\nEreignisse:", ", ".join(f"{n} {c}" for n, c in sorted(k["ereignisse"].items())))


def main():
    teile = argparse.ArgumentParser(description="Simuliert Besuche für die Statistik von Nordlicht Outdoor.")
    teile.add_argument("--sitzungen", type=int, default=200, help="Anzahl Sitzungen (1 bis 4095, Standard 200)")
    teile.add_argument("--seed", type=int, help="Startwert für den Zufall, für wiederholbare Läufe")
    teile.add_argument("--trocken", action="store_true", help="nur rechnen und anzeigen, nichts senden")
    args = teile.parse_args()
    if not 1 <= args.sitzungen <= 4095:
        sys.exit("Bitte zwischen 1 und 4095 Sitzungen.")

    url, key = config_lesen()
    produkte = produkte_laden(url, key)
    zufall = random.Random(args.seed)
    sitzungen = [sitzung_bauen(zufall, n, produkte) for n in range(args.sitzungen)]
    alle = [e for s in sitzungen for e in s]

    print(f"Ziel: {url}")
    print(f"{len(sitzungen)} Sitzungen, {len(alle)} Ereignisse, Produkte: {', '.join(p['id'] for p in produkte)}")

    if args.trocken:
        print("Trockenlauf: nichts gesendet.")
    else:
        spalten = "?columns=session_id,event_name,path,product_id,value_cents"
        for start in range(0, len(sitzungen), PAKET):
            paket = [e for s in sitzungen[start:start + PAKET] for e in s]
            status, text = anfrage(url, key, "POST", "/rest/v1/tracking_events" + spalten, paket)
            if status != 201:
                sys.exit(f"ABBRUCH bei Sitzung {start + 1}: HTTP {status} {text}\n"
                         "Bis hierhin Gesendetes mit der SQL-Zeile unten löschen.")
        print("Gesendet.")

    ausgeben(kennzahlen(alle, produkte))
    print("\nSimulierte Daten löschen (Supabase SQL Editor, echte Besuche bleiben):")
    print("  delete from public.tracking_events where session_id::text like '00000000-0000-4000-%';")


if __name__ == "__main__":
    main()
