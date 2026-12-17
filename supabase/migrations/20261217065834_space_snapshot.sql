create view analytics_reports.space_snapshot with (security_barrier=true) as
with period as (
  select (now() at time zone 'UTC')::date as until_day
), settings as (
  select stage, watch_min, rest_min, sum(saves) as saves
  from analytics_reports.settings cross join period
  where day >= until_day - 30 and day < until_day
  group by stage, watch_min, rest_min
), actions as (
  select screen, action, input, sum(clicks) as clicks
  from analytics_reports.actions cross join period
  where day >= until_day - 30 and day < until_day
  group by screen, action, input
), content as (
  select source, collection, sum(additions) as additions
  from analytics_reports.content cross join period
  where day >= until_day - 30 and day < until_day
  group by source, collection
), timer as (
  select outcome, watch_min, rest_min, sum(windows) as windows,
    sum(foreground_seconds) as foreground_seconds
  from analytics_reports.windows cross join period
  where day >= until_day - 30 and day < until_day
  group by outcome, watch_min, rest_min
)
select jsonb_build_object(
  'from_utc', until_day - 30, 'through_utc', until_day - 1,
  'settings', coalesce((select jsonb_agg(s order by saves desc, stage, watch_min, rest_min) from settings s), '[]'),
  'actions', coalesce((select jsonb_agg(a order by clicks desc, screen, action, input) from actions a), '[]'),
  'content', coalesce((select jsonb_agg(c order by additions desc, source, collection) from content c), '[]'),
  'timer', coalesce((select jsonb_agg(t order by outcome, watch_min, rest_min) from timer t), '[]')
) as report from period;
revoke all on analytics_reports.space_snapshot from public, anon, authenticated;
grant select on analytics_reports.space_snapshot to littleplay_reporting;
