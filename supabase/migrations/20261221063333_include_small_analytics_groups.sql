-- Include every positive count. Replacing views preserves existing reporting grants.
create or replace view analytics_reports.settings with (security_barrier=true) as
select day, metric->>'stage' stage, (metric->>'watch')::int watch_min,
  (metric->>'rest')::int rest_min, n saves
from analytics_private.daily where metric->>'kind'='timer_saved';

create or replace view analytics_reports.actions with (security_barrier=true) as
select day, split_part(metric->>'action','.',1) screen,
  split_part(metric->>'action','.',2) action, metric->>'input' input, n clicks
from analytics_private.daily where metric->>'kind'='action';

create or replace view analytics_reports.content with (security_barrier=true) as
select day, metric->>'source' source, metric->>'collection' collection, n additions
from analytics_private.daily where metric->>'kind'='content_added';

create or replace view analytics_reports.windows with (security_barrier=true) as
select day, coalesce(metric->>'outcome','started') outcome, (metric->>'watch')::int watch_min,
  (metric->>'rest')::int rest_min, n windows, seconds foreground_seconds
from analytics_private.daily where metric->>'kind' in ('window_started','window_summary');
