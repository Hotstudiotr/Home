create table if not exists public.game_suggestion_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  submission_count integer not null default 0 check (submission_count >= 0)
);

create index if not exists game_suggestion_rate_limits_window_idx
  on public.game_suggestion_rate_limits (window_started_at);

alter table public.game_suggestion_rate_limits enable row level security;
revoke all on table public.game_suggestion_rate_limits from public, anon, authenticated;

create or replace function public.submit_game_suggestion(
  p_ip_hash text,
  p_game_name text,
  p_game_url text,
  p_description text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$'
     or p_game_name is null or char_length(btrim(p_game_name)) not between 2 and 100
     or p_game_url is null or char_length(p_game_url) not between 1 and 2048
     or p_description is null or char_length(btrim(p_description)) not between 10 and 2000 then
    raise exception 'Invalid suggestion input';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_ip_hash, 0));
  delete from public.game_suggestion_rate_limits
    where window_started_at < now() - interval '48 hours';

  insert into public.game_suggestion_rate_limits (ip_hash, window_started_at, submission_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
    set window_started_at = case
          when public.game_suggestion_rate_limits.window_started_at < now() - interval '24 hours' then now()
          else public.game_suggestion_rate_limits.window_started_at
        end,
        submission_count = case
          when public.game_suggestion_rate_limits.window_started_at < now() - interval '24 hours' then 1
          else public.game_suggestion_rate_limits.submission_count + 1
        end
  returning submission_count into current_count;

  if current_count > 3 then
    return false;
  end if;

  insert into public.game_suggestions (game_name, game_url, description)
  values (btrim(p_game_name), p_game_url, btrim(p_description));
  return true;
end;
$$;

revoke all on function public.submit_game_suggestion(text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_game_suggestion(text, text, text, text) to service_role;
