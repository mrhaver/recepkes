-- Terugdraaien van 20261220100000_huishouden_toegang.sql
drop function if exists household_set_access(text);
drop function if exists household_decide_request(uuid, boolean);
drop function if exists household_requests();
drop function if exists cancel_join_request();
drop function if exists my_join_request();
drop function if exists household_join(text, text);
drop function if exists invite_info(text);
drop function if exists household_request(uuid, text, uuid);
drop trigger if exists household_member_clear_request on household_members;
drop function if exists household_member_clear_request();
drop table if exists household_join_requests;

-- Vorige versies terug
create or replace function join_household(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select id into h from households where invite_code = upper(trim(p_code));
  if h is null then raise exception 'Onbekende uitnodigingscode'; end if;
  insert into household_members (household_id, user_id, display_name) values (h, auth.uid(), p_display_name);
  return h;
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

drop function if exists household_leave(uuid, uuid, boolean, boolean);

create or replace function push_targets(p_household uuid, p_actor uuid, p_kind text)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text, lang text)
language sql stable security definer set search_path = public, auth as $$
  select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.lang
    from push_subscriptions s
    join household_members m on m.user_id = s.user_id and m.household_id = p_household
    left join push_prefs p on p.user_id = s.user_id
   where s.user_id is distinct from p_actor
     and not (p_kind = any (coalesce(p.off, '{}')))
     and (s.session_id is null or exists (
           select 1 from auth.sessions a
            where a.id = s.session_id and a.user_id = s.user_id and (a.not_after is null or a.not_after > now())));
$$;


update push_prefs set off = array_remove(off, 'aanvraag');
alter table push_prefs drop constraint if exists push_prefs_off_check;
alter table push_prefs add constraint push_prefs_off_check
  check (off <@ array['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering']);

delete from household_notices where kind in ('toegelaten', 'geweigerd');
alter table household_notices drop constraint if exists household_notices_kind_check;
alter table household_notices add constraint household_notices_kind_check
  check (kind in ('verwijderd', 'huishouden_verwijderd'));

alter table households drop column if exists toegang;
