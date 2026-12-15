-- Add covering indexes for the remaining public-table foreign keys flagged by the database audit.
create index if not exists album_ratings_user_id_idx on public.album_ratings(user_id);
create index if not exists albums_reviewed_by_idx on public.albums(reviewed_by);
create index if not exists expert_review_permissions_granted_by_idx on public.expert_review_permissions(granted_by);
create index if not exists review_reactions_user_id_idx on public.review_reactions(user_id);
create index if not exists reviews_album_id_idx on public.reviews(album_id);
create index if not exists telegram_link_codes_user_id_idx on public.telegram_link_codes(user_id);
create index if not exists track_ratings_user_id_idx on public.track_ratings(user_id);
create index if not exists tracks_reviewed_by_idx on public.tracks(reviewed_by);
