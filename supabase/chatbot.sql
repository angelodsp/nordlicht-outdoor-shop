-- Nordlicht Outdoor · supabase/chatbot.sql · Stand 10.12.2026
--
-- Ausbau des Chatbots: FAQ als Wissen, Anfragen aus dem Kontaktformular und Auswertungen für die
-- Verwaltung. Grundlage: datenmodell.md (Abschnitt 8) und chatbot-regeln.md.
--
-- Im Supabase SQL Editor ausführen, NACH supabase/schema.sql und supabase/chat_protokoll.sql
-- (braucht private.is_admin() und die Tabelle chat_protokoll mit der Spalte art).
-- Das Skript darf mehrfach laufen und löscht keine Daten. Vorhandene FAQ-Einträge bleiben unverändert.
--
-- Achtung beim Testen: Der SQL Editor arbeitet als Rolle "postgres" und umgeht alle Rechte (RLS).
-- Ob Besucher wirklich nichts lesen, zeigt nur ein Test über die Website oder mit dem Publishable Key.

begin;

-- ---------------------------------------------------------------------------
-- FAQ: Wissen des Chatbots zu Versand, Rückgabe und Kontakt
-- Öffentlich lesbar wie die Produkte. Ändern im Table Editor; der Chatbot liest bei jeder Frage neu.
-- ---------------------------------------------------------------------------

create table if not exists public.faq (
  id          bigint      generated always as identity primary key,
  thema       text        not null unique,
  frage       text        not null,
  antwort     text        not null,
  reihenfolge integer     not null default 0,
  aktiv       boolean     not null default true,
  erstellt_am timestamptz not null default now()
);

alter table public.faq
  drop constraint if exists faq_thema_format,
  drop constraint if exists faq_frage_laenge,
  drop constraint if exists faq_antwort_laenge;

