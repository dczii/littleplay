create table public.timer_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  watch_minutes integer not null check (watch_minutes between 1 and 60),
  rest_minutes integer not null check (rest_minutes between 1 and 180)
);
alter table public.timer_backups enable row level security;
revoke all on public.timer_backups from public, anon, authenticated;
grant select, insert, update on public.timer_backups to authenticated;
create policy "Parents manage only their own timer"
  on public.timer_backups for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
