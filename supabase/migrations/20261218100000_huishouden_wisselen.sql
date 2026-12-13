-- Overstappen naar een ander huishouden (je hoort altijd bij hooguit één huishouden).
-- Ben je de laatste beheerder, dan wijs je een nieuwe aan; blijft er maar één ander over, dan wordt die het vanzelf.
-- Blijft er niemand over, dan wordt het oude huishouden met alles erin verwijderd (niet als er nog een betaald
-- abonnement loopt: dat eerst opzeggen).

-- Wat er gebeurt als je met deze code overstapt (voor het scherm in de app)
create or replace function household_switch_info(p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_target households;
  v_me household_members;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select * into v_target from households where invite_code = upper(trim(coalesce(p_code, '')));
  if v_target.id is null then return json_build_object('target', null); end if;
  select * into v_me from household_members where user_id = auth.uid();
  return json_build_object(
    'target', json_build_object('name', v_target.name),
    'same', v_me.household_id = v_target.id,
    'current', case when v_me.household_id is null then null else json_build_object(
      'name', (select name from households where id = v_me.household_id),
      'role', v_me.role,
      'display_name', v_me.display_name,
      'other_admins', (select count(*) from household_members
                        where household_id = v_me.household_id and user_id <> auth.uid() and role = 'beheerder'),
      'others', coalesce((select json_agg(json_build_object('user_id', user_id, 'display_name', display_name) order by joined_at)
                            from household_members where household_id = v_me.household_id and user_id <> auth.uid()), '[]'::json),
      'subscription', (select coalesce(stripe_status in ('active', 'trialing', 'past_due', 'unpaid'), false)
                         from households where id = v_me.household_id)
    ) end);
end $$;

create or replace function switch_household(p_code text, p_display_name text default null, p_new_admin uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_new uuid;
  v_me household_members;
  v_others int;
  v_only uuid;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select id into v_new from households where invite_code = upper(trim(coalesce(p_code, '')));
  if v_new is null then raise exception 'Onbekende uitnodigingscode'; end if;
  select * into v_me from household_members where user_id = auth.uid() for update;
  if v_me.household_id = v_new then raise exception 'AL_LID'; end if;

  if v_me.household_id is not null then
    select count(*), min(user_id::text)::uuid into v_others, v_only
      from household_members where household_id = v_me.household_id and user_id <> auth.uid();
    if v_others = 0 then
      if exists (select 1 from households where id = v_me.household_id
                  and stripe_status in ('active', 'trialing', 'past_due', 'unpaid')) then
        raise exception 'ABONNEMENT_LOOPT';
      end if;
      delete from households where id = v_me.household_id; -- met alle recepten, lijsten en het weekmenu
    else
      if v_me.role = 'beheerder' and not exists (
           select 1 from household_members where household_id = v_me.household_id and user_id <> auth.uid() and role = 'beheerder') then
        if v_others = 1 then
          p_new_admin := v_only;
        elsif p_new_admin is null or not exists (
           select 1 from household_members where household_id = v_me.household_id and user_id = p_new_admin) then
          raise exception 'KIES_BEHEERDER';
        end if;
        update household_members set role = 'beheerder' where household_id = v_me.household_id and user_id = p_new_admin;
      end if;
      delete from household_members where user_id = auth.uid();
    end if;
  end if;

  insert into household_members (household_id, user_id, display_name)
  values (v_new, auth.uid(), coalesce(nullif(trim(p_display_name), ''), v_me.display_name));
  return v_new;
end $$;

revoke all on function household_switch_info(text), switch_household(text, text, uuid) from public, anon;
grant execute on function household_switch_info(text), switch_household(text, text, uuid) to authenticated;
