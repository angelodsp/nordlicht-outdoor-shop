-- Nordlicht Outdoor · supabase/tracking.sql
-- Tracking mit Einwilligung: Tabelle tracking_events, Prüfregeln, Rechte und
-- Löschen nach 30 Tagen. Grundlage: datenmodell.md und implementierungsplan.md
-- (Stand 04.12.2026). Seit Etappe 4 mit der Funktion tracking_statistik().
--
-- Im Supabase SQL Editor ausführen, NACH supabase/schema.sql (braucht
-- public.products und private.is_admin()).
-- Das Skript darf mehrfach laufen und löscht keine Daten.
--
-- Achtung beim Testen: Der SQL Editor arbeitet als Rolle "postgres" und
-- umgeht alle Rechte (RLS). Ob Besucher wirklich nur eintragen dürfen, zeigt
-- nur ein Test über die Website oder mit dem Publishable Key.

begin;

-- ---------------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------------

create table if not exists public.tracking_events (
  id          bigint      generated always as identity primary key,
  created_at  timestamptz not null default now(),
  session_id  uuid        not null,
  event_name  text        not null,
  path        text,
  product_id  text        references public.products (id) on delete cascade,
  value_cents integer
);

comment on table public.tracking_events is
  'Ereignisse der Statistik, nur mit Einwilligung. Ohne Namen, IP und Konto-ID. Löschen nach 30 Tagen per Cron.';

-- ---------------------------------------------------------------------------
-- Prüfregeln
-- "create table if not exists" ändert eine bestehende Tabelle nicht. Darum
-- werden die Regeln einzeln entfernt und neu angelegt: So greifen geänderte
-- Regeln auch beim zweiten Lauf.
-- ---------------------------------------------------------------------------

alter table public.tracking_events
  drop constraint if exists tracking_events_name_values,
  drop constraint if exists tracking_events_path_rule,
  drop constraint if exists tracking_events_path_format,
  drop constraint if exists tracking_events_product_rule,
  drop constraint if exists tracking_events_product_format,
  drop constraint if exists tracking_events_value_rule;

alter table public.tracking_events
  -- Nur die 6 Ereignisse aus dem Messplan
  add constraint tracking_events_name_values check (
    event_name in ('page_view', 'view_item', 'add_to_cart',
                   'remove_from_cart', 'view_cart', 'purchase')
  ),
  -- Pfad: bei page_view Pflicht, sonst leer
  add constraint tracking_events_path_rule check (
    (event_name = 'page_view') = (path is not null)
  ),
  -- Pfad relativ zur Startseite, ohne ?… und #…, höchstens 100 Zeichen
  add constraint tracking_events_path_format check (
    path is null or (
      char_length(path) <= 100
      and path ~ '^[a-z0-9-]+(/[a-z0-9-]+)*\.html$'
    )
  ),
  -- Artikelnummer: bei Produkt-Ereignissen Pflicht, sonst leer
  add constraint tracking_events_product_rule check (
    (event_name in ('view_item', 'add_to_cart', 'remove_from_cart'))
      = (product_id is not null)
  ),
  -- Artikelnummer im Format wie products.id, höchstens 50 Zeichen
  add constraint tracking_events_product_format check (
    product_id is null or (
      char_length(product_id) <= 50
      and product_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    )
  ),
  -- Wert in Cent: außer bei page_view Pflicht, 0 bis 1.000.000
  add constraint tracking_events_value_rule check (
    (event_name = 'page_view' and value_cents is null)
    or (event_name <> 'page_view' and value_cents between 0 and 1000000)
  );

-- Indizes: created_at für das Löschen nach 30 Tagen,
-- product_id für den Fremdschlüssel und die Statistik je Produkt
create index if not exists tracking_events_created_at_idx on public.tracking_events (created_at);
create index if not exists tracking_events_product_id_idx on public.tracking_events (product_id);

