#!/usr/bin/env bash
# One-time activation for the approved LittlePlay hosted catalog. Secrets are
# read without echo, written only to a private temporary directory, and removed
# on exit. This never runs db push or deploys unrelated migrations.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
project_ref=makgzskniglyqephoexg
project_url="https://${project_ref}.supabase.co"
channels='UCG2CL6EUjG8TVT1Tpl9nJdg,UCrNnk0wFBnCS1awGjq_ijGQ,UCoookXUzPciGrEZEXmh4Jjg,UCxG6Tbopv4XcHfem65bgFeg'
printf "Starting LittlePlay catalog activation…\n"
command -v supabase >/dev/null || { echo 'Supabase CLI not found. Add /opt/homebrew/bin to PATH or install it.' >&2; exit 1; }
printf "Checking Supabase CLI…\n"
if ! supabase --version; then
  echo "Supabase CLI could not start. Run supabase --version separately to diagnose; no secrets were uploaded." >&2
  exit 1
fi
command -v openssl >/dev/null || { echo 'OpenSSL is required.' >&2; exit 1; }
command -v curl >/dev/null || { echo 'curl is required.' >&2; exit 1; }
if ! query_help=$(supabase db query --help); then
  echo "The CLI could not read db query help. No secrets were uploaded." >&2; exit 1
fi
if [[ "$query_help" != *--file* ]]; then
  echo 'Update Supabase CLI to a version supporting db query --file.' >&2; exit 1
fi
if [[ "$query_help" == *--remote* ]]; then
  db_target=("--remote=$project_ref")
  secrets_target=("--remote=$project_ref")
elif [[ "$query_help" == *--linked* ]]; then
  linked_ref=$(cat supabase/.temp/project-ref 2>/dev/null || true)
  if [[ -n "$linked_ref" && "$linked_ref" != "$project_ref" ]]; then
    echo 'This checkout is linked to a different Supabase project. Refusing to continue.' >&2; exit 1
  fi
  if [[ -z "$linked_ref" ]]; then
    printf "Linking to the approved LittlePlay project (the CLI may ask you to log in)…\n"
    supabase link --project-ref "$project_ref"
  fi
  [[ $(cat supabase/.temp/project-ref 2>/dev/null || true) == "$project_ref" ]] || { echo 'Could not verify linked project.' >&2; exit 1; }
  db_target=(--linked)
  secrets_target=(--project-ref "$project_ref")
else
  echo 'Supabase CLI does not advertise a supported hosted database query target.' >&2; exit 1
fi
printf 'Activating catalog for %s, with the four approved channels.\n' "$project_ref"
printf 'Paste the dedicated YouTube Data API v3 key (hidden): '
IFS= read -rs api_key
printf '\n'
[[ "$api_key" =~ ^[A-Za-z0-9_-]{20,100}$ ]] || { echo 'That does not look like an API key; nothing was uploaded.' >&2; exit 1; }
tmp=$(mktemp -d "${TMPDIR:-/tmp}/littleplay-catalog.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
scheduler_secret=$(openssl rand -hex 32)
printf 'LITTLEPLAY_CATALOG_YOUTUBE_API_KEY=%s\nLITTLEPLAY_CATALOG_CHANNEL_IDS=%s\nLITTLEPLAY_CATALOG_REFRESH_SECRET=%s\n' "$api_key" "$channels" "$scheduler_secret" > "$tmp/edge.env"
unset api_key
# Preflight the target before any credential uploads. Queries never return a secret.
printf "Validating the database connection…\n"
printf '%s\n' "select 1 from public.youtube_catalog_refresh_state where only_row;" > "$tmp/preflight.sql"
supabase db query "${db_target[@]}" --file "$tmp/preflight.sql" >/dev/null
printf "Uploading the three Edge secrets…\n"
supabase secrets set "${secrets_target[@]}" --env-file "$tmp/edge.env"
# Vault changes are limited to the two catalog scheduling entries. The existing
# project URL (if any) must match the verified project; never replace it.
cat > "$tmp/vault.sql" <<SQL
DO \$\$
DECLARE secret_id uuid;
BEGIN
  SELECT id INTO secret_id FROM vault.secrets WHERE name = 'littleplay_project_url';
  IF secret_id IS NULL THEN
    PERFORM vault.create_secret('${project_url}', 'littleplay_project_url');
  ELSIF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE id = secret_id AND rtrim(decrypted_secret, '/') = '${project_url}') THEN
    RAISE EXCEPTION 'Existing Vault project URL does not match this project';
  END IF;
  SELECT id INTO secret_id FROM vault.secrets WHERE name = 'littleplay_catalog_refresh_secret';
  IF secret_id IS NULL THEN
    PERFORM vault.create_secret('${scheduler_secret}', 'littleplay_catalog_refresh_secret');
  ELSE
    PERFORM vault.update_secret(secret_id, '${scheduler_secret}');
  END IF;
END \$\$;
SQL
printf "Configuring the scheduled refresh in Vault…\n"
if ! supabase db query "${db_target[@]}" --file "$tmp/vault.sql" > "$tmp/vault-output" 2>&1; then
  echo 'Edge secrets were set, but the Vault query failed. Do not share verbose SQL or credentials. Contact the project administrator before retrying.' >&2
  exit 1
fi
printf 'Authorization: Bearer %s\nContent-Type: application/json\n' "$scheduler_secret" > "$tmp/headers"
unset scheduler_secret
printf 'Triggering initial catalog refresh...\n'
curl --silent --show-error --max-time 120 --request POST --header "@$tmp/headers" --data '{}' "$project_url/functions/v1/youtube-catalog-refresh"
printf '\n'
