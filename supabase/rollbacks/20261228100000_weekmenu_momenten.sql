-- Rollback van 20261228100000_weekmenu_momenten.sql (alles terug naar één soort maaltijd)
create or replace function push_today()
returns table (household_id uuid, titles text[])
language sql stable security definer set search_path = public as $$
  select mp.household_id, array_agg(r.title order by mp.created_at)
    from meal_plan mp join recipes r on r.id = mp.recipe_id
   where mp.day = (now() at time zone 'Europe/Amsterdam')::date
   group by 1;
$$;

create or replace function push_trg_meal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform push_enqueue(new.household_id, push_actor(), 'weekmenu', new.recipe_id,
                       (select title from recipes where id = new.recipe_id), jsonb_build_object('day', new.day));
  return null;
end $$;

revoke all on function push_today(), push_trg_meal() from public, anon, authenticated;
alter table meal_plan drop column if exists moment;
