-- Toegang tot een huishouden: iedereen met de code mag erin ('open'), of een beheerder moet het eerst goedkeuren
-- ('goedkeuren'). Aanvragen staan in household_join_requests; elke beheerder van dat huishouden kan ze toelaten of weigeren.
-- Ook: de naam van het huishouden bij een code opzoeken (voor het welkomstscherm).

alter table households add column if not exists toegang text not null default 'open'
  check (toegang in ('open', 'goedkeuren'));

create table if not exists household_join_requests (
  user_id      uuid primary key references auth.users(id) on delete cascade, -- hooguit één aanvraag tegelijk
  household_id uuid not null references households(id) on delete cascade,
  display_name text not null,
  new_admin    uuid, -- bij overstappen: wie beheerder wordt van je huidige huishouden
  created_at   timestamptz not null default now()
);
create index if not exists household_join_requests_household on household_join_requests (household_id);
alter table household_join_requests enable row level security;
revoke all on household_join_requests from anon, authenticated;

alter table household_notices drop constraint if exists household_notices_kind_check;
alter table household_notices add constraint household_notices_kind_check
  check (kind in ('verwijderd', 'huishouden_verwijderd', 'toegelaten', 'geweigerd'));

-- Wie ergens lid wordt, heeft geen openstaande aanvraag meer
create or replace function household_member_clear_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from household_join_requests where user_id = new.user_id;
  return null;
end $$;
drop trigger if exists household_member_clear_request on household_members;
create trigger household_member_clear_request after insert on household_members
  for each row execute function household_member_clear_request();

