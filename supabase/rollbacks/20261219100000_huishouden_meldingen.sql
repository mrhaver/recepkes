-- Terugdraaien: geen meldingen bij verwijderen, en beheer kan geen huishoudens meer verwijderen.
drop function if exists admin_delete_household(uuid), take_household_notices();
drop table if exists household_notices;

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

