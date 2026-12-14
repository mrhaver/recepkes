-- Gebruiksstatistieken (welke pagina's en functies, unieke gebruikers per dag) en een huishoudenslijst
-- die ook bij veel huishoudens werkt (zoeken, filteren, in stukken laden).

create table analytics_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users on delete cascade,
  soort text not null check (soort in ('pagina', 'functie')),
  naam text not null check (length(naam) between 1 and 80)
);
create index analytics_events_tijd on analytics_events (created_at);
-- Geen policies: alleen via de functies hieronder
alter table analytics_events enable row level security;

-- De app stuurt gebeurtenissen in kleine pakketjes (hoogstens 50 tegelijk)
create or replace function log_events(p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or jsonb_typeof(p_events) <> 'array' then return; end if;
  insert into analytics_events (user_id, soort, naam)
  select auth.uid(), e->>'soort', left(btrim(e->>'naam'), 80)
  from (select value as e from jsonb_array_elements(p_events) limit 50) x
  where e->>'soort' in ('pagina', 'functie') and length(btrim(coalesce(e->>'naam', ''))) > 0;
end;
$$;

create or replace function admin_analytics(p_dagen int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  dagen int := least(greatest(coalesce(p_dagen, 30), 1), 365);
  begin_dag date := (now() at time zone 'Europe/Amsterdam')::date - (dagen - 1);
  vanaf timestamptz := begin_dag::timestamp at time zone 'Europe/Amsterdam';
begin
  perform assert_admin();
  return jsonb_build_object(
    'dagen', dagen,
    'gebruikers', (select count(distinct user_id) from analytics_events where created_at >= vanaf),
    'vandaag', (select count(distinct user_id) from analytics_events where created_at >= ai_day_start()),
    'per_dag', (
      select coalesce(jsonb_agg(jsonb_build_object('dag', d.dag::date, 'gebruikers', coalesce(e.gebruikers, 0), 'paginas', coalesce(e.paginas, 0)) order by d.dag), '[]')
      from generate_series(begin_dag, begin_dag + (dagen - 1), interval '1 day') as d(dag)
      left join (
        select (created_at at time zone 'Europe/Amsterdam')::date as dag, count(distinct user_id) as gebruikers,
          count(*) filter (where soort = 'pagina') as paginas
        from analytics_events where created_at >= vanaf group by 1
      ) e on e.dag = d.dag::date),
    'paginas', (
      select coalesce(jsonb_agg(jsonb_build_object('naam', naam, 'aantal', aantal, 'gebruikers', gebruikers) order by aantal desc), '[]')
      from (select naam, count(*) as aantal, count(distinct user_id) as gebruikers from analytics_events
            where soort = 'pagina' and created_at >= vanaf group by naam order by 2 desc limit 40) p),
    'functies', (
      select coalesce(jsonb_agg(jsonb_build_object('naam', naam, 'aantal', aantal, 'gebruikers', gebruikers) order by aantal desc), '[]')
      from (select naam, count(*) as aantal, count(distinct user_id) as gebruikers from analytics_events
            where soort = 'functie' and created_at >= vanaf group by naam order by 2 desc limit 40) f)
  );
end;
$$;

-- Huishoudens zoeken en in stukken ophalen, met het aantal per abonnement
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
      (select max(e.created_at) from analytics_events e join household_members m on m.user_id = e.user_id
        where m.household_id = h.id) as laatst_actief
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

revoke all on function log_events(jsonb), admin_analytics(int), admin_households_zoek(text, text, text, int, int) from public, anon;
grant execute on function log_events(jsonb), admin_analytics(int), admin_households_zoek(text, text, text, int, int) to authenticated;

-- Gegevens niet langer bewaren dan nodig: na een jaar weg
select cron.schedule('recepkes-analytics-opruimen', '17 3 * * *',
  $$delete from public.analytics_events where created_at < now() - interval '365 days'$$);
