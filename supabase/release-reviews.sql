-- UNHEARD: release reviews, 90-point scale and album value.
-- Run after schema.sql, track-upload-moderation.sql and albums-and-ratings.sql.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- Reviews for albums and tracks (one review per user per release).
-- Criteria are stored on a 0–10 scale; total_score is generated on 0–90.
-- ---------------------------------------------------------------------------
create table if not exists public.release_reviews (
  id uuid primary key default gen_random_uuid(),
  album_id uuid references public.albums(id) on delete cascade,
  track_id uuid references public.tracks(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 160),
  body text not null default '' check (char_length(body) <= 8500),
  rhymes smallint not null default 0 check (rhymes between 0 and 10),
  structure smallint not null default 0 check (structure between 0 and 10),
  style smallint not null default 0 check (style between 0 and 10),
  charisma smallint not null default 0 check (charisma between 0 and 10),
  atmosphere smallint not null default 0 check (atmosphere between 0 and 10),
  total_score smallint generated always as (
    least(90, round((rhymes + structure + style + charisma + atmosphere) * 1.8))::smallint
  ) stored,
  status text not null default 'published' check (status in ('draft', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint release_reviews_published_body_min check (
    status <> 'published' or char_length(btrim(body)) >= 300
  ),
  constraint release_reviews_single_target check (
    (album_id is not null)::int + (track_id is not null)::int = 1
  )
);

create index if not exists release_reviews_album_idx
  on public.release_reviews(album_id, created_at desc)
  where album_id is not null;
create index if not exists release_reviews_track_idx
  on public.release_reviews(track_id, created_at desc)
  where track_id is not null;
create index if not exists release_reviews_reviewer_idx
  on public.release_reviews(reviewer_id);

create unique index if not exists release_reviews_one_per_album
  on public.release_reviews(album_id, reviewer_id)
  where album_id is not null;
create unique index if not exists release_reviews_one_per_track
  on public.release_reviews(track_id, reviewer_id)
  where track_id is not null;

create or replace function public.touch_release_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists release_reviews_touch on public.release_reviews;
create trigger release_reviews_touch
before update on public.release_reviews
for each row execute function public.touch_release_review();

alter table public.release_reviews enable row level security;

drop policy if exists "Published release reviews are visible" on public.release_reviews;
create policy "Published release reviews are visible"
  on public.release_reviews for select
  using (status = 'published' or auth.uid() = reviewer_id);

drop policy if exists "Users write own release review" on public.release_reviews;
create policy "Users write own release review"
  on public.release_reviews for insert to authenticated
  with check (auth.uid() = reviewer_id);

drop policy if exists "Users edit own release review" on public.release_reviews;
create policy "Users edit own release review"
  on public.release_reviews for update to authenticated
  using (auth.uid() = reviewer_id)
  with check (auth.uid() = reviewer_id);

drop policy if exists "Users delete own release review" on public.release_reviews;
create policy "Users delete own release review"
  on public.release_reviews for delete to authenticated
  using (auth.uid() = reviewer_id);

grant select on public.release_reviews to anon, authenticated;
grant insert, update, delete on public.release_reviews to authenticated;

-- ---------------------------------------------------------------------------
-- Album preferences ("Добавить в предпочтения").
-- ---------------------------------------------------------------------------
create table if not exists public.release_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  album_id uuid not null references public.albums(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, album_id)
);

create index if not exists release_preferences_album_idx
  on public.release_preferences(album_id);

alter table public.release_preferences enable row level security;

drop policy if exists "Album preferences are public" on public.release_preferences;
create policy "Album preferences are public"
  on public.release_preferences for select using (true);

drop policy if exists "Users add own album preference" on public.release_preferences;
create policy "Users add own album preference"
  on public.release_preferences for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users remove own album preference" on public.release_preferences;
create policy "Users remove own album preference"
  on public.release_preferences for delete to authenticated
  using (auth.uid() = user_id);

grant select on public.release_preferences to anon, authenticated;
grant insert, delete on public.release_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Album value levels and community votes.
-- ---------------------------------------------------------------------------
create table if not exists public.release_value_levels (
  code text primary key,
  label text not null,
  color text not null,
  position smallint not null unique
);

insert into public.release_value_levels (code, label, color, position) values
  ('skromny',    'Скромный',    '#8b8d94', 1),
  ('serebryany', 'Серебряный',  '#c9ccd3', 2),
  ('zolotoy',    'Золотой',     '#e7bf4f', 3),
  ('izumrudny',  'Изумрудный',  '#35c48a', 4),
  ('sapfirovy',  'Сапфировый',  '#4b8cff', 5),
  ('rubinovy',   'Рубиновый',   '#e35070', 6)
on conflict (code) do update
  set label = excluded.label,
      color = excluded.color,
      position = excluded.position;

alter table public.release_value_levels enable row level security;

drop policy if exists "Value levels are public" on public.release_value_levels;
create policy "Value levels are public"
  on public.release_value_levels for select using (true);

grant select on public.release_value_levels to anon, authenticated;
revoke insert, update, delete on public.release_value_levels from anon, authenticated;

create table if not exists public.album_value_votes (
  album_id uuid not null references public.albums(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  level text not null references public.release_value_levels(code),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (album_id, user_id)
);

create index if not exists album_value_votes_album_idx
  on public.album_value_votes(album_id);

alter table public.album_value_votes enable row level security;

drop policy if exists "Album value votes are public" on public.album_value_votes;
create policy "Album value votes are public"
  on public.album_value_votes for select using (true);

drop policy if exists "Users add own value vote" on public.album_value_votes;
create policy "Users add own value vote"
  on public.album_value_votes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own value vote" on public.album_value_votes;
create policy "Users update own value vote"
  on public.album_value_votes for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users remove own value vote" on public.album_value_votes;
create policy "Users remove own value vote"
  on public.album_value_votes for delete to authenticated
  using (auth.uid() = user_id);

grant select on public.album_value_votes to anon, authenticated;
grant insert, update, delete on public.album_value_votes to authenticated;

create or replace view public.album_value_summary
with (security_invoker = true) as
  select album_id, level, count(*)::integer as votes
  from public.album_value_votes
  group by album_id, level;

grant select on public.album_value_summary to anon, authenticated;
