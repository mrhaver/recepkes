-- Rollback van 20261224100000_recept_delen.sql
drop function if exists link_save_recipe(text, jsonb);
drop function if exists link_resolve(text);
