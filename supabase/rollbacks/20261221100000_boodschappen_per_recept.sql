-- Terugdraaien: boodschappen weten niet meer bij welk recept ze horen.
alter table shopping_items drop column if exists recipe_ids;
