-- UNHEARD profile media + unique public handles
-- Run once in Supabase SQL Editor after the current schema is installed.

alter table public.profiles
  add column if not exists handle text,
  add column if not exists handle_changed_at timestamptz;

-- Give existing accounts stable, unique handles before enforcing uniqueness.
update public.profiles
set handle = left(coalesce(nullif(regexp_replace(lower(username), '[^a-z0-9_]', '', 'g'), ''), 'artist'), 13)
  || '_' || substr(replace(id::text, '-', ''), 1, 6)
where handle is null or btrim(handle) = '';

alter table public.profiles alter column handle set not null;
create unique index if not exists profiles_handle_lower_unique
  on public.profiles (lower(handle));

-- New accounts receive a unique handle automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_handle text;
begin
  base_handle := coalesce(
    nullif(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9_]', '', 'g'), ''),
    'artist'
  );
  insert into public.profiles (id, username, handle)
  values (
    new.id,
    case
      when char_length(split_part(coalesce(new.email, ''), '@', 1)) < 2 then 'unheard_user'
      else left(split_part(coalesce(new.email, ''), '@', 1), 24)
    end,
    left(base_handle, 13) || '_' || substr(replace(new.id::text, '-', ''), 1, 6)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Atomic uniqueness + server-enforced seven-day cooldown.
create or replace function public.set_profile_handle(p_handle text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_handle text;
  current_handle text;
  changed_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Необходимо войти в аккаунт.';
  end if;

  clean_handle := lower(trim(coalesce(p_handle, '')));
  if clean_handle !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'ID: 3–20 символов, только латиница, цифры и _.';
  end if;

  select p.handle, p.handle_changed_at
    into current_handle, changed_at
  from public.profiles p
  where p.id = auth.uid()
  for update;

  if not found then
    raise exception 'Профиль не найден.';
  end if;

  if clean_handle = lower(current_handle) then
    return current_handle;
  end if;

  if changed_at is not null and changed_at > now() - interval '7 days' then
    raise exception 'ID можно менять раз в 7 дней. Следующая смена будет доступна %.',
      to_char(changed_at + interval '7 days', 'DD.MM.YYYY HH24:MI');
  end if;

  if exists (
    select 1 from public.profiles p
    where lower(p.handle) = clean_handle and p.id <> auth.uid()
  ) then
    raise exception 'Этот ID уже занят.';
  end if;

  update public.profiles
  set handle = clean_handle, handle_changed_at = now(), updated_at = now()
  where id = auth.uid();

  return clean_handle;
end;
$$;

revoke all on function public.set_profile_handle(text) from public;
grant execute on function public.set_profile_handle(text) to authenticated;

-- One public bucket for avatars and profile banners.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public profile media is readable" on storage.objects;
create policy "Public profile media is readable"
on storage.objects for select
using (bucket_id = 'profile-media');

drop policy if exists "Users upload own profile media" on storage.objects;
create policy "Users upload own profile media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users update own profile media" on storage.objects;
create policy "Users update own profile media"
on storage.objects for update to authenticated
using (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users delete own profile media" on storage.objects;
create policy "Users delete own profile media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);
