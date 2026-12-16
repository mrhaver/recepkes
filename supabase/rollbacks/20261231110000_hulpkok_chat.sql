-- Rollback van 20261231110000_hulpkok_chat.sql: Hulpkok terug naar 25 chatberichten per dag.
update plans set daily_ai_chats = 25 where id = 'hulpkok';
