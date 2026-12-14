-- Rollback van 20261227100000_beoordelingen_statistieken.sql
drop function if exists household_stats_overzicht(int);
drop function if exists stat_log(text, uuid);
drop trigger if exists stats_rating on recipe_ratings;
drop trigger if exists stats_meal on meal_plan;
drop trigger if exists stats_shopping on shopping_items;
drop function if exists stat_trg_shopping();
drop function if exists stat_trg_meal();
drop function if exists stat_trg_rating();
drop function if exists stat_add(uuid, text, uuid, text);
drop table if exists household_stats;
drop function if exists recipe_cijfer(recipes);
drop function if exists shared_recipe_rating(text, int, boolean);
drop function if exists recipe_rating(uuid, int, boolean);
drop function if exists rating_save(uuid, uuid, int);
drop function if exists rating_summary(uuid, uuid);
drop table if exists recipe_ratings;

-- import_shared_recipe zoals in 20261209190000_basis.sql (zonder herkomst)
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

  insert into recipes (household_id, title, description, servings, prep_minutes, steps, tags, source, image_url)
  values (h, src.title, src.description, src.servings, src.prep_minutes, src.steps, src.tags,
          coalesce(src.source, 'Gedeeld recept'), src.image_url)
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
drop function if exists recipe_root(recipes);
alter table recipes drop column if exists origin_recipe_id;
