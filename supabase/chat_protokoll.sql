-- Shop-Chatbot · supabase/chat_protokoll.sql · Vorlage Tag 53, Version 2
--
-- Legt das Chat-Protokoll an: eine Zeile je Antwort des Chatbots, geschrieben von der Funktion "chat".
-- Einmal ausführen: Supabase > SQL Editor > New query > diesen Inhalt einfügen > Run.
-- Mehrfaches Ausführen schadet nicht.
--
-- Was gespeichert wird (Best Practice nach DSGVO: so wenig und so kurz wie nötig):
-- - Kennzahlen: Tokens, Kosten, Antwortzeit, Status, Modell, Seite, Gerät. Ohne Personenbezug:
--   keine IP-Adresse, kein Konto, nur eine zufällige Gesprächs-ID. Bleiben für Auswertungen erhalten.
-- - Texte: Frage und Antwort. E-Mail-Adressen, Telefonnummern, IBAN und Kartennummern ersetzt die
--   Funktion schon vorher. Nach 30 Tagen löscht die Datenbank die Texte automatisch.
-- - Lesen: nur im Supabase-Dashboard (Table Editor). Die Website kommt nicht an das Protokoll heran.

create schema if not exists private;

create table if not exists public.chat_protokoll (
  id                     bigint generated always as identity primary key,
  erstellt_am            timestamptz not null default now(),
  gespraech_id           uuid not null,
  nachricht_nr           integer not null,
  status                 text not null,
  modell                 text not null,
  anweisung_version      text,
  tokens_eingabe         integer not null default 0,
  tokens_ausgabe         integer not null default 0,
  tokens_cache_lesen     integer not null default 0,
  tokens_cache_schreiben integer not null default 0,
  kosten_usd             numeric(14, 8),
  preisstand             text,
  antwortzeit_ms         integer,
  fehlercode             integer,
  seite                  text,
  geraet                 text,
  frage                  text,
  antwort                text
);

comment on table  public.chat_protokoll is 'Chat-Protokoll: eine Zeile je Antwort. Texte werden nach 30 Tagen gelöscht, Kennzahlen bleiben.';
comment on column public.chat_protokoll.gespraech_id is 'Zufällige Kennung je Gespräch, ohne Bezug zur Person';
comment on column public.chat_protokoll.nachricht_nr is 'Nummer der Frage im Gespräch: 1, 2, 3 …';
comment on column public.chat_protokoll.status is 'ok, abgeschnitten, ueberlastet, fehler oder nicht_erreichbar';
comment on column public.chat_protokoll.anweisung_version is 'Kennung der Systemanweisung; ändert sich, sobald sich die Anweisung ändert';
comment on column public.chat_protokoll.kosten_usd is 'Kosten dieser Antwort in US-Dollar, berechnet mit den Preisen vom Preisstand';
comment on column public.chat_protokoll.preisstand is 'Datum der Preisliste, mit der die Kosten berechnet wurden';
comment on column public.chat_protokoll.fehlercode is 'HTTP-Status der Claude-API bei Fehlern';
comment on column public.chat_protokoll.frage is 'Frage, persönliche Angaben ersetzt; nach 30 Tagen gelöscht';
comment on column public.chat_protokoll.antwort is 'Antwort, persönliche Angaben ersetzt; nach 30 Tagen gelöscht';

create index if not exists chat_protokoll_gespraech_idx on public.chat_protokoll (gespraech_id);
create index if not exists chat_protokoll_zeit_idx on public.chat_protokoll (erstellt_am);

-- Zugriff: Zeilenschutz an und keine Regel für die Website. Lesen und Schreiben über die API kann damit
-- niemand; nur die Funktion "chat" schreibt mit dem geheimen Schlüssel, und ihr lest im Dashboard.
alter table public.chat_protokoll enable row level security;
revoke all on public.chat_protokoll from anon, authenticated;
grant select, insert, update on public.chat_protokoll to service_role;

-- Löschfrist: Bei jedem neuen Eintrag werden Texte, die älter als 30 Tage sind, geleert.
create or replace function private.chat_texte_aufraeumen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chat_protokoll
  set frage = null, antwort = null
  where erstellt_am < now() - interval '30 days'
    and (frage is not null or antwort is not null);
  return null;
end;
$$;
revoke all on function private.chat_texte_aufraeumen() from public;

create or replace trigger chat_texte_nach_30_tagen
  after insert on public.chat_protokoll
  for each statement
  execute function private.chat_texte_aufraeumen();

-- Auswertung 1: Kosten und Kennzahlen je Gespräch (neueste zuerst)
create or replace view public.chat_kosten_je_gespraech
with (security_invoker = true) as
select
  gespraech_id,
  min(erstellt_am)                               as beginn,
  count(*)                                       as fragen,
  sum(tokens_eingabe)                            as tokens_eingabe,
  sum(tokens_ausgabe)                            as tokens_ausgabe,
  coalesce(round(sum(kosten_usd), 6), 0)         as kosten_usd,
  round(avg(antwortzeit_ms))                     as antwortzeit_ms_schnitt,
  count(*) filter (where status <> 'ok')         as probleme,
  min(seite)                                     as seite,
  min(geraet)                                    as geraet
from public.chat_protokoll
group by gespraech_id
order by beginn desc;

-- Auswertung 2: Kosten und Kennzahlen je Tag (deutsche Zeit, neuester Tag zuerst)
create or replace view public.chat_kosten_je_tag
with (security_invoker = true) as
select
  (erstellt_am at time zone 'Europe/Berlin')::date                      as tag,
  count(distinct gespraech_id)                                          as gespraeche,
  count(*)                                                              as fragen,
  sum(tokens_eingabe)                                                   as tokens_eingabe,
  sum(tokens_ausgabe)                                                   as tokens_ausgabe,
  coalesce(round(sum(kosten_usd), 6), 0)                                as kosten_usd,
  coalesce(round(sum(kosten_usd) / count(distinct gespraech_id), 6), 0) as kosten_je_gespraech_usd,
  round(avg(antwortzeit_ms))                                            as antwortzeit_ms_schnitt,
  count(*) filter (where status <> 'ok')                                as probleme
from public.chat_protokoll
group by 1
order by 1 desc;

revoke all on public.chat_kosten_je_gespraech, public.chat_kosten_je_tag from anon, authenticated;
grant select on public.chat_kosten_je_gespraech, public.chat_kosten_je_tag to service_role;