-- Je huidige huishouden verlaten om over te stappen (zie switch_household). Met p_dry alleen controleren.
-- p_strict = false (bij goedkeuren door een ander): is de gekozen beheerder er niet meer, dan kiest de database zelf.
create or replace function household_leave(p_user uuid, p_new_admin uuid, p_dry boolean, p_strict boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me household_members;
  v_others int;
  v_only uuid;
begin
  select * into v_me from household_members where user_id = p_user for update;
  if v_me.household_id is null then return; end if;
  select count(*), min(user_id::text)::uuid into v_others, v_only
    from household_members where household_id = v_me.household_id and user_id <> p_user;
  if v_others = 0 then
    if exists (select 1 from households where id = v_me.household_id
                and stripe_status in ('active', 'trialing', 'past_due', 'unpaid')) then
      raise exception 'ABONNEMENT_LOOPT';
    end if;
    if not p_dry then delete from households where id = v_me.household_id; end if; -- met alle recepten, lijsten en weekmenu
    return;
  end if;
  if v_me.role = 'beheerder' and not exists (
       select 1 from household_members where household_id = v_me.household_id and user_id <> p_user and role = 'beheerder') then
    if v_others = 1 then
      p_new_admin := v_only;
    elsif p_new_admin is null or not exists (
       select 1 from household_members where household_id = v_me.household_id and user_id = p_new_admin) then
      if p_strict then raise exception 'KIES_BEHEERDER'; end if;
      p_new_admin := null; -- trigger household_keep_admin maakt het langst zittende lid beheerder
    end if;
    if not p_dry and p_new_admin is not null then
      update household_members set role = 'beheerder' where household_id = v_me.household_id and user_id = p_new_admin;
    end if;
  end if;
  if not p_dry then delete from household_members where user_id = p_user; end if;
end $$;
revoke all on function household_leave(uuid, uuid, boolean, boolean) from public, anon, authenticated;

-- Aanvraag vastleggen en de beheerders een seintje geven
create or replace function household_request(p_household uuid, p_display_name text, p_new_admin uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into household_join_requests (user_id, household_id, display_name, new_admin)
  values (auth.uid(), p_household, p_display_name, p_new_admin)
  on conflict (user_id) do update set household_id = excluded.household_id, display_name = excluded.display_name,
    new_admin = excluded.new_admin, created_at = now();
  perform push_enqueue(p_household, auth.uid(), 'aanvraag', auth.uid(), p_display_name);
end $$;
revoke all on function household_request(uuid, text, uuid) from public, anon, authenticated;

-- Naam van het huishouden bij een code (welkomstscherm)
create or replace function invite_info(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'toegang', toegang)
    from households where invite_code = upper(trim(coalesce(p_code, ''))) and auth.uid() is not null;
$$;

-- Aansluiten vanaf het welkomstscherm (nog geen huishouden): 'lid' of 'aangevraagd'
create or replace function household_join(p_code text, p_display_name text) returns text
language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select * into h from households where invite_code = upper(trim(coalesce(p_code, '')));
  if h.id is null then raise exception 'Onbekende uitnodigingscode'; end if;
  if exists (select 1 from household_members where user_id = auth.uid()) then raise exception 'AL_LID'; end if;
  if h.toegang = 'goedkeuren' then
    perform household_request(h.id, p_display_name, null);
    return 'aangevraagd';
  end if;
  insert into household_members (household_id, user_id, display_name) values (h.id, auth.uid(), p_display_name);
  return 'lid';
end $$;

-- Oude aanroep: niet langs de goedkeuring heen
create or replace function join_household(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select id into h from households where invite_code = upper(trim(p_code));
  if h is null then raise exception 'Onbekende uitnodigingscode'; end if;
  if (select toegang from households where id = h) = 'goedkeuren' then raise exception 'GOEDKEURING_NODIG'; end if;
  insert into household_members (household_id, user_id, display_name) values (h, auth.uid(), p_display_name);
  return h;
end $$;

-- Overstappen; moet het nieuwe huishouden eerst goedkeuren, dan wordt het een aanvraag (geeft null terug)
create or replace function switch_household(p_code text, p_display_name text default null, p_new_admin uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_new households;
  v_me household_members;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select * into v_new from households where invite_code = upper(trim(coalesce(p_code, '')));
  if v_new.id is null then raise exception 'Onbekende uitnodigingscode'; end if;
  select * into v_me from household_members where user_id = auth.uid();
  if v_me.household_id = v_new.id then raise exception 'AL_LID'; end if;
  if v_new.toegang = 'goedkeuren' then
    perform household_leave(auth.uid(), p_new_admin, true); -- nu al controleren of overstappen straks kan
    perform household_request(v_new.id, coalesce(nullif(trim(p_display_name), ''), v_me.display_name), p_new_admin);
    return null;
  end if;
  perform household_leave(auth.uid(), p_new_admin, false);
  insert into household_members (household_id, user_id, display_name)
  values (v_new.id, auth.uid(), coalesce(nullif(trim(p_display_name), ''), v_me.display_name));
  return v_new.id;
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
    'target', json_build_object('name', v_target.name, 'toegang', v_target.toegang),
    'same', v_me.household_id = v_target.id,
    'requested', exists (select 1 from household_join_requests where user_id = auth.uid() and household_id = v_target.id),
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

-- Eigen openstaande aanvraag (of null) en intrekken
create or replace function my_join_request() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('household_name', h.name, 'created_at', r.created_at)
    from household_join_requests r join households h on h.id = r.household_id where r.user_id = auth.uid();
$$;
create or replace function cancel_join_request() returns void
language sql security definer set search_path = public as $$
  delete from household_join_requests where user_id = auth.uid();
$$;

-- Beheerders: aanvragen voor hun huishouden
create or replace function household_requests()
returns table (user_id uuid, display_name text, created_at timestamptz, switching boolean)
language sql stable security definer set search_path = public as $$
  select r.user_id, r.display_name, r.created_at, exists (select 1 from household_members o where o.user_id = r.user_id)
    from household_join_requests r
    join household_members m on m.household_id = r.household_id and m.user_id = auth.uid() and m.role = 'beheerder'
   order by r.created_at;
$$;

create or replace function household_decide_request(p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  r household_join_requests;
  v_name text;
  v_by text;
begin
  select * into r from household_join_requests where user_id = p_user for update;
  if r.user_id is null then raise exception 'GEEN_AANVRAAG'; end if;
  select display_name into v_by from household_members
   where household_id = r.household_id and user_id = auth.uid() and role = 'beheerder';
  if v_by is null then raise exception 'GEEN_BEHEERDER'; end if;
  select name into v_name from households where id = r.household_id;
  if p_accept then
    if not exists (select 1 from household_members where user_id = p_user and household_id = r.household_id) then
      begin
        perform household_leave(p_user, r.new_admin, false, false);
      exception when raise_exception then
        raise exception 'OVERSTAP_LUKT_NIET';
      end;
      insert into household_members (household_id, user_id, display_name) values (r.household_id, p_user, r.display_name);
    end if;
  end if;
  delete from household_join_requests where user_id = p_user;
  insert into household_notices (user_id, kind, household_name, by_name)
  values (p_user, case when p_accept then 'toegelaten' else 'geweigerd' end, v_name, v_by);
end $$;

create or replace function household_set_access(p_toegang text) returns void
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  select household_id into h from household_members where user_id = auth.uid() and role = 'beheerder';
  if h is null then raise exception 'GEEN_BEHEERDER'; end if;
  if p_toegang not in ('open', 'goedkeuren') then raise exception 'ONGELDIG'; end if;
  update households set toegang = p_toegang where id = h;
end $$;

-- Pushmelding 'aanvraag': alleen voor beheerders, en apart uit te zetten
alter table push_prefs drop constraint if exists push_prefs_off_check;
alter table push_prefs add constraint push_prefs_off_check
  check (off <@ array['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering', 'aanvraag']);

create or replace function push_targets(p_household uuid, p_actor uuid, p_kind text)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text, lang text)
language sql stable security definer set search_path = public, auth as $$
  select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.lang
    from push_subscriptions s
    join household_members m on m.user_id = s.user_id and m.household_id = p_household
    left join push_prefs p on p.user_id = s.user_id
   where s.user_id is distinct from p_actor
     and (p_kind <> 'aanvraag' or m.role = 'beheerder')
     and not (p_kind = any (coalesce(p.off, '{}')))
     and (s.session_id is null or exists (
           select 1 from auth.sessions a
            where a.id = s.session_id and a.user_id = s.user_id and (a.not_after is null or a.not_after > now())));
$$;

revoke all on function invite_info(text), household_join(text, text), my_join_request(), cancel_join_request(),
  household_requests(), household_decide_request(uuid, boolean), household_set_access(text) from public, anon;
grant execute on function invite_info(text), household_join(text, text), my_join_request(), cancel_join_request(),
  household_requests(), household_decide_request(uuid, boolean), household_set_access(text) to authenticated;
