-- UNHEARD STREAMER MODE. Run after schema.sql, track-upload-moderation.sql and telegram-upload.sql.
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.streamer_sessions (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade,
 title text not null, description text, is_private boolean not null default false,
 public_code text not null unique default encode(extensions.gen_random_bytes(9),'hex'),
 accepting boolean not null default true, status text not null default 'live' check(status in ('live','finished')),
 max_per_sender integer not null default 3 check(max_per_sender between 1 and 30),
 telegram_channel_id bigint, telegram_post_id bigint, telegram_post_url text,
 telegram_discussion_chat_id bigint, telegram_discussion_message_id bigint, created_at timestamptz not null default now(), finished_at timestamptz
);
alter table public.streamer_sessions add column if not exists telegram_post_url text;
create index if not exists streamer_sessions_owner_idx on public.streamer_sessions(owner_id,created_at desc);
create table if not exists public.streamer_submissions (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.streamer_sessions(id) on delete cascade,
 telegram_user_id bigint not null, telegram_username text, telegram_first_name text,
 source_chat_id bigint not null, source_message_id bigint not null, source_link text,
 file_name text not null, mime_type text not null, file_size bigint not null,
 sha256 text not null, audio_path text, source_url text, cover_path text, title text not null, artist_name text not null,
 profile_id uuid references public.profiles(id) on delete set null,
 suggested_profile_id uuid references public.profiles(id) on delete set null, suggested_profile_username text,
 status text not null default 'queued' check(status in ('queued','playing','accepted','skipped','rejected','removed')),
 queue_position bigint not null default 0, rating numeric(3,1) check(rating between 0 and 10), review text,
 is_favorite boolean not null default false, reviewed_by uuid references public.profiles(id) on delete set null,
 reviewed_at timestamptz, created_at timestamptz not null default now(),
 unique(session_id,sha256), unique(source_chat_id,source_message_id)
);
alter table public.streamer_submissions alter column queue_position type bigint using queue_position::bigint;
create index if not exists streamer_submissions_queue_idx on public.streamer_submissions(session_id,status,queue_position,created_at);
create index if not exists streamer_submissions_sender_idx on public.streamer_submissions(session_id,telegram_user_id,created_at desc);
create table if not exists public.telegram_webhook_updates (
 update_id bigint primary key, received_at timestamptz not null default now()
);
alter table public.streamer_sessions enable row level security;
alter table public.streamer_submissions enable row level security;
alter table public.telegram_webhook_updates enable row level security;
revoke all on public.streamer_sessions,public.streamer_submissions,public.telegram_webhook_updates from anon,authenticated;
grant select on public.streamer_sessions,public.streamer_submissions to authenticated;
drop policy if exists "Owners read streamer sessions" on public.streamer_sessions;
create policy "Owners read streamer sessions" on public.streamer_sessions for select to authenticated using(owner_id=auth.uid());
drop policy if exists "Owners read streamer submissions" on public.streamer_submissions;
create policy "Owners read streamer submissions" on public.streamer_submissions for select to authenticated using(exists(select 1 from public.streamer_sessions s where s.id=session_id and s.owner_id=auth.uid()));
-- Service-role API owns all writes. The browser only reads rows belonging to its owner.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.streamer_submissions;
 end if;
exception when duplicate_object then null;
end $$;
