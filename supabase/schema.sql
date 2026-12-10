-- UNHEARD initial database schema
-- Run once in Supabase SQL Editor. Never put a service_role key in the browser.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null default 'unheard_user' check (char_length(username) between 2 and 24),
  bio text not null default '' check (char_length(bio) <= 180),
  avatar_url text,
  banner_url text,
  iq integer not null default 0 check (iq >= 0),
  roles text[] not null default array['listener']::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  genre text,
  cover_url text,
  audio_url text,
  status text not null default 'draft' check (status in ('draft','published','hidden')),
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 3000),
  scores jsonb not null default '{}'::jsonb,
  status text not null default 'published' check (status in ('pending','published','hidden')),
  created_at timestamptz not null default now(),
  unique (track_id, reviewer_id)
);

create table if not exists public.iq_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  points integer not null,
  reason text not null,
  reference_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index if not exists tracks_artist_id_idx on public.tracks(artist_id);
create index if not exists tracks_published_idx on public.tracks(status, created_at desc);
create index if not exists reviews_track_id_idx on public.reviews(track_id);
create index if not exists reviews_reviewer_id_idx on public.reviews(reviewer_id);
create index if not exists iq_ledger_user_id_idx on public.iq_ledger(user_id, created_at desc);
create index if not exists follows_followed_id_idx on public.follows(followed_id);

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
alter table public.reviews enable row level security;
alter table public.iq_ledger enable row level security;
alter table public.follows enable row level security;

drop policy if exists "Profiles are visible" on public.profiles;
create policy "Profiles are visible" on public.profiles for select using (true);
drop policy if exists "Users create own profile" on public.profiles;
create policy "Users create own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users update own public fields" on public.profiles;
create policy "Users update own public fields" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Prevent clients from changing IQ and role assignments.
revoke insert, update on public.profiles from anon, authenticated;
grant update (username, bio, avatar_url, banner_url, updated_at) on public.profiles to authenticated;

drop policy if exists "Published tracks are visible" on public.tracks;
create policy "Published tracks are visible" on public.tracks for select using (status = 'published' or auth.uid() = artist_id);
drop policy if exists "Artists add own tracks" on public.tracks;
create policy "Artists add own tracks" on public.tracks for insert to authenticated with check (auth.uid() = artist_id);
drop policy if exists "Artists edit own tracks" on public.tracks;
create policy "Artists edit own tracks" on public.tracks for update to authenticated using (auth.uid() = artist_id) with check (auth.uid() = artist_id);
drop policy if exists "Artists delete own tracks" on public.tracks;
create policy "Artists delete own tracks" on public.tracks for delete to authenticated using (auth.uid() = artist_id);

drop policy if exists "Published reviews are visible" on public.reviews;
create policy "Published reviews are visible" on public.reviews for select using (status = 'published' or auth.uid() = reviewer_id);
drop policy if exists "Users write own reviews" on public.reviews;
create policy "Users write own reviews" on public.reviews for insert to authenticated with check (auth.uid() = reviewer_id);
drop policy if exists "Users edit own reviews" on public.reviews;
create policy "Users edit own reviews" on public.reviews for update to authenticated using (auth.uid() = reviewer_id) with check (auth.uid() = reviewer_id);

drop policy if exists "Users view own IQ history" on public.iq_ledger;
create policy "Users view own IQ history" on public.iq_ledger for select to authenticated using (auth.uid() = user_id);
-- No client insert/update/delete policies for IQ ledger. Server-side trusted workflows will award IQ.

drop policy if exists "Follows are visible" on public.follows;
create policy "Follows are visible" on public.follows for select using (true);
drop policy if exists "Users follow from own account" on public.follows;
create policy "Users follow from own account" on public.follows for insert to authenticated with check (auth.uid() = follower_id);
drop policy if exists "Users unfollow from own account" on public.follows;
create policy "Users unfollow from own account" on public.follows for delete to authenticated using (auth.uid() = follower_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, case
      when char_length(coalesce(split_part(new.email, '@', 1), '')) < 2 then 'unheard_user'
      else left(split_part(new.email, '@', 1), 24)
    end);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

