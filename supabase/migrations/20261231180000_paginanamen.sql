-- Al gemeten paden opschonen: bekende pagina's krijgen hun naam, de rest (bv. foutlinks uit mails) wordt 'Onbekende pagina'.
update analytics_events set naam = case naam
    when '/' then 'Chefke' when '/uitgaven' then 'Uitgaven' when '/wrapped' then 'Wrapped'
    when '/afdelingen' then 'Afdelingen' when '/nieuw' then 'Wat is er nieuw' when '/aanbiedingen' then 'Aanbiedingen'
    else 'Onbekende pagina' end
  where soort = 'pagina' and naam like '/%';
