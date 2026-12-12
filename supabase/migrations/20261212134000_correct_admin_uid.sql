delete from public.user_roles
where firebase_uid = 'O6otYxgUj0TOcE8XFG6DRkCjYxg1';

insert into public.user_roles (firebase_uid, role, granted_by)
values ('06otYxgUj0T0cE8XFG6DRkCjYxg1', 'admin', 'gYMyrCJ12tZycvUulN5GymNwVtz1')
on conflict (firebase_uid) do update set role = 'admin';
