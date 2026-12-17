begin;
select plan(5);
select ok(not has_function_privilege('anon','public.ingest_analytics(uuid,jsonb)','execute'),'no anonymous writes');
select ok(not has_function_privilege('authenticated','public.ingest_analytics(uuid,jsonb)','execute'),'no signed-in writes');
select ok(not has_schema_privilege('littleplay_reporting','analytics_private','usage'),'no reporting access to raw data');
select ok(has_table_privilege('littleplay_reporting','analytics_reports.settings','select'),'reports are readable');
select ok(not has_table_privilege('littleplay_reporting','analytics_reports.settings','insert'),'reports are read only');
select * from finish();
rollback;
