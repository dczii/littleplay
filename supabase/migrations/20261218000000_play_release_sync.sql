-- Once a day, the play-release-sync function copies the newest fully rolled-out
-- production version code from Google Play into app_release. The job reads the
-- project URL and the function's secret from Vault (see supabase/README.md).
grant select, update on public.app_release to service_role;

-- Supabase supports pg_cron and pg_net. Standalone PostgreSQL tests skip the job.
do $$
begin
  if exists (select from pg_available_extensions where name='pg_cron')
     and exists (select from pg_available_extensions where name='pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('littleplay-play-release-sync', '23 2 * * *', $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name='littleplay_project_url')
          || '/functions/v1/play-release-sync',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
            where name='littleplay_release_sync_secret')),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000)
    $job$);
  end if;
end $$;
