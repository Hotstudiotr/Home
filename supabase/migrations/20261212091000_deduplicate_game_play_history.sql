create unique index if not exists game_play_history_firebase_uid_slug_uidx
  on public.game_play_history (firebase_uid, game_slug);
