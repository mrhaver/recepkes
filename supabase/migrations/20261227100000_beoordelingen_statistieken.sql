-- Recepten beoordelen (cijfer 1-10) en statistieken per huishouden bijhouden voor later.

-- 1. Herkomst: een overgenomen recept onthoudt van welk (oorspronkelijk) recept het komt.
--    Geen foreign key: ook als het origineel weg is blijven de beoordelingen bij elkaar.
alter table recipes add column if not exists origin_recipe_id uuid;

create or replace function recipe_root(r recipes) returns uuid
language sql immutable as $$ select coalesce(r.origin_recipe_id, r.id) $$;

create or replace function import_shared_recipe(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  src recipes;
  h uuid;
  new_id uuid;
  ing record;
  ing_id uuid;
begin
  select household_id into h from household_members where user_id = auth.uid();
  if h is null then raise exception 'Je bent nog geen lid van een huishouden'; end if;
  select * into src from recipes where share_token = p_token and p_token is not null;
  if src.id is null then raise exception 'Recept niet gevonden'; end if;

  insert into recipes (household_id, title, description, servings, prep_minutes, steps, tags, source, image_url, origin_recipe_id)
  values (h, src.title, src.description, src.servings, src.prep_minutes, src.steps, src.tags,
          coalesce(src.source, 'Gedeeld recept'), src.image_url, coalesce(src.origin_recipe_id, src.id))
  returning id into new_id;

  for ing in
    select i.name, i.category, i.default_unit, ri.quantity, ri.unit, ri.note, ri.position
    from recipe_ingredients ri join ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = src.id
  loop
    select id into ing_id from ingredients where household_id = h and lower(name) = lower(ing.name);
    if ing_id is null then
      insert into ingredients (household_id, name, category, default_unit)
      values (h, ing.name, ing.category, ing.default_unit) returning id into ing_id;
    end if;
    insert into recipe_ingredients (recipe_id, ingredient_id, quantity, unit, note, position)
    values (new_id, ing_id, ing.quantity, ing.unit, ing.note, ing.position);
  end loop;
  return new_id;
end $$;

-- 2. Beoordelingen: één cijfer per persoon per (oorspronkelijk) recept
create table recipe_ratings (
  recipe_root  uuid not null,
  user_id      uuid not null references auth.users on delete cascade,
  household_id uuid references households on delete set null,
  score        smallint not null check (score between 1 and 10),
  updated_at   timestamptz not null default now(),
  primary key (recipe_root, user_id)
);
create index recipe_ratings_huishouden on recipe_ratings (household_id, recipe_root);
alter table recipe_ratings enable row level security; -- alleen via de functies hieronder

create or replace function rating_summary(p_root uuid, p_household uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mijn', (select score from recipe_ratings where recipe_root = p_root and user_id = auth.uid()),
    'huishouden_gemiddelde', (select round(avg(score), 1) from recipe_ratings where recipe_root = p_root and household_id = p_household),
    'huishouden_aantal', (select count(*) from recipe_ratings where recipe_root = p_root and household_id = p_household),
    'iedereen_gemiddelde', (select round(avg(score), 1) from recipe_ratings where recipe_root = p_root),
    'iedereen_aantal', (select count(*) from recipe_ratings where recipe_root = p_root));
$$;

create or replace function rating_save(p_root uuid, p_household uuid, p_score int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  if p_score is null then
    delete from recipe_ratings where recipe_root = p_root and user_id = auth.uid();
  elsif p_score between 1 and 10 then
    insert into recipe_ratings (recipe_root, user_id, household_id, score)
    values (p_root, auth.uid(), p_household, p_score)
    on conflict (recipe_root, user_id) do update set score = excluded.score, household_id = excluded.household_id, updated_at = now();
  else
    raise exception 'Een cijfer is van 1 tot 10';
  end if;
end $$;

-- Eigen recept (in je huishouden)
create or replace function recipe_rating(p_recipe uuid, p_score int default null, p_opslaan boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  h uuid := (select household_id from household_members where user_id = auth.uid());
  r recipes;
begin
  select * into r from recipes where id = p_recipe and household_id = h;
  if r.id is null then raise exception 'Recept niet gevonden'; end if;
  if p_opslaan then perform rating_save(recipe_root(r), h, p_score); end if;
  return rating_summary(recipe_root(r), h);
end $$;

-- Gedeeld recept (via de deellink, ook van een ander huishouden)
create or replace function shared_recipe_rating(p_token text, p_score int default null, p_opslaan boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  h uuid := (select household_id from household_members where user_id = auth.uid());
  r recipes;
begin
  select * into r from recipes where share_token = p_token and p_token is not null;
  if r.id is null then raise exception 'Recept niet gevonden'; end if;
  if p_opslaan then perform rating_save(recipe_root(r), h, p_score); end if;
  return rating_summary(recipe_root(r), h);
end $$;

-- Voor de receptenlijst: gemiddelde binnen je huishouden
create or replace function recipe_cijfer(r recipes) returns numeric
language sql stable security definer set search_path = public as $$
  select round(avg(score), 1) from recipe_ratings
  where recipe_root = coalesce(r.origin_recipe_id, r.id)
    and household_id = (select household_id from household_members where user_id = auth.uid());
$$;

revoke all on function rating_summary(uuid, uuid), rating_save(uuid, uuid, int) from public, anon, authenticated;
revoke all on function recipe_rating(uuid, int, boolean), shared_recipe_rating(text, int, boolean), recipe_cijfer(recipes) from public, anon;
grant execute on function recipe_rating(uuid, int, boolean), shared_recipe_rating(text, int, boolean), recipe_cijfer(recipes) to authenticated;

-- 3. Statistieken per huishouden (voor grafieken later). Leden kunnen hun eigen huishouden lezen.
create table household_stats (
  id           bigint generated always as identity primary key,
  household_id uuid not null references households on delete cascade,
  user_id      uuid references auth.users on delete set null,
  soort        text not null,
  ref_id       uuid,
  naam         text,
  created_at   timestamptz not null default now()
);
create index household_stats_zoek on household_stats (household_id, soort, created_at);
alter table household_stats enable row level security;
create policy "statistieken van je huishouden" on household_stats for select to authenticated
  using (household_id = (select household_id from household_members where user_id = auth.uid()));
grant select on household_stats to authenticated;

create or replace function stat_add(p_household uuid, p_soort text, p_ref uuid, p_naam text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into household_stats (household_id, user_id, soort, ref_id, naam) values (p_household, auth.uid(), p_soort, p_ref, left(p_naam, 120));
exception when others then null; -- statistieken mogen nooit iets anders laten mislukken
end $$;
revoke all on function stat_add(uuid, text, uuid, text) from public, anon, authenticated;

-- Automatisch: boodschappen erbij, afgevinkt (gekocht), maaltijd ingepland, recept beoordeeld
create or replace function stat_trg_shopping() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform stat_add(new.household_id, 'boodschap_toegevoegd', new.ingredient_id, new.name);
  elsif new.checked and not old.checked then
    perform stat_add(new.household_id, 'boodschap_gekocht', new.ingredient_id, new.name);
  end if;
  return null;
end $$;
create trigger stats_shopping after insert or update of checked on shopping_items for each row execute function stat_trg_shopping();

create or replace function stat_trg_meal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform stat_add(new.household_id, 'maaltijd_gepland', new.recipe_id, (select title from recipes where id = new.recipe_id));
  return null;
end $$;
create trigger stats_meal after insert on meal_plan for each row execute function stat_trg_meal();

create or replace function stat_trg_rating() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.household_id is not null then
    perform stat_add(new.household_id, 'recept_beoordeeld', new.recipe_root, new.score::text);
  end if;
  return null;
end $$;
create trigger stats_rating after insert or update of score on recipe_ratings for each row execute function stat_trg_rating();

revoke all on function stat_trg_shopping(), stat_trg_meal(), stat_trg_rating() from public, anon, authenticated;

-- Vanuit de app: dingen die de database zelf niet ziet. De naam zoekt de database zelf op.
create or replace function stat_log(p_soort text, p_ref uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  h uuid := (select household_id from household_members where user_id = auth.uid());
  n text;
begin
  if h is null then return; end if;
  if p_soort = 'kaart_getoond' then
    select name into n from cards where id = p_ref and (household_id = h or owner_id = auth.uid());
  elsif p_soort in ('recept_bekeken', 'recept_naar_boodschappen', 'recept_gekookt') then
    select title into n from recipes where id = p_ref and household_id = h;
  else
    return;
  end if;
  if n is null then return; end if;
  perform stat_add(h, p_soort, p_ref, n);
end $$;
revoke all on function stat_log(text, uuid) from public, anon;
grant execute on function stat_log(text, uuid) to authenticated;

-- Een klein overzicht voor in de app ("jullie in cijfers")
create or replace function household_stats_overzicht(p_dagen int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h uuid := (select household_id from household_members where user_id = auth.uid());
  vanaf timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dagen, 30), 1), 3650));
begin
  if h is null then return null; end if;
  return jsonb_build_object(
    'tellingen', (select coalesce(jsonb_object_agg(soort, n), '{}') from (
      select soort, count(*) n from household_stats where household_id = h and created_at >= vanaf group by soort) x),
    'top_gekocht', (select coalesce(jsonb_agg(jsonb_build_object('naam', naam, 'aantal', n) order by n desc, naam), '[]') from (
      select initcap(lower(naam)) naam, count(*) n from household_stats
      where household_id = h and soort = 'boodschap_gekocht' and created_at >= vanaf and naam is not null
      group by 1 order by 2 desc, 1 limit 5) x),
    'top_kaarten', (select coalesce(jsonb_agg(jsonb_build_object('naam', naam, 'aantal', n) order by n desc, naam), '[]') from (
      select naam, count(*) n from household_stats
      where household_id = h and soort = 'kaart_getoond' and created_at >= vanaf
      group by 1 order by 2 desc, 1 limit 3) x));
end $$;
revoke all on function household_stats_overzicht(int) from public, anon;
grant execute on function household_stats_overzicht(int) to authenticated;
