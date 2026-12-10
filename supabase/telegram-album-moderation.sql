-- UNHEARD: Telegram batch album submissions and one-step album moderation.
-- Run AFTER albums-and-ratings.sql and track-upload-moderation.sql.
alter table public.albums drop constraint if exists albums_status_check;
alter table public.albums add constraint albums_status_check check(status in ('pending','approved','rejected'));
alter table public.albums add column if not exists cover_path text;
alter table public.albums add column if not exists moderation_note text;
alter table public.albums add column if not exists reviewed_at timestamptz;
alter table public.albums add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;
create index if not exists albums_moderation_queue_idx on public.albums(status,created_at) where status='pending';

drop policy if exists "Approved albums are visible" on public.albums;
create policy "Approved albums are visible" on public.albums for select using (
 status='approved' or artist_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.roles && array['moderator','ceo']::text[])
);
drop policy if exists "Album tracks visible with album" on public.album_tracks;
create policy "Album tracks visible with album" on public.album_tracks for select using (
 exists(select 1 from public.albums a where a.id=album_id and (a.status='approved' or a.artist_id=auth.uid()
 or exists(select 1 from public.profiles p where p.id=auth.uid() and p.roles && array['moderator','ceo']::text[])))
);
revoke insert,update,delete on public.albums,public.album_tracks from anon,authenticated;
grant select on public.albums,public.album_tracks to anon,authenticated;

create or replace function public.review_album_submission(p_album_id uuid,p_decision text,p_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=auth.uid(); target_status text;
begin
 if reviewer is null then raise exception 'Необходимо войти в UNHEARD.'; end if;
 if p_decision not in ('approve','reject') then raise exception 'Неизвестное решение модерации.'; end if;
 if not exists(select 1 from public.profiles p where p.id=reviewer and p.roles && array['moderator','ceo']::text[]) then raise exception 'Недостаточно прав для модерации.'; end if;
 target_status:=case when p_decision='approve' then 'approved' else 'rejected' end;
 perform 1 from public.albums where id=p_album_id and status='pending' for update;
 if not found then raise exception 'Альбом уже рассмотрен или не существует.'; end if;
 update public.tracks t set status=target_status,
  moderation_note=case when p_decision='approve' then null else left(coalesce(nullif(trim(p_note),''),'Релиз не соответствует правилам публикации.'),500) end,
  reviewed_at=now(),reviewed_by=reviewer
 where t.id in(select at.track_id from public.album_tracks at where at.album_id=p_album_id) and t.status='pending';
 update public.albums set status=target_status,
  moderation_note=case when p_decision='approve' then null else left(coalesce(nullif(trim(p_note),''),'Релиз не соответствует правилам публикации.'),500) end,
  reviewed_at=now(),reviewed_by=reviewer where id=p_album_id and status='pending';
end; $$;
revoke all on function public.review_album_submission(uuid,text,text) from public;
grant execute on function public.review_album_submission(uuid,text,text) to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='albums')
 then alter publication supabase_realtime add table public.albums; end if;
end $$;
