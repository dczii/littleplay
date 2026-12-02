begin;

create schema if not exists littleplay_private;
revoke all on schema littleplay_private from public, anon, authenticated;

-- Keep only the eligibility fingerprint and original dates across account deletion.
create table littleplay_private.trials (
  google_key bytea primary key,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null default (now() + interval '168 hours')
);

create table littleplay_private.purchases (
  token_hash bytea primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('weekly-prepaid', 'quarterly', 'annual')),
  entitled boolean not null,
  paid_until timestamptz not null,
  auto_renews boolean not null,
  check_version bigint not null
);
create index purchases_by_parent on littleplay_private.purchases(parent_id, paid_until desc);
create sequence littleplay_private.check_version;
-- A late notification for an old token must never revive a replaced entitlement.
create table littleplay_private.replaced_tokens (
  token_hash bytea primary key,
  parent_id uuid not null references auth.users(id) on delete cascade
);

create function littleplay_private.google_key() returns bytea
language sql stable set search_path = '' as $$
  select sha256(convert_to(provider_id, 'UTF8')) from auth.identities
  where user_id = (select auth.uid()) and provider = 'google' limit 1;
$$;

create function public.get_access() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare
  parent_key bytea := littleplay_private.google_key();
  paid littleplay_private.purchases%rowtype;
begin
  if parent_key is null then raise exception 'Google sign-in required' using errcode = '42501'; end if;
  select p.* into paid from littleplay_private.purchases p
    where p.parent_id = auth.uid() and p.entitled and p.paid_until > now()
      and not exists (select 1 from littleplay_private.replaced_tokens r where r.token_hash = p.token_hash)
    order by p.paid_until desc limit 1;
  return jsonb_build_object(
    'trialEndsAt', (select ends_at from littleplay_private.trials where google_key = parent_key),
    'paidUntil', paid.paid_until, 'plan', paid.plan,
    'autoRenews', coalesce(paid.auto_renews, false), 'serverTime', now());
end;
$$;

create function public.start_trial() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare parent_key bytea := littleplay_private.google_key();
begin
  if parent_key is null then raise exception 'Google sign-in required' using errcode = '42501'; end if;
  insert into littleplay_private.trials (google_key) values (parent_key)
    on conflict (google_key) do nothing;
  return public.get_access();
end;
$$;

-- Allocate ordering before querying Play. Slower, older checks cannot overwrite a newer one.
create function public.begin_play_check() returns bigint
language sql volatile security definer set search_path = '' as $$
  select nextval('littleplay_private.check_version');
$$;

