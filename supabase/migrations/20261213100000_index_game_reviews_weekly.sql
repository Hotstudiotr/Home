create index if not exists game_reviews_weekly_activity_idx
  on public.game_reviews (updated_at desc, game_slug)
  include (game_name, rating);
