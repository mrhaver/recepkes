-- Seintje na vast 5 dagen wegblijven, afgestemd op wat iemand het meest gebruikte (laatste 90 dagen).
drop function if exists push_claim_reminders();
create function push_claim_reminders()
returns table (user_id uuid, household_id uuid, suggestion text, focus text)
language sql security definer set search_path = public as $$
  with due as (
    update push_prefs p set last_reminder_at = now()
     where p.last_active_at < now() - interval '5 days'
       and (p.last_reminder_at is null or p.last_reminder_at < p.last_active_at)
       and not ('herinnering' = any (p.off))
       and exists (select 1 from push_subscriptions s where s.user_id = p.user_id)
    returning p.user_id
  )
  select d.user_id, m.household_id,
         (select r.title from recipes r
           where r.household_id = m.household_id
             and not exists (select 1 from meal_plan mp where mp.recipe_id = r.id and mp.day > current_date - 21)
           order by random() limit 1),
         (select g.focus from (
            select case
              when a.naam in ('Boodschappen', 'Boodschap toegevoegd', 'Boodschap aangepast') then 'boodschappen'
              when a.naam = 'Weekmenu' then 'weekmenu'
              when a.naam in ('Recepten', 'Recept bekijken', 'Nieuw recept', 'Recept van foto', 'Recept van link', 'Recept uit PDF') then 'recepten'
              when a.naam in ('Chatbericht aan Chefke', 'Wat kan ik maken (foto)') then 'chefke'
              when a.naam in ('Uitgaven', 'Bon gescand', 'Bon opgeslagen') then 'uitgaven'
            end as focus
            from analytics_events a
            where a.user_id = d.user_id and a.created_at > now() - interval '90 days') g
          where g.focus is not null group by g.focus order by count(*) desc, g.focus limit 1)
    from due d join household_members m on m.user_id = d.user_id;
$$;

revoke all on function push_claim_reminders() from public, anon, authenticated;
grant execute on function push_claim_reminders() to service_role;
