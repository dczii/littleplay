-- Synthetic fixture for isolated databases only. Replay is idempotent.
select public.ingest_analytics('1584547b-b77e-435c-a90c-a730dd78cc76',
  (select jsonb_agg(jsonb_build_object('day',(now() at time zone 'UTC')::date - 1,
    'metric',metric::jsonb,'count',n,'seconds',seconds))
  from (values
    ('{"kind":"timer_saved","stage":"setup","watch":15,"rest":30}',30,0),
    ('{"kind":"timer_saved","stage":"setup","watch":20,"rest":10}',20,0),
    ('{"kind":"timer_saved","stage":"edit","watch":10,"rest":5}',15,0),
    ('{"kind":"timer_saved","stage":"setup","watch":5,"rest":5}',2,0),
    ('{"kind":"content_added","source":"built_in","collection":"stories"}',25,0),
    ('{"kind":"content_added","source":"built_in","collection":"field_trips"}',12,0),
    ('{"kind":"action","action":"ready.continue","input":"remote"}',45,0),
    ('{"kind":"action","action":"setup.save","input":"touch"}',30,0),
    ('{"kind":"window_started","watch":15,"rest":30}',40,0),
    ('{"kind":"window_summary","watch":15,"outcome":"expired"}',30,16200),
    ('{"kind":"window_summary","watch":15,"outcome":"incomplete"}',10,0)
  ) fixture(metric,n,seconds)));