-- ---------------------------------------------------------------------------
-- Zeilenschutz und Rechte: erst alles entziehen, dann ausdrücklich vergeben
-- ---------------------------------------------------------------------------

alter table public.tracking_events enable row level security;

revoke all on table public.tracking_events from public, anon, authenticated;

-- Eintragen: nur die 5 Spalten, die der Browser sendet.
-- id und created_at setzt die Datenbank; wer sie mitschickt, bekommt einen Fehler.
grant insert (session_id, event_name, path, product_id, value_cents)
  on table public.tracking_events to anon, authenticated;

-- Lesen und Löschen: Recht für Angemeldete, die Policy lässt nur den Admin durch
grant select, delete on table public.tracking_events to authenticated;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- Besucher tragen ein. "true" ist Absicht: Mit dem öffentlichen Key kann jeder
-- eintragen. Die Prüfregeln oben begrenzen, was eingetragen werden kann.
drop policy if exists "Besucher tragen Ereignisse ein" on public.tracking_events;
create policy "Besucher tragen Ereignisse ein"
  on public.tracking_events for insert
  to anon
  with check (true);

-- Angemeldete tragen ein, der Admin nicht (er soll die Statistik nicht verfälschen)
drop policy if exists "Angemeldete tragen Ereignisse ein, Admin nicht" on public.tracking_events;
create policy "Angemeldete tragen Ereignisse ein, Admin nicht"
  on public.tracking_events for insert
  to authenticated
  with check (not (select private.is_admin()));

-- Nur der Admin liest
drop policy if exists "Admin liest Ereignisse" on public.tracking_events;
create policy "Admin liest Ereignisse"
  on public.tracking_events for select
  to authenticated
  using ((select private.is_admin()));

-- Nur der Admin löscht
drop policy if exists "Admin löscht Ereignisse" on public.tracking_events;
create policy "Admin löscht Ereignisse"
  on public.tracking_events for delete
  to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Löschen nach 30 Tagen: Supabase Cron (Erweiterung pg_cron)
-- Doku: https://supabase.com/docs/guides/cron
-- Ein zweiter Aufruf von cron.schedule mit demselben Namen ersetzt den Auftrag.
-- Zeitplan in UTC: jede Stunde zur Minute 17. Stündlich, damit kein Ereignis
-- länger als 30 Tage und eine Stunde bleibt.
-- ---------------------------------------------------------------------------

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'tracking-events-30-tage',
  '17 * * * *',
  $$ delete from public.tracking_events where created_at < now() - interval '30 days' $$
);

-- ---------------------------------------------------------------------------
-- Statistik für den Admin (Etappe 4)
-- Zählt in der Datenbank und gibt nur Summen zurück. Würde der Browser die
-- Zeilen selbst holen, käme er nur an die ersten 1000 (Grenze der API), und
-- die Zahlen wären falsch.
-- security invoker: Die Funktion läuft mit den Rechten des Aufrufers. Die
-- Policies auf tracking_events gelten also auch hier. Zusätzlich bricht sie
-- für alle außer dem Admin mit Fehler 42501 ab, damit niemand nur leere
-- Nullen bekommt und das für echte Zahlen hält.
--
-- Trichter: Jede Stufe zählt nur Sitzungen, die auch alle Stufen davor
-- erreicht haben. So wird der Trichter nach unten nie breiter.
-- ---------------------------------------------------------------------------

