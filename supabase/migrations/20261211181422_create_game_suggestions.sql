create table if not exists public.game_suggestions (
  id bigint generated always as identity primary key,
  game_name text not null check (char_length(game_name) between 2 and 100),
  game_url text not null check (char_length(game_url) between 1 and 2048),
  description text not null check (char_length(description) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.game_suggestions enable row level security;
revoke all on table public.game_suggestions from anon, authenticated;
-- Submissions are inserted only by the server-side Edge Function after validation and rate limiting.
