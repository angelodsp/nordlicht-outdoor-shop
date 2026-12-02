-- Nordlicht Outdoor · Datenbankschema für Supabase
-- Demo-Shop, alle Daten erfunden. Grundlage: datenmodell.md (Stand 02.12.2026).
-- Im Supabase SQL Editor ausführen. Das Skript darf mehrfach laufen.
-- Hinweis: "create table if not exists" ändert bestehende Tabellen nicht.
-- Spätere Änderungen an Spalten oder Prüfregeln brauchen ein eigenes "alter table".

begin;

-- ---------------------------------------------------------------------------
-- Schema private: Hilfsfunktionen, nicht über die API erreichbar
-- ---------------------------------------------------------------------------

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------

-- Produkte
create table if not exists public.products (
  id          text        primary key,
  name        text        not null,
  category    text        not null,
  description text,
  price_cents integer     not null,
  image_path  text        not null,
  image_alt   text        not null,
  details     jsonb       not null default '{}'::jsonb,
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),

  constraint products_id_format      check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint products_name_filled    check (btrim(name) <> ''),
  constraint products_category_filled check (btrim(category) <> ''),
  constraint products_price_min      check (price_cents >= 0),
  constraint products_image_path_filled check (btrim(image_path) <> ''),
  constraint products_image_alt_filled  check (btrim(image_alt) <> ''),
  constraint products_details_object check (jsonb_typeof(details) = 'object')
);

-- Kundenprofile: eine Zeile je Login-Konto
create table if not exists public.profiles (
  id          uuid        primary key
                          references auth.users (id) on delete cascade,
  first_name  text        not null default '',
  last_name   text        not null default '',
  street      text,
  postal_code text,
  city        text,
  role        text        not null default 'kunde',
  created_at  timestamptz not null default now(),

  constraint profiles_first_name_length  check (char_length(first_name) <= 100),
  constraint profiles_last_name_length   check (char_length(last_name) <= 100),
  constraint profiles_street_length      check (char_length(street) <= 200),
  constraint profiles_city_length        check (char_length(city) <= 100),
  constraint profiles_postal_code_format check (postal_code ~ '^[0-9]{5}$'),
  constraint profiles_role_values        check (role in ('kunde', 'admin'))
);

-- Bestellungen: Bestellnummer fortlaufend ab 1001
create table if not exists public.orders (
  id             bigint      generated always as identity (start with 1001) primary key,
  customer_id    uuid        not null
                             references public.profiles (id) on delete restrict,
  status         text        not null default 'eingegangen',
  shipping_cents integer     not null,
  total_cents    integer     not null,
  created_at     timestamptz not null default now(),

  constraint orders_status_values  check (status in ('eingegangen', 'versendet', 'storniert')),
  constraint orders_shipping_min   check (shipping_cents >= 0),
  constraint orders_total_min      check (total_cents >= 0),
  constraint orders_total_covers_shipping check (total_cents >= shipping_cents)
);

-- Bestellpositionen: jedes Produkt je Bestellung nur einmal
create table if not exists public.order_items (
  id               bigint  generated always as identity primary key,
  order_id         bigint  not null
                           references public.orders (id) on delete cascade,
  product_id       text    not null
                           references public.products (id) on delete restrict,
  quantity         integer not null,
  unit_price_cents integer not null,

  constraint order_items_order_product_unique unique (order_id, product_id),
  constraint order_items_quantity_range check (quantity between 1 and 10),
  constraint order_items_unit_price_min check (unit_price_cents >= 0)
);

-- Indizes auf Fremdschlüsseln (order_items.order_id deckt der Unique-Index ab)
create index if not exists orders_customer_id_idx    on public.orders (customer_id);
create index if not exists order_items_product_id_idx on public.order_items (product_id);

-- ---------------------------------------------------------------------------
-- Funktionen
-- ---------------------------------------------------------------------------

-- Admin-Prüfung: Ist die angemeldete Person Admin?
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;

-- Registrierung: legt das Profil an, Namen aus den Registrierungsangaben.
-- Fehlt ein Name, bleibt das Feld leer; zu lange Namen werden auf 100 Zeichen
-- gekürzt. So scheitert die Registrierung nie an den Prüfregeln.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name)
  values (
    new.id,
    left(coalesce(btrim(new.raw_user_meta_data ->> 'first_name'), ''), 100),
    left(coalesce(btrim(new.raw_user_meta_data ->> 'last_name'), ''), 100)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Zeilenschutz (RLS) auf allen Tabellen
-- ---------------------------------------------------------------------------

alter table public.products    enable row level security;
alter table public.profiles    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- ---------------------------------------------------------------------------
-- Rechte: erst alles entziehen, dann ausdrücklich vergeben
-- ---------------------------------------------------------------------------

revoke all on table public.products    from anon, authenticated;
revoke all on table public.profiles    from anon, authenticated;
revoke all on table public.orders      from anon, authenticated;
revoke all on table public.order_items from anon, authenticated;

-- Produkte: alle lesen, nur Angemeldete schreiben (Policy: nur Admin)
grant select on table public.products to anon, authenticated;
grant insert, update, delete on table public.products to authenticated;

-- Profile: lesen; ändern nur Name und Adresse, nie die Rolle
grant select on table public.profiles to authenticated;
grant update (first_name, last_name, street, postal_code, city)
  on table public.profiles to authenticated;

-- Bestellungen und Positionen: nur lesen
grant select on table public.orders      to authenticated;
grant select on table public.order_items to authenticated;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- products
drop policy if exists "Besucher lesen aktive Produkte" on public.products;
create policy "Besucher lesen aktive Produkte"
  on public.products for select
  to anon
  using (active);

drop policy if exists "Angemeldete lesen aktive Produkte, Admin alle" on public.products;
create policy "Angemeldete lesen aktive Produkte, Admin alle"
  on public.products for select
  to authenticated
  using (active or (select private.is_admin()));

drop policy if exists "Admin legt Produkte an" on public.products;
create policy "Admin legt Produkte an"
  on public.products for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "Admin ändert Produkte" on public.products;
create policy "Admin ändert Produkte"
  on public.products for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "Admin löscht Produkte" on public.products;
create policy "Admin löscht Produkte"
  on public.products for delete
  to authenticated
  using ((select private.is_admin()));

-- profiles
drop policy if exists "Eigenes Profil lesen, Admin alle" on public.profiles;
create policy "Eigenes Profil lesen, Admin alle"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "Eigenes Profil ändern" on public.profiles;
create policy "Eigenes Profil ändern"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- orders
drop policy if exists "Eigene Bestellungen lesen, Admin alle" on public.orders;
create policy "Eigene Bestellungen lesen, Admin alle"
  on public.orders for select
  to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));

-- order_items
drop policy if exists "Positionen eigener Bestellungen lesen, Admin alle" on public.order_items;
create policy "Positionen eigener Bestellungen lesen, Admin alle"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders o
      where o.id = order_items.order_id
        and o.customer_id = (select auth.uid())
    )
    or (select private.is_admin())
  );

commit;
