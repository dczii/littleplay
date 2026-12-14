-- One public row: the newest version code live on Google Play. TVs compare with
-- it because Play in-app updates do not support Android TV.
create table if not exists public.app_release (
  only_row boolean primary key default true check (only_row),
  version_code integer not null check (version_code > 0)
);
insert into public.app_release (version_code) values (26) on conflict do nothing;
alter table public.app_release enable row level security;
revoke all on public.app_release from public, anon, authenticated;
grant select on public.app_release to anon, authenticated;
drop policy if exists "Anyone can read the current release" on public.app_release;
create policy "Anyone can read the current release"
  on public.app_release for select to anon, authenticated using (true);
notify pgrst, 'reload schema';
