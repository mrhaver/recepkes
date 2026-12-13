-- Beheerders binnen een huishouden.
-- Wie het huishouden aanmaakt is beheerder (bestaande huishoudens: wie er het eerst bij was).
-- Een beheerder kan leden verwijderen en anderen beheerder maken (of dat weer terugdraaien).
-- De laatste beheerder kun je niet verwijderen of terugzetten, en die kan ook niet zelf vertrekken
-- zolang er nog anderen in het huishouden zitten. Valt een beheerder toch weg (account verwijderd),
-- dan wordt wie er het langst bij is vanzelf beheerder.

alter table household_members add column if not exists role text not null default 'lid'
  check (role in ('beheerder', 'lid'));

update household_members m set role = 'beheerder'
 where (m.household_id, m.user_id) in (
   select distinct on (household_id) household_id, user_id from household_members
    order by household_id, joined_at, user_id);

-- Leden mogen alleen hun eigen naam wijzigen, niet hun rol
revoke update on household_members from authenticated;
grant update (display_name) on household_members to authenticated;

-- De eerste in een huishouden wordt beheerder, wie later aansluit gewoon lid
create or replace function household_member_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.role := case when exists (select 1 from household_members where household_id = new.household_id)
                   then 'lid' else 'beheerder' end;
  return new;
end $$;
drop trigger if exists household_member_role on household_members;
create trigger household_member_role before insert on household_members
  for each row execute function household_member_role();

-- Nooit een huishouden met leden maar zonder beheerder
create or replace function household_keep_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from households where id = old.household_id)
     and not exists (select 1 from household_members where household_id = old.household_id and role = 'beheerder') then
    update household_members set role = 'beheerder'
     where (household_id, user_id) = (select household_id, user_id from household_members
                                       where household_id = old.household_id order by joined_at, user_id limit 1);
  end if;
  return null;
end $$;
drop trigger if exists household_keep_admin on household_members;
create trigger household_keep_admin after delete or update of role on household_members
  for each row execute function household_keep_admin();

-- Is dit de laatste beheerder van een huishouden waar nog anderen in zitten?
create or replace function household_is_last_admin(h uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = u and role = 'beheerder')
     and not exists (select 1 from household_members where household_id = h and user_id <> u and role = 'beheerder')
     and exists (select 1 from household_members where household_id = h and user_id <> u);
$$;

drop policy if exists "zelf vertrekken" on household_members;
create policy "zelf vertrekken" on household_members for delete
  using (user_id = auth.uid() and not household_is_last_admin(household_id, user_id));

-- Lid verwijderen (beheerder; jezelf verwijderen = vertrekken)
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
  delete from household_members where household_id = h and user_id = p_user;
end $$;

-- Iemand beheerder maken of weer gewoon lid (beheerder)
create or replace function household_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if p_role not in ('beheerder', 'lid') then raise exception 'ONGELDIG'; end if;
  select household_id into h from household_members where user_id = p_user;
  if h is null then raise exception 'ONBEKEND_LID'; end if;
  if not exists (select 1 from household_members where household_id = h and user_id = auth.uid() and role = 'beheerder') then
    raise exception 'GEEN_BEHEERDER';
  end if;
  if p_role = 'lid' and household_is_last_admin(h, p_user) then raise exception 'LAATSTE_BEHEERDER'; end if;
  update household_members set role = p_role where household_id = h and user_id = p_user;
end $$;

revoke all on function household_member_role(), household_keep_admin(), household_is_last_admin(uuid, uuid),
  household_remove_member(uuid), household_set_role(uuid, text) from public, anon;
revoke all on function household_member_role(), household_keep_admin() from authenticated;
grant execute on function household_is_last_admin(uuid, uuid), household_remove_member(uuid), household_set_role(uuid, text) to authenticated;
