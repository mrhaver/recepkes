-- Nieuwe indeling van de abonnementen:
--   Afwasser (gratis): alles een beetje (tot 10 recepten, 1 AI-import per dag), geen meldingen, kaarten of koppelingen.
--   Hulpkok (€1,50 p/m): alles, maar met limieten (tot 100 recepten, 3 AI-imports per dag, tot 10 kaarten).
--   Chef-kok (€3 p/m): alles, onbeperkt (10 AI-imports per dag).
-- AI-imports = recept van foto plus recept van link samen.
-- Ga je naar een kleiner abonnement, dan blijven je oudste recepten (tot het maximum) open; de rest gaat op slot (niet weg).

alter table plans add column if not exists daily_ai_imports int;            -- foto + link samen; null = onbeperkt
alter table plans add column if not exists meldingen boolean not null default true;
alter table plans add column if not exists max_cards int;                   -- 0 = geen kaarten, null = onbeperkt

update plans set quota_period = 'dag', daily_ai_imports = 1, daily_ai_photos = 1, daily_ai_urls = 1,
  daily_ai_chats = 3, daily_ai_images = 1, daily_ai_shopping = 1,
  max_recipes = 10, max_cards = 0, meldingen = false, siri = false, price_cents = 0,
  description = 'Gratis: van alles een beetje. Tot 10 recepten en elke dag 1 recept importeren met AI.'
where id = 'afwasser';
update plans set quota_period = 'dag', daily_ai_imports = 3, daily_ai_photos = 3, daily_ai_urls = 3,
  max_recipes = 100, max_cards = 10, meldingen = true, siri = true, price_cents = 150,
  description = 'Voor €1,50 per maand: alles, met ruime limieten. Ook meldingen, kaarten en koppelingen.'
where id = 'hulpkok';
update plans set quota_period = 'dag', daily_ai_imports = 10, daily_ai_photos = 10, daily_ai_urls = 10,
  daily_ai_chats = null, daily_ai_images = 10, daily_ai_shopping = null,
  max_recipes = null, max_cards = null, meldingen = true, siri = true, price_cents = 300,
  description = 'Voor €3 per maand: alles, zonder limieten.'
where id = 'chef';

-- Foto en link tellen samen als AI-import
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
    raise exception 'DAGLIMIET: Je hebt % al % % gebruikt (limiet %).',
      case period when 'week' then 'deze week' else 'vandaag' end,
      used, case when p_kind in ('recipe_photo', 'recipe_url') then 'AI-imports' when p_kind = 'chat' then 'chatberichten'
                 when p_kind = 'recipe_image' then 'AI-plaatjes' else 'AI-boodschappenlijsten' end, lim;
  end if;

  insert into ai_usage (household_id, user_id, kind) values (p_household, p_user, p_kind) returning id into new_id;
  return new_id;
end $$;

