-- Terugdraaien: geen kaarten meer (alle opgeslagen kaarten gaan weg).
drop table if exists cards;
drop function if exists cards_guard();
