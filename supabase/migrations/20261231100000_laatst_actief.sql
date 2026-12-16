-- Beheer: "laatst actief" kijkt naar alle activiteit van het huishouden, niet alleen naar paginabezoeken.

-- "Laatst actief" van een huishouden: het laatste moment dat er iets gebeurde, niet alleen een paginabezoek.
-- Telt mee: app gebruikt (analytics), Chefke (ai_usage) en alles in household_stats (boodschappen, weekmenu, cijfers, ...).
create or replace function household_laatst_actief(p_id uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select max(e.created_at) from analytics_events e join household_members m on m.user_id = e.user_id
      where m.household_id = p_id),
    (select max(created_at) from ai_usage where household_id = p_id),
    (select max(created_at) from household_stats where household_id = p_id)
  );
$$;
revoke all on function household_laatst_actief(uuid) from public, anon, authenticated;

create or replace function admin_households_zoek(p_zoek text default '', p_plan text default null,
  p_sortering text default 'nieuw', p_limit int default 25, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  zoek text := '%' || replace(replace(btrim(coalesce(p_zoek, '')), '%', ''), '_', '') || '%';
  res jsonb;
begin
  perform assert_admin();
  with basis as (
    select h.id, h.name, h.plan, h.created_at,
      (select count(*) from household_members m where m.household_id = h.id) as members,
      (select count(*) from recipes r where r.household_id = h.id) as recipes,
      (select count(*) from ai_usage a where a.household_id = h.id and a.created_at >= ai_day_start()) as ai_today,
      household_laatst_actief(h.id) as laatst_actief
    from households h
    where h.name ilike zoek
  ), gefilterd as (
    select * from basis where p_plan is null or plan = p_plan
  )
  select jsonb_build_object(
    'totaal', (select count(*) from gefilterd),
    'per_plan', (select coalesce(jsonb_object_agg(plan, n), '{}') from (select plan, count(*) n from basis group by plan) x),
    'rijen', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from (
      select * from gefilterd
      order by
        case when p_sortering = 'naam' then lower(name) end,
        case when p_sortering = 'actief' then laatst_actief end desc nulls last,
        case when p_sortering = 'recepten' then recipes end desc,
        created_at desc
      limit least(greatest(coalesce(p_limit, 25), 1), 100) offset greatest(coalesce(p_offset, 0), 0)) r)
  ) into res;
  return res;
end;
$$;


create or replace function admin_household_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h households;
  vanaf timestamptz := now() - interval '30 days';
  leden uuid[];
begin
  perform assert_admin();
  select * into h from households where id = p_id;
  if h.id is null then raise exception 'Huishouden niet gevonden'; end if;
  select coalesce(array_agg(user_id), '{}') into leden from household_members where household_id = p_id;
  return jsonb_build_object(
    'id', h.id, 'name', h.name, 'plan', h.plan, 'created_at', h.created_at,
    'plan_until', h.plan_until, 'stripe_status', h.stripe_status, 'toegang', h.toegang,
    'leden', cardinality(leden),
    'beheerders', (select count(*) from household_members where household_id = p_id and role = 'beheerder'),
    'recepten', (select count(*) from recipes where household_id = p_id),
    'recepten_30', (select count(*) from recipes where household_id = p_id and created_at >= vanaf),
    'gedeeld', (select count(*) from recipes where household_id = p_id and share_token is not null),
    'ingredienten', (select count(*) from ingredients where household_id = p_id),
    'kaarten', (select count(*) from cards where household_id = p_id),
    'boodschappen_open', (select count(*) from shopping_items where household_id = p_id and not checked),
    'weekmenu_komend', (select count(*) from meal_plan where household_id = p_id and day >= (now() at time zone 'Europe/Amsterdam')::date),
    'chefke_vandaag', (select count(*) from ai_usage where household_id = p_id and created_at >= ai_day_start()),
    'imports_30', (select count(*) from ai_usage where household_id = p_id and kind in ('recipe_photo', 'recipe_url') and created_at >= vanaf),
    'chat_30', (select count(*) from ai_usage where household_id = p_id and kind = 'chat' and created_at >= vanaf),
    'stats_30', (select coalesce(jsonb_object_agg(soort, n), '{}') from (
        select soort, count(*) n from household_stats where household_id = p_id and created_at >= vanaf group by soort) x),
    'actieve_dagen_30', (select count(distinct (created_at at time zone 'Europe/Amsterdam')::date) from analytics_events
        where user_id = any (leden) and created_at >= vanaf),
    'laatst_actief', household_laatst_actief(p_id),
    'meldingen_toestellen', (select count(*) from push_subscriptions where user_id = any (leden)),
    'koppelingen', (select count(*) from link_tokens where household_id = p_id)
  );
end;
$$;
