-- Adds the selected shows to the parent's backup. Safe to run on both the
-- migration-based schema and the standalone dashboard install.
alter table public.timer_backups
  add column if not exists shows jsonb,
  -- Writers must match the revision they read, so one device cannot
  -- silently replace a change made on another.
  add column if not exists revision integer not null default 1;

alter table public.timer_backups drop constraint if exists timer_backups_shows_check;
alter table public.timer_backups add constraint timer_backups_shows_check check (
  shows is null or (
    jsonb_typeof(shows) = 'array'
    and jsonb_array_length(case when jsonb_typeof(shows) = 'array' then shows else '[]'::jsonb end) <= 500
    and octet_length(shows::text) <= 262144
  )
);
notify pgrst, 'reload schema';
