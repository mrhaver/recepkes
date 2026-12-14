-- Rollback van 20261230100000_afwasser_chat.sql: Afwasser terug naar 3 chatberichten per dag.
update plans set daily_ai_chats = 3 where id = 'afwasser';
