-- Melding als je uit een huishouden bent gehaald of als je huishouden is verwijderd.
-- De app haalt die op (take_household_notices) als je hem weer opent en toont wat er gebeurde.
-- En: beheerders van de app (app_admins) kunnen een heel huishouden verwijderen.

create table if not exists household_notices (
  id             bigserial primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  kind           text not null check (kind in ('verwijderd', 'huishouden_verwijderd')),
  household_name text,
  by_name        text, -- wie het deed (leeg = beheer van Recepkes)
  created_at     timestamptz not null default now()
);
create index if not exists household_notices_user on household_notices (user_id);
alter table household_notices enable row level security;
revoke all on household_notices from anon, authenticated;

-- Eigen meldingen ophalen (en meteen weggooien: je ziet ze één keer)
create or replace function take_household_notices()
returns table (kind text, household_name text, by_name text, created_at timestamptz)
language sql security definer set search_path = public as $$
  delete from household_notices n where n.user_id = auth.uid()
  returning n.kind, n.household_name, n.by_name, n.created_at;
$$;

-- Lid verwijderen (beheerder; jezelf verwijderen = vertrekken). Nu met een melding voor wie eruit gaat.
create or replace function household_remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  select household_id into h from household_members where user_id = p_user;
  if h is null then raise exception 'ONBEKEND_LID'; end if;
  if p_user <> auth.uid() and not exists (
       select 1 from household_members where household_id = h and user_id = auth.uid() and role = 'beheerder') then
    raise exception 'GEEN_BEHEERDER';
  end if;
  if household_is_last_admin(h, p_user) then raise exception 'LAATSTE_BEHEERDER'; end if;
  if p_user <> auth.uid() then
    insert into household_notices (user_id, kind, household_name, by_name)
    values (p_user, 'verwijderd', (select name from households where id = h),
            (select display_name from household_members where household_id = h and user_id = auth.uid()));
  end if;
  delete from household_members where household_id = h and user_id = p_user;
end $$;

-- Beheer van de app: een heel huishouden verwijderen (met alle recepten, lijsten en het weekmenu)
create or replace function admin_delete_household(p_household uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  perform assert_admin();
  select name into v_name from households where id = p_household;
  if v_name is null then raise exception 'Onbekend huishouden'; end if;
  if exists (select 1 from households where id = p_household and stripe_status in ('active', 'trialing', 'past_due', 'unpaid')) then
    raise exception 'ABONNEMENT_LOOPT';
  end if;
  insert into household_notices (user_id, kind, household_name)
  select user_id, 'huishouden_verwijderd', v_name from household_members
   where household_id = p_household and user_id <> auth.uid();
  delete from households where id = p_household;
end $$;

revoke all on function take_household_notices(), admin_delete_household(uuid) from public, anon;
grant execute on function take_household_notices(), admin_delete_household(uuid) to authenticated;
