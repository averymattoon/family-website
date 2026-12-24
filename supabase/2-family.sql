-- Run after creating the four sign-ins (Authentication > Users).
-- Put each person's sign-in email on the left. Leave the names on the right alone.
insert into public.members (user_id, person)
select u.id, f.person
from (values
  ('mom@example.com',    'mom'),
  ('dad@example.com',    'dad'),
  ('avery@example.com',  'avery'),
  ('ryland@example.com', 'ryland')
) as f (email, person)
join auth.users u on lower(u.email) = lower(f.email)
on conflict (user_id) do update set person = excluded.person;

-- Should list four people. Anyone missing has a different email in Authentication.
select m.person, u.email from public.members m join auth.users u on u.id = m.user_id;
