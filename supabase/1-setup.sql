-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Creates the shared storage and the rules for who can touch it.

create schema if not exists private;

-- Which sign-in belongs to which family member. No row here means no access.
create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  person  text not null unique
);

-- Everything on the site: posts, recipes, trips, and so on.
create table public.records (
  collection text not null,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

create function private.my_person() returns text
language sql stable security definer set search_path = '' as
$$ select person from public.members where user_id = (select auth.uid()) $$;

revoke all on function private.my_person() from public;
grant usage on schema private to authenticated;
grant execute on function private.my_person() to authenticated;

alter table public.members enable row level security;
alter table public.records enable row level security;
revoke all on public.members, public.records from anon, authenticated;
grant select on public.members to authenticated;
grant select, insert, update, delete on public.records to authenticated;

create policy "see your own link" on public.members for select to authenticated
  using (user_id = (select auth.uid()));

-- Family members can read and change everything, except that gift purchases are
-- invisible to the person the gift is for, and only the buyer can change them.
create policy "family reads" on public.records for select to authenticated
  using ((select private.my_person()) is not null
    and (collection <> 'purchases' or data->>'for' is distinct from (select private.my_person())));

create policy "family adds" on public.records for insert to authenticated
  with check ((select private.my_person()) is not null
    and (collection <> 'purchases' or data->>'by' = (select private.my_person())));

create policy "family edits" on public.records for update to authenticated
  using ((select private.my_person()) is not null
    and (collection <> 'purchases' or data->>'by' = (select private.my_person())))
  with check ((select private.my_person()) is not null
    and (collection <> 'purchases' or data->>'by' = (select private.my_person())));

create policy "family deletes" on public.records for delete to authenticated
  using ((select private.my_person()) is not null
    and (collection <> 'purchases' or data->>'by' = (select private.my_person())));

-- Private photo storage: JPEGs up to 5 MB, family only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 5242880, array['image/jpeg'])
  on conflict (id) do nothing;

create policy "family sees photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select private.my_person()) is not null);
create policy "family adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select private.my_person()) is not null);
create policy "family deletes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select private.my_person()) is not null);
