create table if not exists public.game_reviews (
  id bigint generated always as identity primary key,
  firebase_uid text not null check (char_length(firebase_uid) between 1 and 128),
  game_slug text not null check (game_slug ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  game_name text not null check (char_length(game_name) between 1 and 120),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  comment_status text not null default 'pending' check (comment_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (firebase_uid, game_slug)
);

create index if not exists game_reviews_slug_created_at_idx
  on public.game_reviews (game_slug, created_at desc);
create index if not exists game_reviews_pending_comments_idx
  on public.game_reviews (created_at desc)
  where comment is not null and comment_status = 'pending';

alter table public.game_reviews enable row level security;
revoke all on table public.game_reviews from public, anon, authenticated;
grant all on table public.game_reviews to service_role;
