-- No member or login is granted automatically. Provision a dedicated Metabase reader.
create role littleplay_reporting nologin;
create schema analytics_private;
create schema analytics_reports;
revoke all on schema analytics_private, analytics_reports from public, anon, authenticated;

create table analytics_private.receipts (
  id uuid primary key, received timestamptz not null default now()
);
create index on analytics_private.receipts(received);
-- Closed dimensions validated before calling the service-only RPC.
create table analytics_private.daily (
  day date not null,
  metric jsonb not null check (metric->>'kind' in
    ('timer_saved','action','content_added','window_started','window_summary')),
  n bigint not null check (n > 0),
  seconds bigint not null check (seconds >= 0),
  primary key (day, metric)
);
revoke all on all tables in schema analytics_private from public, anon, authenticated;

create function public.ingest_analytics(batch_id uuid, counters jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_array_length(counters) not between 1 and 100 then raise exception 'invalid batch'; end if;
  insert into analytics_private.receipts(id) values (batch_id) on conflict do nothing;
  if not found then return; end if;
  insert into analytics_private.daily as d(day, metric, n, seconds)
    select day, metric, sum(count), sum(seconds)
    from jsonb_to_recordset(counters) as r(day date, metric jsonb, count integer, seconds integer)
    group by day, metric order by day, metric
    on conflict (day,metric) do update set n=d.n+excluded.n, seconds=d.seconds+excluded.seconds;
end $$;
revoke all on function public.ingest_analytics(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.ingest_analytics(uuid,jsonb) to service_role;

create function analytics_private.cleanup() returns void
language sql set search_path = '' as $$
  delete from analytics_private.receipts where received < now() - interval '14 days';
  delete from analytics_private.daily where day < (now() at time zone 'UTC')::date - 89;
$$;
revoke all on function analytics_private.cleanup() from public, anon, authenticated;
-- Supabase supports pg_cron. Standalone PostgreSQL tests run cleanup directly.
do $$
begin
  if exists (select from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('littleplay-analytics-cleanup','17 3 * * *','select analytics_private.cleanup()');
  end if;
end $$;

-- Suppress small daily cells before the reporting role can filter or export.
create view analytics_reports.settings with (security_barrier=true) as
select day, metric->>'stage' stage, (metric->>'watch')::int watch_min,
  (metric->>'rest')::int rest_min, n saves
from analytics_private.daily where metric->>'kind'='timer_saved' and n>=10;

create view analytics_reports.actions with (security_barrier=true) as
select day, split_part(metric->>'action','.',1) screen,
  split_part(metric->>'action','.',2) action, metric->>'input' input, n clicks
from analytics_private.daily where metric->>'kind'='action' and n>=10;

create view analytics_reports.content with (security_barrier=true) as
select day, metric->>'source' source, metric->>'collection' collection, n additions
from analytics_private.daily where metric->>'kind'='content_added' and n>=10;

create view analytics_reports.windows with (security_barrier=true) as
select day, coalesce(metric->>'outcome','started') outcome, (metric->>'watch')::int watch_min,
  (metric->>'rest')::int rest_min, n windows, seconds foreground_seconds
from analytics_private.daily where metric->>'kind' in ('window_started','window_summary') and n>=10;

grant usage on schema analytics_reports to littleplay_reporting;
grant select on all tables in schema analytics_reports to littleplay_reporting;
