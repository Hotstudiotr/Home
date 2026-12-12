create table if not exists public.user_roles (
  firebase_uid text primary key check (char_length(firebase_uid) between 1 and 128),
  role text not null check (role in ('admin', 'verified_creator')),
  created_at timestamptz not null default now(),
  granted_by text
);

alter table public.user_roles enable row level security;
revoke all on table public.user_roles from public, anon, authenticated;
grant all on table public.user_roles to service_role;

-- Bootstrap the account explicitly supplied by the site owner as the first administrator.
insert into public.user_roles (firebase_uid, role, granted_by)
values ('gYMyrCJ12tZycvUulN5GymNwVtz1', 'admin', 'system-bootstrap')
on conflict (firebase_uid) do update set role = 'admin';
