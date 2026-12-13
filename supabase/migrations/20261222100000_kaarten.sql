-- Kaarten: klantenkaarten (Bonuskaart, Jumbo Extra's, Lidl Plus, …) en cadeaukaarten (met saldo, pincode, vervaldatum).
-- Gedeeld = household_id gezet: iedereen in het huishouden ziet en gebruikt hem.
-- Alleen voor jezelf = household_id leeg: alleen de eigenaar ziet hem (die gaat ook mee als je van huishouden wisselt).
-- Wordt een huishouden verwijderd, dan worden de gedeelde kaarten weer persoonlijke kaarten van wie ze toevoegde.

create table if not exists cards (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  household_id  uuid references households(id) on delete set null,
  kind          text not null check (kind in ('klantenkaart', 'cadeaukaart')),
  brand         text,                -- id uit de lijst met bekende kaarten (src/lib/kaarten.ts), leeg = eigen kaart
  name          text not null check (length(trim(name)) between 1 and 60),
  number        text not null check (length(number) between 1 and 200),
  format        text not null default 'auto'
                check (format in ('auto', 'ean13', 'ean8', 'upc', 'code128', 'code39', 'itf', 'qr', 'tekst')),
  color         text check (color ~ '^#[0-9a-fA-F]{6}$'),
  pin           text check (length(pin) <= 20),
  balance_cents integer check (balance_cents >= 0),
  expires_on    date,
  note          text check (length(note) <= 500),
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists cards_household on cards (household_id);
create index if not exists cards_owner on cards (owner_id);

alter table cards enable row level security;
drop policy if exists "kaarten lezen" on cards;
create policy "kaarten lezen" on cards for select
  using (owner_id = auth.uid() or (household_id is not null and is_member(household_id)));
drop policy if exists "kaarten toevoegen" on cards;
create policy "kaarten toevoegen" on cards for insert
  with check (owner_id = auth.uid() and (household_id is null or is_member(household_id)));
drop policy if exists "kaarten wijzigen" on cards;
create policy "kaarten wijzigen" on cards for update
  using (owner_id = auth.uid() or (household_id is not null and is_member(household_id)))
  with check ((household_id is null and owner_id = auth.uid()) or (household_id is not null and is_member(household_id)));
drop policy if exists "kaarten verwijderen" on cards;
create policy "kaarten verwijderen" on cards for delete
  using (owner_id = auth.uid() or (household_id is not null and is_member(household_id)));

revoke all on cards from anon;
grant select, insert, delete on cards to authenticated;
grant update (household_id, kind, brand, name, number, format, color, pin, balance_cents, expires_on, note, last_used_at)
  on cards to authenticated;

-- Delen of niet meer delen: alleen de eigenaar (anders kan een huisgenoot andermans kaart naar zich toe trekken)
create or replace function cards_guard() returns trigger
language plpgsql as $$
begin
  if new.household_id is distinct from old.household_id and old.owner_id <> auth.uid() then
    raise exception 'ALLEEN_EIGENAAR';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists cards_guard on cards;
create trigger cards_guard before update on cards for each row execute function cards_guard();
