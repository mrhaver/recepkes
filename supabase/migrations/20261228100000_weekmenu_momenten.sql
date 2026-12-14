-- Weekmenu: per dag meerdere momenten (ontbijt, tussendoor, lunch, diner, snack, toetje).
-- Bestaande gerechten worden diner. De dagelijkse melding kijkt alleen naar het diner van vanavond.

alter table meal_plan add column if not exists moment text not null default 'diner'
  check (moment in ('ontbijt', 'tussendoor', 'lunch', 'diner', 'snack', 'toetje'));

create or replace function push_today()
returns table (household_id uuid, titles text[])
language sql stable security definer set search_path = public as $$
  select mp.household_id, array_agg(r.title order by mp.created_at)
    from meal_plan mp join recipes r on r.id = mp.recipe_id
   where mp.day = (now() at time zone 'Europe/Amsterdam')::date
     and mp.moment = 'diner'
   group by 1;
$$;

create or replace function push_trg_meal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform push_enqueue(new.household_id, push_actor(), 'weekmenu', new.recipe_id,
                       (select title from recipes where id = new.recipe_id), jsonb_build_object('day', new.day, 'moment', new.moment));
  return null;
end $$;

revoke all on function push_today(), push_trg_meal() from public, anon, authenticated;
