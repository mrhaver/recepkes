-- Beheer: details van één huishouden (alleen aantallen, geen inhoud en geen namen van leden).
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
    'laatst_actief', (select max(created_at) from analytics_events where user_id = any (leden)),
    'meldingen_toestellen', (select count(*) from push_subscriptions where user_id = any (leden)),
    'koppelingen', (select count(*) from link_tokens where household_id = p_id)
  );
end;
$$;
revoke all on function admin_household_detail(uuid) from public, anon;
grant execute on function admin_household_detail(uuid) to authenticated;