alter table public.faq
  add constraint faq_thema_format   check (thema ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add constraint faq_frage_laenge   check (char_length(btrim(frage)) between 1 and 300),
  add constraint faq_antwort_laenge check (char_length(btrim(antwort)) between 1 and 1000);

comment on table public.faq is 'Häufige Fragen. Wissen des Chatbots neben den Produkten; nur aktive Einträge sind öffentlich.';

alter table public.faq enable row level security;
revoke all on public.faq from anon, authenticated;
grant select on public.faq to anon, authenticated;

-- Zwei Regeln wie bei products: Besucher (anon) dürfen private.is_admin() nicht ausführen.
drop policy if exists "Alle lesen aktive FAQ, Admin alle" on public.faq;
drop policy if exists "Besucher lesen aktive FAQ" on public.faq;
create policy "Besucher lesen aktive FAQ"
  on public.faq for select
  to anon
  using (aktiv);

drop policy if exists "Angemeldete lesen aktive FAQ, Admin alle" on public.faq;
create policy "Angemeldete lesen aktive FAQ, Admin alle"
  on public.faq for select
  to authenticated
  using (aktiv or (select private.is_admin()));

-- Startwerte aus der bisherigen Systemanweisung (Quelle: website/index.html, Bereich Service).
insert into public.faq (thema, frage, antwort, reihenfolge) values
  ('versand',   'Was kostet der Versand und wie lange dauert er?',
                'Der Versand kostet 4,90 €, ab 50 € Bestellwert ist er kostenlos. Die Lieferung dauert 2 bis 4 Werktage.', 10),
  ('rueckgabe', 'Kann ich etwas zurückgeben?',
                'Ja, innerhalb von 30 Tagen.', 20),
  ('kontakt',   'Wie erreiche ich euch?',
                'Per E-Mail an hallo@nordlicht-outdoor.example.', 30)
on conflict (thema) do nothing;

-- ---------------------------------------------------------------------------
-- Anfragen aus dem Kontaktformular im Chatfenster
-- Schreiben nur die Funktion "chat" (geheimer Schlüssel, nach Prüfung der Eingaben).
-- Besucher und Kunden dürfen weder lesen noch direkt schreiben. Admins lesen und ändern den Status.
-- ---------------------------------------------------------------------------

create table if not exists public.anfragen (
  id           bigint      generated always as identity primary key,
  erstellt_am  timestamptz not null default now(),
  gespraech_id uuid,
  name         text        not null,
  email        text        not null,
  anliegen     text        not null,
  seite        text,
  status       text        not null default 'offen',
  erledigt_am  timestamptz
);

alter table public.anfragen
  drop constraint if exists anfragen_name_laenge,
  drop constraint if exists anfragen_email_format,
  drop constraint if exists anfragen_anliegen_laenge,
  drop constraint if exists anfragen_seite_format,
  drop constraint if exists anfragen_status_werte;

alter table public.anfragen
  add constraint anfragen_name_laenge     check (char_length(btrim(name)) between 2 and 100),
  add constraint anfragen_email_format    check (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  add constraint anfragen_anliegen_laenge check (char_length(btrim(anliegen)) between 10 and 1000),
  add constraint anfragen_seite_format    check (seite is null or (left(seite, 1) = '/' and char_length(seite) <= 200)),
  add constraint anfragen_status_werte    check (status in ('offen', 'erledigt'));

comment on table public.anfragen is 'Anfragen aus dem Kontaktformular des Chatbots. Erledigte Anfragen löscht die Datenbank 30 Tage nach der Erledigung.';
comment on column public.anfragen.name is 'Name, wie die Person ihn angibt; nur für die Anrede in der Antwort';
comment on column public.anfragen.gespraech_id is 'Zufällige Kennung des Chat-Gesprächs, aus dem die Anfrage kam';
comment on column public.anfragen.erledigt_am is 'Setzt die Datenbank, sobald der Status auf erledigt wechselt';

create index if not exists anfragen_status_idx on public.anfragen (status, erstellt_am desc);

alter table public.anfragen enable row level security;
revoke all on public.anfragen from anon, authenticated;
grant select on public.anfragen to authenticated;
grant update (status) on public.anfragen to authenticated;
grant select, insert on public.anfragen to service_role;

drop policy if exists "Admin liest Anfragen" on public.anfragen;
create policy "Admin liest Anfragen"
  on public.anfragen for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "Admin ändert den Status von Anfragen" on public.anfragen;
create policy "Admin ändert den Status von Anfragen"
  on public.anfragen for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Zeitpunkt der Erledigung setzt die Datenbank, nicht der Browser.
create or replace function private.anfragen_erledigt_am()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.erledigt_am := case when new.status = 'erledigt' then now() else null end;
  end if;
  return new;
end;
$$;
revoke all on function private.anfragen_erledigt_am() from public, anon, authenticated;

drop trigger if exists anfragen_erledigt_am on public.anfragen;
create trigger anfragen_erledigt_am
  before update on public.anfragen
  for each row execute function private.anfragen_erledigt_am();

-- Löschfrist: Bei jeder neuen Anfrage werden Anfragen gelöscht, die seit mehr als 30 Tagen erledigt sind.
create or replace function private.anfragen_aufraeumen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.anfragen
  where status = 'erledigt'
    and erledigt_am < now() - interval '30 days';
  return null;
end;
$$;
revoke all on function private.anfragen_aufraeumen() from public, anon, authenticated;

drop trigger if exists anfragen_nach_30_tagen on public.anfragen;
create trigger anfragen_nach_30_tagen
  after insert on public.anfragen
  for each statement execute function private.anfragen_aufraeumen();

-- ---------------------------------------------------------------------------
-- Auswertungen für die Verwaltung (Bereich Chatbot)
-- security_invoker: Die Views laufen mit den Rechten des Aufrufers. Nur Admins sehen Zahlen,
-- alle anderen Angemeldeten bekommen Nullen; Besucher dürfen die Views gar nicht abfragen.
-- Tag und Monat nach deutscher Zeit. Kosten in US-Dollar.
-- ---------------------------------------------------------------------------

-- Eine Zeile: Kosten heute und im Monat mit Hochrechnung, je Gespräch, Tokens, Fehlerquote.
create or replace view public.chat_admin_uebersicht
with (security_invoker = true) as
with grenzen as (
  select
    date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'                        as tag_beginn,
    date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'                      as monat_beginn,
    (date_trunc('month', now() at time zone 'Europe/Berlin') + interval '1 month') at time zone 'Europe/Berlin' as monat_ende
),
monat as (
  select p.*
  from public.chat_protokoll p
  cross join grenzen g
  where p.erstellt_am >= g.monat_beginn
),
gespraeche as (
  select gespraech_id, coalesce(sum(kosten_usd), 0) as kosten_usd
  from monat
  where art = 'chat'
  group by gespraech_id
)
select
  (select coalesce(sum(m.kosten_usd), 0) from monat m where m.erstellt_am >= g.tag_beginn)   as kosten_heute_usd,
  (select coalesce(sum(m.kosten_usd), 0) from monat m)                                       as kosten_monat_usd,
  round(
    (select coalesce(sum(m.kosten_usd), 0) from monat m)
    / greatest(extract(epoch from now() - g.monat_beginn)::numeric / 86400, 1)
    * (extract(epoch from g.monat_ende - g.monat_beginn)::numeric / 86400),
    6)                                                                                       as hochrechnung_monat_usd,
  (select count(*) from gespraeche)                                                          as gespraeche_monat,
  (select coalesce(round(avg(kosten_usd), 8), 0) from gespraeche)                           as kosten_je_gespraech_usd,
  (select coalesce(max(kosten_usd), 0) from gespraeche)                                     as teuerstes_gespraech_usd,
  (select count(*) from monat m)                                                             as aufrufe_monat,
  (select count(*) from monat m where m.art = 'vorschlag')                                   as vorschlaege_monat,
  (select count(*) from monat m where m.status <> 'ok')                                      as probleme_monat,
  (select coalesce(sum(m.tokens_eingabe), 0) from monat m)                                   as tokens_eingabe_monat,
  (select coalesce(sum(m.tokens_ausgabe), 0) from monat m)                                   as tokens_ausgabe_monat,
  (select coalesce(sum(m.tokens_cache_lesen), 0) from monat m)                               as tokens_cache_lesen_monat,
  (select coalesce(sum(m.tokens_cache_schreiben), 0) from monat m)                           as tokens_cache_schreiben_monat,
  (select count(*) from public.anfragen a where a.status = 'offen')                          as anfragen_offen,
  g.monat_beginn                                                                             as monat_beginn
from grenzen g;

-- Gespräche des laufenden Monats, teuerste zuerst.
create or replace view public.chat_admin_gespraeche
with (security_invoker = true) as
select
  gespraech_id,
  min(erstellt_am)                               as beginn,
  count(*)                                       as fragen,
  sum(tokens_eingabe)                            as tokens_eingabe,
  sum(tokens_ausgabe)                            as tokens_ausgabe,
  coalesce(round(sum(kosten_usd), 8), 0)         as kosten_usd,
  count(*) filter (where status <> 'ok')         as probleme
from public.chat_protokoll
where art = 'chat'
  and erstellt_am >= date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'
group by gespraech_id
order by kosten_usd desc, beginn desc;

revoke all on public.chat_admin_uebersicht, public.chat_admin_gespraeche from anon, authenticated;
grant select on public.chat_admin_uebersicht, public.chat_admin_gespraeche to authenticated;

commit;
