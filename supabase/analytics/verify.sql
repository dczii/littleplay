-- psql, isolated migrated database only.
\set ON_ERROR_STOP on
begin;
truncate analytics_private.receipts, analytics_private.daily;
set local role service_role;
\ir sample.sql
\ir sample.sql
reset role;
set local role littleplay_reporting;
do $$
begin
  if (select sum(saves) from analytics_reports.settings) is distinct from 67 then
    raise exception 'replay or small-group inclusion failed';
  end if;
  if (select sum(saves) filter (where watch_min=15 and rest_min=30) / sum(saves)
      from analytics_reports.settings where stage='setup') is distinct from 30::numeric / 52 then
    raise exception 'incorrect setup share';
  end if;
  if (select sum(foreground_seconds)/sum(windows*watch_min*60)
      from analytics_reports.windows where outcome in ('expired','ended_early')) is distinct from 0.6 then
    raise exception 'incorrect utilization';
  end if;
  if has_schema_privilege(current_user,'analytics_private','usage') or
     has_function_privilege(current_user,'public.ingest_analytics(uuid,jsonb)','execute') then
    raise exception 'excess reporting permissions';
  end if;
end $$;
reset role;
-- Check every dashboard tab at one observation in an isolated test transaction.
insert into analytics_private.daily (day,metric,n,seconds) values
  (current_date-2,'{"kind":"timer_saved","stage":"setup","watch":7,"rest":9}',1,0),
  (current_date-2,'{"kind":"action","action":"player.exit","input":"remote"}',1,0),
  (current_date-2,'{"kind":"content_added","source":"manual","collection":"other"}',1,0),
  (current_date-2,'{"kind":"window_summary","watch":7,"outcome":"expired"}',1,60);
set local role littleplay_reporting;
do $$
begin
  if not exists (select from analytics_reports.space_snapshot where report @>
    '{"settings":[{"saves":1,"watch_min":7}],"actions":[{"clicks":1,"action":"exit"}],
      "content":[{"additions":1,"source":"manual"}],"timer":[{"windows":1,"foreground_seconds":60}]}')
  then raise exception 'single observations missing from Space'; end if;
end $$;
reset role;
update analytics_private.receipts set received=now()-interval '15 days';
update analytics_private.daily set day=current_date-91;
select analytics_private.cleanup();
do $$
begin
  if exists(select from analytics_private.receipts) or exists(select from analytics_private.daily) then
    raise exception 'retention failed';
  end if;
end $$;
rollback;
