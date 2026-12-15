-- Reward a substantial published release review once per reviewer and release.
create or replace function public.reward_release_review_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
declare
  target_id uuid;
  target_artist uuid;
begin
  if new.status <> 'published'
     or new.reviewer_id is null
     or char_length(btrim(coalesce(new.body,''))) < 300 then
    return new;
  end if;

  target_id := coalesce(new.album_id,new.track_id);
  if new.album_id is not null then
    select artist_id into target_artist from public.albums where id = new.album_id;
  elsif new.track_id is not null then
    select artist_id into target_artist from public.tracks where id = new.track_id;
  end if;

  if target_id is not null and target_artist is distinct from new.reviewer_id then
    perform public.award_iq_once(new.reviewer_id,5,'release_review',target_id);
  end if;
  return new;
end;
$;

drop trigger if exists release_reviews_reward_iq on public.release_reviews;
create trigger release_reviews_reward_iq
after insert or update of status,body on public.release_reviews
for each row execute function public.reward_release_review_iq();

revoke all on function public.reward_release_review_iq() from public,anon,authenticated;
notify pgrst, 'reload schema';
