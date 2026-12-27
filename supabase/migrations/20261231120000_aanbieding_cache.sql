-- Antwoorden van PrijsProfeet per zoekwoord, hooguit 24 uur. Alleen de Edge Function (service role) kan erbij.
create table aanbieding_cache (
  term      text primary key,
  antwoord  jsonb not null,
  opgehaald timestamptz not null default now()
);
alter table aanbieding_cache enable row level security;
revoke all on aanbieding_cache from anon, authenticated;
grant select, insert, update, delete on aanbieding_cache to service_role;
