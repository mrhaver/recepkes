-- Rollback van 20261226100000_beheer_analytics.sql
select cron.unschedule('recepkes-analytics-opruimen');
drop function if exists admin_households_zoek(text, text, text, int, int);
drop function if exists admin_analytics(int);
drop function if exists log_events(jsonb);
drop table if exists analytics_events;
