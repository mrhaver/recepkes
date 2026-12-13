-- Limietmelding in gewone taal: Chefke leest de recepten in (niet "de AI").
create or replace function reserve_ai(p_household uuid, p_user uuid, p_kind text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  lim int;
  plan_name text;
  period text;
  used int;
  new_id bigint;
  kinds text[];
begin
  if p_kind not in ('recipe_photo', 'recipe_url', 'chat', 'recipe_image', 'shopping') then raise exception 'Onbekende soort %', p_kind; end if;
  kinds := case when p_kind in ('recipe_photo', 'recipe_url') then array['recipe_photo', 'recipe_url'] else array[p_kind] end;

  select case when p_kind in ('recipe_photo', 'recipe_url') then p.daily_ai_imports when p_kind = 'chat' then p.daily_ai_chats
              when p_kind = 'recipe_image' then p.daily_ai_images else p.daily_ai_shopping end,
         p.name, p.quota_period
  into lim, plan_name, period
  from households h join plans p on p.id = h.plan
  where h.id = p_household
  for update of h;
  if not found then raise exception 'Huishouden niet gevonden'; end if;

  if lim = 0 then
    raise exception 'GEENTOEGANG: Dit zit niet in het abonnement %.', plan_name;
  end if;

  select count(*) into used from ai_usage
  where household_id = p_household and kind = any (kinds) and created_at >= ai_period_start(period);
  if lim is not null and used >= lim then
    if p_kind in ('recipe_photo', 'recipe_url') then
      raise exception 'DAGLIMIET: Chefke heeft % al % recepten voor je ingelezen (limiet %).',
        case period when 'week' then 'deze week' else 'vandaag' end, used, lim;
    end if;
    raise exception 'DAGLIMIET: Je hebt % al % % gebruikt (limiet %).',
      case period when 'week' then 'deze week' else 'vandaag' end,
      used, case when p_kind = 'chat' then 'chatberichten'
                 when p_kind = 'recipe_image' then 'foto''s zoeken' else 'boodschappenlijsten uit tekst of foto' end, lim;
  end if;

  insert into ai_usage (household_id, user_id, kind) values (p_household, p_user, p_kind) returning id into new_id;
  return new_id;
end $$;