create or replace function public.tracking_statistik()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  ergebnis jsonb;
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception 'Die Statistik ist nur für Admins.' using errcode = '42501';
  end if;

  with sitzungen as (
    select
      session_id,
      bool_or(event_name = 'add_to_cart') as warenkorb,
      bool_or(event_name = 'view_cart')   as angesehen,
      bool_or(event_name = 'purchase')    as bestellt
    from public.tracking_events
    group by session_id
  ),
  je_ereignis as (
    select
      count(*) filter (where event_name = 'page_view') as seitenaufrufe,
      count(*) filter (where event_name = 'view_item') as produktansichten,
      count(*) filter (where event_name = 'purchase')  as bestellungen,
      coalesce(sum(value_cents) filter (where event_name = 'purchase'), 0) as umsatz_cents,
      min(created_at) as von,
      max(created_at) as bis
    from public.tracking_events
  ),
  je_produkt as (
    select
      p.id,
      p.name,
      count(t.id) filter (where t.event_name = 'view_item')   as ansichten,
      count(t.id) filter (where t.event_name = 'add_to_cart') as warenkorb
    from public.products p
    left join public.tracking_events t on t.product_id = p.id
    group by p.id, p.name
  )
  select jsonb_build_object(
    'von', e.von,
    'bis', e.bis,
    'sitzungen',          (select count(*) from sitzungen),
    'seitenaufrufe',      e.seitenaufrufe,
    'produktansichten',   e.produktansichten,
    'sitzungen_warenkorb', (select count(*) from sitzungen where warenkorb),
    'sitzungen_bestellt',  (select count(*) from sitzungen where bestellt),
    'sitzungen_abbruch',   (select count(*) from sitzungen where warenkorb and not bestellt),
    'trichter_warenkorb',  (select count(*) from sitzungen where warenkorb),
    'trichter_angesehen',  (select count(*) from sitzungen where warenkorb and angesehen),
    'trichter_bestellt',   (select count(*) from sitzungen where warenkorb and angesehen and bestellt),
    'bestellungen',       e.bestellungen,
    'umsatz_cents',       e.umsatz_cents,
    'produkte', coalesce(
      (select jsonb_agg(jsonb_build_object(
                'product_id', id, 'name', name,
                'ansichten', ansichten, 'warenkorb', warenkorb)
              order by ansichten desc, name)
       from je_produkt),
      '[]'::jsonb)
  )
  into ergebnis
  from je_ereignis e;

  return ergebnis;
end;
$$;

-- Aufrufen dürfen nur Angemeldete (die Funktion selbst lässt nur den Admin durch).
-- Funktionen darf in Postgres sonst jeder ausführen (Recht für "public").
revoke all on function public.tracking_statistik() from public, anon, authenticated;
grant execute on function public.tracking_statistik() to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- Prüfen. Der SQL Editor zeigt nur das Ergebnis der letzten Abfrage, darum
-- steht alles in einer. Erwartet: 7 Zeilen
--   cron     | tracking-events-30-tage | 17 * * * * | aktiv
--   policy   | 4 Zeilen: 2 x INSERT, 1 x SELECT, 1 x DELETE
--   tabelle  | Zeilenschutz an
--   funktion | tracking_statistik | Besucher: nein | Angemeldete: ja
-- Die Funktion selbst hier nicht aufrufen: Der SQL Editor ist kein
-- Admin-Konto, sie bricht mit Fehler 42501 ab. Getestet wird in admin.html.
-- ---------------------------------------------------------------------------

select 'cron' as pruefung,
       jobname || ' | ' || schedule || ' | ' || case when active then 'aktiv' else 'AUS' end as ergebnis
from cron.job
where jobname = 'tracking-events-30-tage'
union all
select 'policy', cmd || ' | ' || policyname || ' | ' || array_to_string(roles, ', ')
from pg_policies
where schemaname = 'public' and tablename = 'tracking_events'
union all
select 'tabelle', case when relrowsecurity then 'Zeilenschutz an' else 'Zeilenschutz AUS' end
from pg_class
where oid = 'public.tracking_events'::regclass
union all
select 'funktion',
       'tracking_statistik | Besucher: '
       || case when has_function_privilege('anon', 'public.tracking_statistik()', 'execute') then 'JA (falsch!)' else 'nein' end
       || ' | Angemeldete: '
       || case when has_function_privilege('authenticated', 'public.tracking_statistik()', 'execute') then 'ja' else 'NEIN (falsch!)' end;
