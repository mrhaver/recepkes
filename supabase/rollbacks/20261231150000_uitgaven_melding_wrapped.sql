drop function if exists wrapped(int);
update push_prefs set off = array_remove(off, 'uitgaven');
alter table push_prefs drop constraint if exists push_prefs_off_check;
alter table push_prefs add constraint push_prefs_off_check
  check (off <@ array['recept', 'boodschappen', 'afgevinkt', 'weekmenu', 'huisgenoot', 'vandaag', 'herinnering', 'aanvraag']);