create or replace function ai_quota() returns json
language sql stable security definer set search_path = public as $$
  with m as (
    select h.id as household_id, h.plan_until, h.stripe_status, h.stripe_subscription_id, p.*
    from household_members hm
    join households h on h.id = hm.household_id
    join plans p on p.id = h.plan
    where hm.user_id = auth.uid()
  ), u as (
    select
      count(*) filter (where a.kind in ('recipe_photo', 'recipe_url')) as imports,
      count(*) filter (where a.kind = 'chat')         as chats,
      count(*) filter (where a.kind = 'recipe_image') as images,
      count(*) filter (where a.kind = 'shopping')     as shopping
    from ai_usage a join m on a.household_id = m.household_id
    where a.created_at >= ai_period_start(m.quota_period)
  )
  select json_build_object(
    'plan', m.id,
    'plan_name', m.name,
    'period', m.quota_period,
    'max_recipes', m.max_recipes,
    'recipes', (select count(*) from recipes r where r.household_id = m.household_id),
    'siri', m.siri,
    'meldingen', m.meldingen,
    'max_cards', m.max_cards,
    'cards', (select count(*) from cards c where c.owner_id = auth.uid() or c.household_id = m.household_id),
    -- foto en link delen één teller: dezelfde waarden onder beide namen (oudere app-versies lezen limit/url_limit)
    'import_limit', m.daily_ai_imports,
    'import_used', u.imports,
    'import_remaining', case when m.daily_ai_imports is null then null else greatest(0, m.daily_ai_imports - u.imports) end,
    'limit', m.daily_ai_imports,
    'used', u.imports,
    'remaining', case when m.daily_ai_imports is null then null else greatest(0, m.daily_ai_imports - u.imports) end,
    'url_limit', m.daily_ai_imports,
    'url_used', u.imports,
    'url_remaining', case when m.daily_ai_imports is null then null else greatest(0, m.daily_ai_imports - u.imports) end,
    'chat_limit', m.daily_ai_chats,
    'chat_used', u.chats,
    'chat_remaining', case when m.daily_ai_chats is null then null else greatest(0, m.daily_ai_chats - u.chats) end,
    'image_limit', m.daily_ai_images,
    'image_used', u.images,
    'image_remaining', case when m.daily_ai_images is null then null else greatest(0, m.daily_ai_images - u.images) end,
    'shopping_limit', m.daily_ai_shopping,
    'shopping_used', u.shopping,
    'shopping_remaining', case when m.daily_ai_shopping is null then null else greatest(0, m.daily_ai_shopping - u.shopping) end,
    'price_cents', m.price_cents,
    'plan_until', m.plan_until,
    'stripe_status', m.stripe_status,
    'has_subscription', m.stripe_subscription_id is not null
  )
  from m cross join u;
$$;

-- Recept op slot: het huishouden heeft meer recepten dan het abonnement toestaat en dit is niet een van de oudste.
-- In de app op te vragen als berekend veld: select=*,op_slot:recipe_op_slot
create or replace function recipe_op_slot(r recipes) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.max_recipes from households h join plans p on p.id = h.plan where h.id = r.household_id)
      <= (select count(*) from recipes x
           where x.household_id = r.household_id and (x.created_at, x.id) < (r.created_at, r.id)),
    false);
$$;
grant execute on function recipe_op_slot(recipes) to authenticated;

-- Een recept op slot kun je niet meer aanpassen (wel verwijderen; dan komt er een ander vrij)
create or replace function recipe_guard_slot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if recipe_op_slot(old) then
    raise exception 'OPSLOT: Dit recept zit op slot met je huidige abonnement.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists recipes_slot on recipes;
create trigger recipes_slot before update on recipes for each row execute function recipe_guard_slot();

-- Kaarten pas vanaf Hulpkok, met een maximum
create or replace function check_card_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_household uuid;
  v_max int;
  v_plan text;
begin
  select hm.household_id, p.max_cards, p.name into v_household, v_max, v_plan
    from household_members hm join households h on h.id = hm.household_id join plans p on p.id = h.plan
   where hm.user_id = new.owner_id;
  if v_max = 0 then
    raise exception 'KAARTEN: Kaarten zitten niet in het abonnement %.', v_plan using errcode = 'P0001';
  end if;
  if v_max is not null
     and (select count(*) from cards c where c.owner_id = new.owner_id or c.household_id = v_household) >= v_max then
    raise exception 'KAARTLIMIET: Met het abonnement % kun je tot % kaarten bewaren.', v_plan, v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists cards_limit on cards;
create trigger cards_limit before insert on cards for each row execute function check_card_limit();

-- Pushmeldingen alleen als het abonnement van het huishouden ze bevat
create or replace function push_targets(p_household uuid, p_actor uuid, p_kind text)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text, lang text)
language sql stable security definer set search_path = public, auth as $$
  select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.lang
    from push_subscriptions s
    join household_members m on m.user_id = s.user_id and m.household_id = p_household
    left join push_prefs p on p.user_id = s.user_id
   where s.user_id is distinct from p_actor
     and exists (select 1 from households h join plans pl on pl.id = h.plan where h.id = p_household and pl.meldingen)
     and (p_kind <> 'aanvraag' or m.role = 'beheerder')
     and not (p_kind = any (coalesce(p.off, '{}')))
     and (s.session_id is null or exists (
           select 1 from auth.sessions a
            where a.id = s.session_id and a.user_id = s.user_id and (a.not_after is null or a.not_after > now())));
$$;
