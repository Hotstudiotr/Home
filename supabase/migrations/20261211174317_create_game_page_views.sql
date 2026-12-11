create table if not exists public.game_page_views (
  slug text primary key,
  views bigint not null default 0 check (views >= 0),
  updated_at timestamptz not null default now()
);

alter table public.game_page_views enable row level security;
grant select on public.game_page_views to anon, authenticated;

drop policy if exists "Anyone can read public game counters" on public.game_page_views;
create policy "Anyone can read public game counters"
  on public.game_page_views
  for select
  to anon, authenticated
  using (true);

create or replace function public.increment_game_page_view(p_slug text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_views bigint;
begin
  if p_slug is null or p_slug not in (
    'hotdrift',
    'osmgo',
    'tel-orgu-mahalle',
    'kanatli-esek-ciftligi'
  ) then
    raise exception 'Unsupported game slug';
  end if;

  insert into public.game_page_views (slug, views, updated_at)
  values (p_slug, 1, now())
  on conflict (slug) do update
    set views = public.game_page_views.views + 1,
        updated_at = now()
  returning views into current_views;

  return current_views;
end;
$$;

revoke all on function public.increment_game_page_view(text) from public;
grant execute on function public.increment_game_page_view(text) to anon, authenticated;
