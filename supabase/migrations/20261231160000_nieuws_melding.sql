-- Melding bij grote nieuwe functies: uit te zetten ('nieuw'), en per aankondiging maar één keer versturen.
alter table push_prefs drop constraint if exists push_prefs_off_check;
alter table push_prefs add constraint push_prefs_off_check
  check (off <@ array['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering', 'aanvraag', 'uitgaven', 'nieuw']);

create table news_sent (
  id      text primary key,
  sent_at timestamptz not null default now()
);
alter table news_sent enable row level security; -- alleen de server
revoke all on news_sent from anon, authenticated;
grant select, insert on news_sent to service_role;
