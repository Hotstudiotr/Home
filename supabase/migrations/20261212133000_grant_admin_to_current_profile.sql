insert into public.user_roles (firebase_uid, role, granted_by)
values ('O6otYxgUj0TOcE8XFG6DRkCjYxg1', 'admin', 'gYMyrCJ12tZycvUulN5GymNwVtz1')
on conflict (firebase_uid) do update set role = 'admin';
