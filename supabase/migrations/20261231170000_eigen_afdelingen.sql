-- Afdelingen per huishouden: die van Recepkes, of een eigen lijst met eigen volgorde.
create table household_categories (
  household_id uuid primary key references households on delete cascade,
  eigen        boolean not null default false,
  lijst        jsonb not null default '[]' check (jsonb_typeof(lijst) = 'array'),
  updated_at   timestamptz not null default now()
);
alter table household_categories enable row level security;
create policy "afdelingen van je huishouden lezen" on household_categories for select to authenticated using (is_member(household_id));
revoke all on household_categories from anon, authenticated;
grant select on household_categories to authenticated, service_role;

-- Opslaan gaat via deze functie: die controleert de lijst en zet bij hernoemen de producten mee.
create or replace function set_household_categories(p_eigen boolean, p_lijst jsonb, p_oud text default null, p_nieuw text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  h uuid := (select household_id from household_members where user_id = auth.uid());
  n int;
begin
  if h is null then raise exception 'Niet ingelogd' using errcode = '42501'; end if;
  if jsonb_typeof(p_lijst) is distinct from 'array' then raise exception 'Ongeldige lijst'; end if;
  n := jsonb_array_length(p_lijst);
  if n > 40 then raise exception 'Hooguit 40 afdelingen'; end if;
  if exists (select 1 from jsonb_array_elements(p_lijst) e
             where coalesce(char_length(btrim(e->>'naam')), 0) not between 1 and 40) then
    raise exception 'Geef elke afdeling een naam van hooguit 40 tekens';
  end if;
  if (select count(distinct lower(btrim(e->>'naam'))) from jsonb_array_elements(p_lijst) e) <> n then
    raise exception 'Die afdeling bestaat al';
  end if;
  if n > 0 and not exists (select 1 from jsonb_array_elements(p_lijst) e where e->>'naam' = 'Overig') then
    raise exception 'Overig blijft altijd bestaan';
  end if;

  insert into household_categories (household_id, eigen, lijst) values (h, p_eigen, p_lijst)
  on conflict (household_id) do update set eigen = excluded.eigen, lijst = excluded.lijst, updated_at = now();

  if p_oud is not null and p_nieuw is not null and p_oud <> p_nieuw and p_oud <> 'Overig' then
    update ingredients set category = btrim(p_nieuw) where household_id = h and category = p_oud;
    update shopping_items set category = btrim(p_nieuw) where household_id = h and category = p_oud;
  end if;
end $$;
revoke all on function set_household_categories(boolean, jsonb, text, text) from public, anon;
grant execute on function set_household_categories(boolean, jsonb, text, text) to authenticated;

-- Hernoemt het beheer een Recepkes-afdeling, dan blijft de koppeling in eigen lijsten kloppen.
create or replace function categories_bron_bijwerken() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update household_categories set lijst = (
    select coalesce(jsonb_agg(case when e->>'bron' = old.name then jsonb_set(e, '{bron}', to_jsonb(new.name)) else e end order by i), '[]')
    from jsonb_array_elements(lijst) with ordinality as x(e, i))
  where lijst @> jsonb_build_array(jsonb_build_object('bron', old.name));
  return null;
end $$;
revoke all on function categories_bron_bijwerken() from public, anon, authenticated;
create trigger categories_bron after update of name on categories for each row execute function categories_bron_bijwerken();
