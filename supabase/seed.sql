-- Nordlicht Outdoor · Beispieldaten: Produkte
-- Demo-Shop, alle Produkte, Preise und Daten erfunden.
-- Quelle: website/produkte/*.html (Name, Preis und Kategorie wie in den data-*-Attributen).
-- Nach schema.sql im Supabase SQL Editor ausführen. Das Skript darf mehrfach laufen:
-- Es legt nur fehlende Produkte an. Vorhandene Produkte bleiben unverändert,
-- damit Änderungen des Admins (Preis, active) nicht überschrieben werden.
-- Bildpfade folgen datenmodell.md (bilder/…webp), die Dateien fehlen noch.

begin;

insert into public.products
  (id, name, category, description, price_cents, image_path, image_alt, details, active)
values
  (
    'fjell-28',
    'Wanderrucksack Fjell 28',
    'rucksaecke',
    '28 Liter, wasserabweisend und angenehm leicht. Genug Platz für Jacke, Proviant und Wasser auf deiner Tagestour.',
    8990,
    'bilder/wanderrucksack-fjell-28.webp',
    'Wanderrucksack Fjell 28 in Nachtblau mit großer Fronttasche und grünem Bergsymbol',
    '{
      "Volumen": "28 l",
      "Gewicht": "1,1 kg",
      "Material": "recyceltes Polyamid, wasserabweisend",
      "Rückenlänge": "verstellbar, 42 bis 52 cm",
      "Regenhülle": "integriert im Bodenfach",
      "Maße": "58 × 30 × 22 cm"
    }'::jsonb,
    true
  ),
  (
    'skarv',
    'Trekkingstöcke Skarv',
    'stoecke',
    'Leichte Carbon-Stöcke im Paar, in Sekunden gefaltet. Sie entlasten deine Knie bergab und geben dir Halt auf steilen Passagen.',
    5990,
    'bilder/trekkingstoecke-skarv.webp',
    'Zwei silberne Trekkingstöcke Skarv mit nachtblauen Griffen, über Kreuz gestellt',
    '{
      "Material": "Carbon",
      "Länge": "110 bis 130 cm, stufenlos",
      "Packmaß": "38 cm",
      "Gewicht": "390 g pro Paar",
      "Griff": "Kork mit verlängerter Griffzone",
      "Lieferumfang": "1 Paar, Gummikappen, Wanderteller"
    }'::jsonb,
    true
  ),
  (
    'tind-075',
    'Trinkflasche Tind 0,75 l',
    'trinken',
    'Doppelwandiger Edelstahl hält dein Wasser bis zum Gipfel kühl. Robust, dicht und ohne Plastikgeschmack.',
    2490,
    'bilder/trinkflasche-tind-075.webp',
    'Trinkflasche Tind aus Edelstahl mit nachtblauem Deckel und Banderole mit grünem Bergsymbol',
    '{
      "Volumen": "0,75 l",
      "Material": "Edelstahl, doppelwandig, vakuumisoliert",
      "Kühlleistung": "bis zu 24 Stunden",
      "Gewicht": "340 g",
      "Höhe": "26 cm",
      "Spülmaschine": "nicht geeignet, bitte von Hand spülen"
    }'::jsonb,
    true
  ),
  (
    'fonna',
    'Regenjacke Fonna',
    'bekleidung',
    'Wasserdicht und atmungsaktiv, damit du auch beim Aufstieg im Regen trocken bleibst. Klein gefaltet passt sie in jede Rucksacktasche.',
    12900,
    'bilder/regenjacke-fonna.webp',
    'Regenjacke Fonna in Blau mit Kapuze und grünem Reißverschluss',
    '{
      "Wassersäule": "20.000 mm",
      "Atmungsaktivität": "15.000 g/m² in 24 Stunden",
      "Gewicht": "380 g (Größe M)",
      "Kapuze": "dreifach verstellbar",
      "Größen": "S, M, L, XL",
      "Packmaß": "passt in die eigene Brusttasche"
    }'::jsonb,
    true
  )
on conflict (id) do nothing;

commit;
