create or replace function public.submit_game_suggestion(
  p_firebase_uid text,
  p_client_hash text,
  p_game_name text,
  p_game_url text,
  p_description text,
  p_honeypot text,
  p_started_at bigint,
  p_auto_publish boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
  now_ms bigint;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then return false; end if;

  now_ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  if (p_firebase_uid is not null and char_length(p_firebase_uid) not between 1 and 128)
     or p_client_hash is null or p_client_hash !~ '^[0-9a-f]{64}$'
     or p_game_name is null or char_length(btrim(p_game_name)) not between 2 and 100
     or p_game_url is null or char_length(p_game_url) not between 9 and 2048
     or p_game_url !~* '^https://'
     or p_game_url ~* '^https://[^/]*@'
     or p_game_url ~ '[[:space:]]'
     or p_description is null or char_length(btrim(p_description)) not between 10 and 2000
     or p_started_at is null or now_ms - p_started_at not between 2500 and 7200000 then
    raise exception 'Invalid suggestion input';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_client_hash, 0));
  delete from public.game_suggestion_rate_limits
    where window_started_at < now() - interval '48 hours';

  insert into public.game_suggestion_rate_limits (client_hash, window_started_at, submission_count)
  values (p_client_hash, now(), 1)
  on conflict (client_hash) do update
    set window_started_at = case
          when public.game_suggestion_rate_limits.window_started_at < now() - interval '24 hours' then now()
          else public.game_suggestion_rate_limits.window_started_at
        end,
        submission_count = case
          when public.game_suggestion_rate_limits.window_started_at < now() - interval '24 hours' then 1
          else public.game_suggestion_rate_limits.submission_count + 1
        end
  returning submission_count into current_count;

  if current_count > 3 then return false; end if;

  insert into public.game_suggestions (firebase_uid, game_name, game_url, description, status)
  values (
    p_firebase_uid,
    btrim(p_game_name),
    p_game_url,
    btrim(p_description),
    case when coalesce(p_auto_publish, false) then 'approved' else 'pending' end
  );
  return true;
end;
$$;

revoke all on function public.submit_game_suggestion(text, text, text, text, text, text, bigint, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_game_suggestion(text, text, text, text, text, text, bigint, boolean)
  to service_role;

revoke all on function public.submit_game_suggestion(text, text, text, text, text, text, bigint)
  from public, anon, authenticated;
revoke all on function public.submit_game_suggestion(text, text, text, text, text, bigint)
  from public, anon, authenticated;

grant execute on function public.submit_game_suggestion(text, text, text, text, text, text, bigint)
  to service_role;

notify pgrst, 'reload schema';
