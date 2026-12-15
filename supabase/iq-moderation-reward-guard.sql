-- One moderation reward per decision: tracks inside a pending album are covered by the album decision.
create or replace function public.reward_moderation_iq()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status not in ('approved','rejected')
     or new.reviewed_by is null
     or new.reviewed_by = new.artist_id
     or (tg_op <> 'INSERT' and old.status is not distinct from new.status) then
    return new;
  end if;

  if tg_table_name = 'tracks' and exists (
    select 1
    from public.album_tracks at
    join public.albums a on a.id = at.album_id
    where at.track_id = new.id
      and a.status = 'pending'
  ) then
    return new;
  end if;

  perform public.award_iq_once(new.reviewed_by,5,'moderation_decision',new.id);
  return new;
end;
$$;

revoke all on function public.reward_moderation_iq() from public,anon,authenticated;
