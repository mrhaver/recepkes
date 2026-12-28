-- Melding met de uitgaven aan het eind van de week/maand, en Recepkes Wrapped (jaaroverzicht).
alter table push_prefs drop constraint if exists push_prefs_off_check;
alter table push_prefs add constraint push_prefs_off_check
  check (off <@ array['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering', 'aanvraag', 'uitgaven']);

create or replace function wrapped(p_jaar int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h uuid := (select household_id from household_members where user_id = auth.uid());
  van timestamptz := make_timestamp(p_jaar, 1, 1, 0, 0, 0) at time zone 'Europe/Amsterdam';
  tot timestamptz := make_timestamp(p_jaar + 1, 1, 1, 0, 0, 0) at time zone 'Europe/Amsterdam';
begin
  if h is null then return null; end if;
  return jsonb_build_object(
    'recepten', (select count(*) from recipes where household_id = h and created_at >= van and created_at < tot),
    'maaltijden', (select count(*) from meal_plan where household_id = h and day >= make_date(p_jaar, 1, 1) and day <= make_date(p_jaar, 12, 31)),
    'tellingen', (select coalesce(jsonb_object_agg(soort, n), '{}') from (
      select soort, count(*) n from household_stats where household_id = h and created_at >= van and created_at < tot group by soort) x),
    'top_gerechten', (select coalesce(jsonb_agg(jsonb_build_object('naam', title, 'aantal', n) order by n desc, title), '[]') from (
      select r.title, count(*) n from meal_plan m join recipes r on r.id = m.recipe_id
      where m.household_id = h and m.day >= make_date(p_jaar, 1, 1) and m.day <= make_date(p_jaar, 12, 31)
      group by r.id, r.title order by 2 desc, 1 limit 5) x),
    'top_bekeken', (select coalesce(jsonb_agg(jsonb_build_object('naam', naam, 'aantal', n) order by n desc, naam), '[]') from (
      select max(naam) naam, count(*) n from household_stats
      where household_id = h and soort = 'recept_bekeken' and created_at >= van and created_at < tot
      group by ref_id order by 2 desc, 1 limit 3) x),
    'top_gekocht', (select coalesce(jsonb_agg(jsonb_build_object('naam', naam, 'aantal', n) order by n desc, naam), '[]') from (
      select initcap(lower(naam)) naam, count(*) n from household_stats
      where household_id = h and soort = 'boodschap_gekocht' and created_at >= van and created_at < tot and naam is not null
      group by 1 order by 2 desc, 1 limit 5) x),
    'top_beoordeeld', (select coalesce(jsonb_agg(jsonb_build_object('naam', title, 'aantal', cijfer) order by cijfer desc, title), '[]') from (
      select r.title, round(avg(b.score), 1) cijfer from recipe_ratings b join recipes r on r.id = b.recipe_root and r.household_id = h
      where b.household_id = h and b.updated_at >= van and b.updated_at < tot
      group by r.id, r.title order by 2 desc, 1 limit 3) x));
end $$;
revoke all on function wrapped(int) from public, anon;
grant execute on function wrapped(int) to authenticated;
