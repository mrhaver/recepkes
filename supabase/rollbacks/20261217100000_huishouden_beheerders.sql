-- Terugdraaien: geen beheerders binnen een huishouden.
drop policy if exists "zelf vertrekken" on household_members;
create policy "zelf vertrekken" on household_members for delete using (user_id = auth.uid());
drop trigger if exists household_keep_admin on household_members;
drop trigger if exists household_member_role on household_members;
drop function if exists household_set_role(uuid, text), household_remove_member(uuid), household_is_last_admin(uuid, uuid),
  household_keep_admin(), household_member_role();
grant update on household_members to authenticated;
alter table household_members drop column if exists role;
