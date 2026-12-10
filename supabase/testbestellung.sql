-- Nordlicht Outdoor · supabase/testbestellung.sql
-- Legt EINE erfundene Demo-Bestellung für ein Kundenkonto an, damit der Chatbot-Test
-- „Wo ist meine letzte Bestellung?“ als angemeldeter Kunde etwas findet (Etappe 7 in doku/schritt-fuer-schritt.md).
-- Nur im Supabase SQL Editor ausführen. Den Platzhalter unten nur im SQL Editor durch die Adresse
-- deines KUNDEN-Kontos ersetzen (nicht das Admin-Konto), nicht in dieser Datei speichern.
-- Hat das Konto schon eine Bestellung, legt das Skript keine weitere an.
-- Inhalt: 1 × Wanderrucksack Fjell 28, Preis aus products, Versand nach den Regeln in faq.

with kunde as (
  select p.id
  from public.profiles p
  join auth.users u on u.id = p.id
  where u.email = 'DEINE-KUNDEN-ADRESSE@example.org'
    and p.role = 'kunde'
    and not exists (select 1 from public.orders o where o.customer_id = p.id)
),
artikel as (
  select id, price_cents from public.products where id = 'fjell-28'
),
bestellung as (
  insert into public.orders (customer_id, status, shipping_cents, total_cents)
  select k.id, 'versendet',
         case when a.price_cents >= 5000 then 0 else 490 end,
         a.price_cents + case when a.price_cents >= 5000 then 0 else 490 end
  from kunde k cross join artikel a
  returning id
)
insert into public.order_items (order_id, product_id, quantity, unit_price_cents)
select b.id, a.id, 1, a.price_cents
from bestellung b cross join artikel a;

-- Prüfen: Erwartet ist genau eine Zeile mit deiner Kunden-Adresse.
select o.id as bestellnummer, u.email, o.status, o.total_cents, o.created_at
from public.orders o
join auth.users u on u.id = o.customer_id
where u.email = 'DEINE-KUNDEN-ADRESSE@example.org';
