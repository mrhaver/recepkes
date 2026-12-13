-- Rollback van 20261223100000_abonnementen_indeling.sql: oude limieten en prijzen, geen slot/kaartlimiet, meldingen voor iedereen
drop trigger if exists recipes_slot on recipes;
drop function if exists recipe_guard_slot();
drop function if exists recipe_op_slot(recipes);
drop trigger if exists cards_limit on cards;
drop function if exists check_card_limit();

update plans set quota_period = 'week', daily_ai_photos = 3, daily_ai_urls = 3, daily_ai_chats = 5, daily_ai_images = 0,
  daily_ai_shopping = 0, max_recipes = 25, siri = false, price_cents = 0,
  description = 'Gratis proberen: recepten (tot 25), weekmenu en boodschappen, met elke week een paar AI-proefjes.'
where id = 'afwasser';
update plans set quota_period = 'dag', daily_ai_photos = 20, daily_ai_urls = 50, max_recipes = null, siri = true, price_cents = 100,
  description = 'Voor €1 per maand: meer AI-imports, Chefke als kookhulp en Siri.'
where id = 'hulpkok';
update plans set quota_period = 'dag', daily_ai_photos = null, daily_ai_urls = null, daily_ai_chats = null, daily_ai_images = 10,
  daily_ai_shopping = null, max_recipes = null, siri = true, price_cents = 200,
  description = 'Voor €2 per maand: alles onbeperkt.'
where id = 'chef';

create or replace function reserve_ai(p_household uuid, p_user uuid, p_kind text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  lim int;
  plan_name text;
  period text;
  used int;
  new_id bigint;
begin
  if p_kind not in ('recipe_photo', 'recipe_url', 'chat', 'recipe_image', 'shopping') then raise exception 'Onbekende soort %', p_kind; end if;

  select case p_kind when 'recipe_url' then p.daily_ai_urls when 'chat' then p.daily_ai_chats
                     when 'recipe_image' then p.daily_ai_images when 'shopping' then p.daily_ai_shopping
                     else p.daily_ai_photos end,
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
  where household_id = p_household and kind = p_kind and created_at >= ai_period_start(period);
  if lim is not null and used >= lim then
    raise exception 'DAGLIMIET: Je hebt % al % % gebruikt (limiet %).',
      case period when 'week' then 'deze week' else 'vandaag' end,
      used, case p_kind when 'recipe_url' then 'AI-links' when 'chat' then 'chatberichten'
                        when 'recipe_image' then 'AI-plaatjes' when 'shopping' then 'AI-boodschappenlijsten'
                        else 'AI-foto''s' end, lim;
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
      count(*) filter (where a.kind = 'recipe_photo') as photos,
      count(*) filter (where a.kind = 'recipe_url')   as urls,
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
    'limit', m.daily_ai_photos,
    'used', u.photos,
    'remaining', case when m.daily_ai_photos is null then null else greatest(0, m.daily_ai_photos - u.photos) end,
    'url_limit', m.daily_ai_urls,
    'url_used', u.urls,
    'url_remaining', case when m.daily_ai_urls is null then null else greatest(0, m.daily_ai_urls - u.urls) end,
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

create or replace function push_targets(p_household uuid, p_actor uuid, p_kind text)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text, lang text)
language sql stable security definer set search_path = public, auth as $$
  select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.lang
    from push_subscriptions s
    join household_members m on m.user_id = s.user_id and m.household_id = p_household
    left join push_prefs p on p.user_id = s.user_id
   where s.user_id is distinct from p_actor
     and (p_kind <> 'aanvraag' or m.role = 'beheerder')
     and not (p_kind = any (coalesce(p.off, '{}')))
     and (s.session_id is null or exists (
           select 1 from auth.sessions a
            where a.id = s.session_id and a.user_id = s.user_id and (a.not_after is null or a.not_after > now())));
$$;

alter table plans drop column if exists daily_ai_imports;
alter table plans drop column if exists meldingen;
alter table plans drop column if exists max_cards;
