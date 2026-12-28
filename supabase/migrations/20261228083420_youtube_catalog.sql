-- Shared discovery metadata only. Never store viewing or parent information here.
create table public.youtube_catalog (
  only_row boolean primary key default true check (only_row),
  version uuid not null,
  fetched_at timestamptz not null,
  popular jsonb not null check (jsonb_typeof(popular) = 'array' and jsonb_array_length(popular) <= 10),
  "new" jsonb not null check (jsonb_typeof("new") = 'array' and jsonb_array_length("new") <= 10)
);
alter table public.youtube_catalog enable row level security;
revoke all on public.youtube_catalog from public, anon, authenticated;
grant select on public.youtube_catalog to anon, authenticated;
grant select, insert, update, delete on public.youtube_catalog to service_role;
-- Hide stale API data after seven days, even if the scheduler is unavailable.
create policy "Anyone can read the unexpired catalog" on public.youtube_catalog
  for select to anon, authenticated using (fetched_at > now() - interval '7 days');

-- Lease state is server-only. One successful publish per 24h; failed attempts
-- back off for four hours. Atomic update prevents simultaneous quota use.
create table public.youtube_catalog_refresh_state (
  only_row boolean primary key default true check (only_row),
  next_attempt_at timestamptz not null default '-infinity',
  claim uuid,
  claim_expires_at timestamptz
);
insert into public.youtube_catalog_refresh_state (only_row) values (true);
alter table public.youtube_catalog_refresh_state enable row level security;
revoke all on public.youtube_catalog_refresh_state from public, anon, authenticated;
grant select, update on public.youtube_catalog_refresh_state to service_role;

create function public.claim_youtube_catalog_refresh() returns uuid
language sql security invoker set search_path = '' as $$
  update public.youtube_catalog_refresh_state
  set claim = gen_random_uuid(), claim_expires_at = now() + interval '5 minutes',
      next_attempt_at = now() + interval '4 hours'
  where only_row and next_attempt_at <= now()
    and (claim_expires_at is null or claim_expires_at <= now())
  returning claim;
$$;
revoke all on function public.claim_youtube_catalog_refresh() from public, anon, authenticated;
grant execute on function public.claim_youtube_catalog_refresh() to service_role;

create function public.publish_youtube_catalog(p_claim uuid, p_popular jsonb, p_new jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.youtube_catalog_refresh_state
  set claim = null, claim_expires_at = null, next_attempt_at = now() + interval '24 hours'
  where only_row and claim = p_claim and claim_expires_at > now();
  if not found then return false; end if;
  -- Transactional replacement of both lists. A constraint failure rolls back the claim update too.
  insert into public.youtube_catalog (only_row, version, fetched_at, popular, "new")
  values (true, p_claim, now(), p_popular, p_new)
  on conflict (only_row) do update set version = excluded.version,
    fetched_at = excluded.fetched_at, popular = excluded.popular, "new" = excluded."new";
  return true;
end;
$$;
revoke all on function public.publish_youtube_catalog(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.publish_youtube_catalog(uuid, jsonb, jsonb) to service_role;

-- Supabase uses pg_cron + pg_net + Vault. Standalone DB tests can omit extensions.
-- Tick hourly to avoid missing the due time after a successful refresh; the lease
-- enforces the actual daily cadence and failure backoff before calling YouTube.
do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('littleplay-youtube-catalog-cleanup', '25 3 * * *',
      $job$delete from public.youtube_catalog where fetched_at <= now() - interval '7 days'$job$);
    if exists (select from pg_available_extensions where name = 'pg_net') then
      create extension if not exists pg_net with schema extensions;
      perform cron.schedule('littleplay-youtube-catalog-refresh', '17 * * * *', $job$
        select net.http_post(
          url := rtrim(project_url.decrypted_secret, '/') || '/functions/v1/youtube-catalog-refresh',
          headers := jsonb_build_object('Content-Type', 'application/json',
            'Authorization', 'Bearer ' || refresh_secret.decrypted_secret),
          body := '{}'::jsonb, timeout_milliseconds := 60000)
        from vault.decrypted_secrets project_url, vault.decrypted_secrets refresh_secret
        where project_url.name = 'littleplay_project_url'
          and refresh_secret.name = 'littleplay_catalog_refresh_secret'
          and length(refresh_secret.decrypted_secret) > 0
          and exists (select from public.youtube_catalog_refresh_state where only_row and next_attempt_at <= now());
      $job$);
    end if;
  end if;
end $$;
notify pgrst, 'reload schema';
