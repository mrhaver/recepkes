drop trigger if exists categories_bron on categories;
drop function if exists categories_bron_bijwerken();
drop function if exists set_household_categories(boolean, jsonb, text, text);
drop table if exists household_categories;
