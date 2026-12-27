-- Aanbiedingen per huishouden: aan of uit, en welke winkels (leeg = alle winkels).
create table offer_settings (
  household_id uuid primary key references households on delete cascade,
  aan          boolean not null default true,
  winkels      text[] not null default '{}' check (cardinality(winkels) <= 30),
  updated_at   timestamptz not null default now()
);
alter table offer_settings enable row level security;
create policy "aanbiedingen van je huishouden lezen" on offer_settings for select to authenticated using (is_member(household_id));
create policy "aanbiedingen van je huishouden instellen" on offer_settings for insert to authenticated with check (is_member(household_id));
create policy "aanbiedingen van je huishouden wijzigen" on offer_settings for update to authenticated
  using (is_member(household_id)) with check (is_member(household_id));
revoke all on offer_settings from anon;
grant select, insert, update on offer_settings to authenticated;
grant select on offer_settings to service_role;