create function public.record_play_check(
  p_token text, p_parent uuid, p_claimant uuid, p_plan text, p_entitled boolean,
  p_until timestamptz, p_renews boolean, p_version bigint, p_replaces text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  token_key bytea := sha256(convert_to(p_token, 'UTF8'));
  old_key bytea := sha256(convert_to(p_replaces, 'UTF8'));
  stored_parent uuid;
  linked_parent uuid;
  resolved_parent uuid;
begin
  select parent_id into stored_parent from littleplay_private.purchases where token_hash = token_key;
  select parent_id into linked_parent from littleplay_private.purchases where token_hash = old_key;
  resolved_parent := coalesce(p_parent, stored_parent, linked_parent);
  if resolved_parent is null or (stored_parent is not null and stored_parent <> resolved_parent)
     or (linked_parent is not null and linked_parent <> resolved_parent)
     or (p_claimant is not null and p_claimant <> resolved_parent) then
    return 'unbound';
  end if;
  if not exists (select 1 from auth.users where id = resolved_parent) then return 'unbound'; end if;
  if exists (select 1 from littleplay_private.replaced_tokens where token_hash = token_key) then
    return 'replaced';
  end if;

  insert into littleplay_private.purchases as p
    (token_hash, parent_id, plan, entitled, paid_until, auto_renews, check_version)
    values (token_key, resolved_parent, p_plan, p_entitled, p_until, p_renews, p_version)
    on conflict (token_hash) do update set plan = excluded.plan, entitled = excluded.entitled,
      paid_until = excluded.paid_until, auto_renews = excluded.auto_renews, check_version = excluded.check_version
      where p.parent_id = excluded.parent_id and p.check_version < excluded.check_version;
  if not found then
    if exists (select 1 from littleplay_private.purchases where token_hash = token_key and parent_id <> resolved_parent)
      then return 'unbound'; end if;
    return 'stale';
  end if;
  if old_key is not null and old_key <> token_key then
    insert into littleplay_private.replaced_tokens values (old_key, resolved_parent)
      on conflict (token_hash) do nothing;
  end if;
  return 'applied';
end;
$$;

-- Public pairing handles are random bearer capabilities. Store a hash, expire promptly
-- and never return the Google device code through a client-accessible RPC.
create table littleplay_private.tv_pairs (
  handle_hash bytea primary key, device_code text not null,
  expires_at timestamptz not null, next_poll timestamptz not null,
  interval_seconds integer not null check (interval_seconds > 0)
);
-- One row per source per minute. The global bucket also bounds anonymous
-- starts when a gateway does not supply a client address.
create table littleplay_private.pair_starts (
  window_start timestamptz not null, source_hash bytea not null, attempts integer not null,
  primary key(window_start, source_hash)
);
create function public.reserve_tv_start(p_source text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  bucket timestamptz := date_trunc('minute', now());
  local_count integer;
  total_count integer;
begin
  delete from littleplay_private.pair_starts where window_start < bucket;
  insert into littleplay_private.pair_starts as s values (bucket, sha256(convert_to('all', 'UTF8')), 1)
    on conflict(window_start, source_hash) do update set attempts = s.attempts + 1 returning attempts into total_count;
  if total_count > 300 then return false; end if;
  if p_source is null then return true; end if;
  insert into littleplay_private.pair_starts as s values (bucket, sha256(convert_to('ip:' || p_source, 'UTF8')), 1)
    on conflict(window_start, source_hash) do update set attempts = s.attempts + 1 returning attempts into local_count;
  return local_count <= 12;
end;
$$;
create function public.save_tv_pair(p_handle text, p_code text, p_seconds integer, p_interval integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from littleplay_private.tv_pairs where expires_at <= now();
  insert into littleplay_private.tv_pairs values (
    sha256(convert_to(p_handle,'UTF8')), p_code, now() + make_interval(secs => p_seconds),
    now() + make_interval(secs => p_interval), p_interval);
end;
$$;

create function public.poll_tv_pair(p_handle text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pair littleplay_private.tv_pairs%rowtype;
begin
  select * into pair from littleplay_private.tv_pairs where handle_hash = sha256(convert_to(p_handle,'UTF8')) for update;
  if pair.device_code is null or pair.expires_at <= now() then return null; end if;
  if pair.next_poll > now() then return jsonb_build_object('pending',true); end if;
  update littleplay_private.tv_pairs set next_poll = now() + make_interval(secs => interval_seconds)
    where handle_hash = pair.handle_hash;
  return jsonb_build_object('code',pair.device_code, 'interval',pair.interval_seconds);
end;
$$;

create function public.finish_tv_pair(p_handle text, p_slow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare key_hash bytea := sha256(convert_to(p_handle,'UTF8'));
begin
  if p_slow then
    update littleplay_private.tv_pairs set interval_seconds = interval_seconds + 5,
      next_poll = now() + make_interval(secs => interval_seconds + 5) where handle_hash = key_hash;
  else
    delete from littleplay_private.tv_pairs where handle_hash = key_hash;
  end if;
end;
$$;

revoke all on all functions in schema littleplay_private from public, anon, authenticated;
revoke all on function public.get_access(), public.start_trial() from public, anon, authenticated;
grant execute on function public.get_access(), public.start_trial() to authenticated;
revoke all on function public.begin_play_check(), public.record_play_check(text,uuid,uuid,text,boolean,timestamptz,boolean,bigint,text),
  public.reserve_tv_start(text), public.save_tv_pair(text,text,integer,integer), public.poll_tv_pair(text), public.finish_tv_pair(text,boolean)
  from public, anon, authenticated;
grant execute on function public.begin_play_check(), public.record_play_check(text,uuid,uuid,text,boolean,timestamptz,boolean,bigint,text),
  public.reserve_tv_start(text), public.save_tv_pair(text,text,integer,integer), public.poll_tv_pair(text), public.finish_tv_pair(text,boolean)
  to service_role;
alter table littleplay_private.trials enable row level security;
alter table littleplay_private.purchases enable row level security;
alter table littleplay_private.replaced_tokens enable row level security;
alter table littleplay_private.tv_pairs enable row level security;
alter table littleplay_private.pair_starts enable row level security;
commit;
