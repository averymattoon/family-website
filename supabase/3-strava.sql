-- Run once in Supabase's SQL Editor, after 1-setup.sql.
-- A locked drawer for Strava connections. Nobody signed in to the site can open it;
-- only the "strava" Edge Function can.
create table public.strava_links (
  person        text primary key,
  athlete_id    bigint not null unique,
  access_token  text not null,
  refresh_token text not null,
  expires_at    bigint not null,
  last_sync     timestamptz
);
alter table public.strava_links enable row level security;
revoke all on public.strava_links from anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on public.strava_links, public.records to service_role;
grant select on public.members to service_role;
