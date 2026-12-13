-- Terugdraaien: niet meer overstappen naar een ander huishouden.
drop function if exists switch_household(text, text, uuid), household_switch_info(text);
