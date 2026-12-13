-- Bij welk(e) recept(en) hoort een boodschap? Zo toont de lijst per recept hoeveel er al in het mandje ligt.
-- Een item kan bij meerdere recepten horen (zelfde ingrediënt wordt samengevoegd).
alter table shopping_items add column if not exists recipe_ids uuid[] not null default '{}';
