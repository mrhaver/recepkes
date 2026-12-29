drop function if exists push_claim_reminders();
create or replace function push_claim_reminders()
returns table (user_id uuid, household_id uuid, suggestion text)
language sql security definer set search_path = public as $$
  with due as (
    update push_prefs p set last_reminder_at = now()
     where p.last_active_at < now() - make_interval(days => p.herinnering_dagen)
       and (p.last_reminder_at is null or p.last_reminder_at < p.last_active_at)
       and not ('herinnering' = any (p.off))
       and exists (select 1 from push_subscriptions s where s.user_id = p.user_id)
    returning p.user_id
  )
  select d.user_id, m.household_id,
         (select r.title from recipes r
           where r.household_id = m.household_id
             and not exists (select 1 from meal_plan mp where mp.recipe_id = r.id and mp.day > current_date - 21)
           order by random() limit 1)
    from due d join household_members m on m.user_id = d.user_id;
$$;

revoke all on function push_claim_reminders() from public, anon, authenticated;
grant execute on function push_claim_reminders() to service_role;
