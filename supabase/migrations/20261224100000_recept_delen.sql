-- Recept delen vanuit andere apps (iPhone-deelmenu via een opdracht) met een koppelcode.
-- De Edge Function recipe-from-url leest de link in; deze functies controleren de code en bewaren het recept.
-- Alleen voor de service role (de Edge Function), net als link_add_shopping.

-- Koppelcode controleren: geeft gebruiker, huishouden en taal, of een foutcode (ongeldig, abonnement, limiet).
create or replace function link_resolve(p_token text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_tok link_tokens;
begin
  select * into v_tok from link_tokens where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if v_tok.id is null then return jsonb_build_object('error', 'ongeldig'); end if;
  if not exists (select 1 from household_members where user_id = v_tok.user_id and household_id = v_tok.household_id) then
    return jsonb_build_object('error', 'ongeldig', 'lang', v_tok.lang);
  end if;
  -- Koppelingen horen bij het abonnement (Hulpkok en Chef-kok)
  if not exists (select 1 from households h join plans p on p.id = h.plan where h.id = v_tok.household_id and p.siri) then
    return jsonb_build_object('error', 'abonnement', 'lang', v_tok.lang);
  end if;
  if v_tok.uses_day = current_date and v_tok.uses_count >= 100 then
    return jsonb_build_object('error', 'limiet', 'lang', v_tok.lang);
  end if;
  update link_tokens
     set last_used_at = now(),
         uses_count = case when uses_day = current_date then uses_count + 1 else 1 end,
         uses_day = current_date
   where id = v_tok.id;
  return jsonb_build_object('user_id', v_tok.user_id, 'household_id', v_tok.household_id, 'lang', v_tok.lang);
end $$;

-- Ingelezen recept bewaren in het huishouden van de koppelcode. p_recipe zoals recipe-from-url het teruggeeft:
-- { title, description, servings, prep_minutes, tags[], steps[], source, image_url, image_credit,
--   ingredients: [{ name, quantity, unit, note, category, existing_ingredient_id }] }
-- Fouten van de receptlimiet (RECEPTLIMIET) komen gewoon door.
create or replace function link_save_recipe(p_token text, p_recipe jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_tok link_tokens;
  v_recipe uuid;
  v_item jsonb;
  v_name text;
  v_unit text;
  v_ing uuid;
  v_pos int := 0;
begin
  select * into v_tok from link_tokens where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if v_tok.id is null or not exists (select 1 from household_members where user_id = v_tok.user_id and household_id = v_tok.household_id) then
    raise exception 'ONGELDIG: Deze koppelcode werkt niet (meer).';
  end if;

  insert into recipes (household_id, title, description, servings, prep_minutes, steps, tags, source, image_url, image_credit)
  values (
    v_tok.household_id,
    left(coalesce(nullif(trim(p_recipe->>'title'), ''), 'Recept'), 200),
    nullif(trim(p_recipe->>'description'), ''),
    greatest(1, least(100, coalesce(nullif(p_recipe->>'servings', '')::numeric::int, 4))),
    nullif(p_recipe->>'prep_minutes', '')::numeric::int,
    coalesce((select array_agg(trim(s)) from jsonb_array_elements_text(coalesce(p_recipe->'steps', '[]')) s where trim(s) <> ''), '{}'),
    coalesce((select array_agg(distinct lower(trim(s))) from jsonb_array_elements_text(coalesce(p_recipe->'tags', '[]')) s where trim(s) <> ''), '{}'),
    nullif(left(p_recipe->>'source', 2000), ''),
    nullif(left(p_recipe->>'image_url', 2000), ''),
    case when nullif(p_recipe->>'image_url', '') is not null then nullif(left(p_recipe->>'image_credit', 200), '') end
  )
  returning id into v_recipe;

  for v_item in select * from jsonb_array_elements(coalesce(p_recipe->'ingredients', '[]')) limit 80 loop
    v_name := left(trim(v_item->>'name'), 80);
    continue when v_name is null or v_name = '';
    v_unit := nullif(trim(v_item->>'unit'), '');
    v_ing := null;
    -- Bestaand ingrediënt van dit huishouden (door de AI gekoppeld, of met dezelfde naam), anders aanmaken
    if nullif(v_item->>'existing_ingredient_id', '') is not null then
      select id into v_ing from ingredients
       where id = (v_item->>'existing_ingredient_id')::uuid and household_id = v_tok.household_id;
    end if;
    if v_ing is null then
      select id into v_ing from ingredients where household_id = v_tok.household_id and lower(name) = lower(v_name);
    end if;
    if v_ing is null then
      insert into ingredients (household_id, name, category, default_unit)
      values (v_tok.household_id, upper(left(v_name, 1)) || substr(v_name, 2), coalesce(nullif(v_item->>'category', ''), 'Overig'), v_unit)
      on conflict (household_id, lower(name)) do update set name = ingredients.name
      returning id into v_ing;
    end if;
    insert into recipe_ingredients (recipe_id, ingredient_id, quantity, unit, note, position)
    values (v_recipe, v_ing, nullif(v_item->>'quantity', '')::numeric, v_unit, nullif(trim(v_item->>'note'), ''), v_pos);
    v_pos := v_pos + 1;
  end loop;

  return jsonb_build_object('id', v_recipe, 'title', (select title from recipes where id = v_recipe), 'lang', v_tok.lang,
                            'household', (select name from households where id = v_tok.household_id));
end $$;

revoke all on function link_resolve(text) from public, anon, authenticated;
revoke all on function link_save_recipe(text, jsonb) from public, anon, authenticated;
grant execute on function link_resolve(text) to service_role;
grant execute on function link_save_recipe(text, jsonb) to service_role;
