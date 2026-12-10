-- Telegram linking for UNHEARD. Run after the core/profile/track migrations.
create table if not exists public.telegram_accounts (
 telegram_user_id bigint primary key, telegram_chat_id bigint not null unique,
 user_id uuid not null unique references public.profiles(id) on delete cascade,
 linked_at timestamptz not null default now()
);
alter table public.telegram_accounts enable row level security;
revoke all on public.telegram_accounts from anon, authenticated;
create table if not exists public.telegram_link_codes (
 code_hash text primary key, user_id uuid not null references public.profiles(id) on delete cascade,
 expires_at timestamptz not null, created_at timestamptz not null default now()
);
alter table public.telegram_link_codes enable row level security;
revoke all on public.telegram_link_codes from anon, authenticated;
create or replace function public.create_telegram_link_code()
returns text language plpgsql security definer set search_path = public, extensions
as $$
declare plain_code text;
begin
 if auth.uid() is null then raise exception 'Необходимо войти в UNHEARD.'; end if;
 delete from public.telegram_link_codes where expires_at < now() or user_id=auth.uid();
 plain_code := upper(substr(encode(gen_random_bytes(6),'hex'),1,10));
 insert into public.telegram_link_codes(code_hash,user_id,expires_at)
 values(encode(digest(plain_code,'sha256'),'hex'),auth.uid(),now()+interval '10 minutes');
 return plain_code;
end; $$;
revoke all on function public.create_telegram_link_code() from public;
grant execute on function public.create_telegram_link_code() to authenticated;
create or replace function public.redeem_telegram_link_code(p_code text,p_telegram_user_id bigint,p_telegram_chat_id bigint)
returns uuid language plpgsql security definer set search_path = public, extensions
as $$
declare target_user uuid; code_digest text;
begin
 if p_telegram_user_id is null or p_telegram_chat_id is null then raise exception 'Некорректный Telegram account.'; end if;
 code_digest := encode(digest(upper(trim(coalesce(p_code,''))),'sha256'),'hex');
 select user_id into target_user from public.telegram_link_codes
 where code_hash=code_digest and expires_at>now() for update;
 if target_user is null then raise exception 'Код неверный или истёк. Создай новый на сайте.'; end if;
 if exists(select 1 from public.telegram_accounts where telegram_user_id=p_telegram_user_id and user_id<>target_user)
 then raise exception 'Этот Telegram уже привязан к другому аккаунту.'; end if;
 if exists(select 1 from public.telegram_accounts where user_id=target_user and telegram_user_id<>p_telegram_user_id)
 then raise exception 'К аккаунту уже привязан другой Telegram.'; end if;
 insert into public.telegram_accounts(telegram_user_id,telegram_chat_id,user_id)
 values(p_telegram_user_id,p_telegram_chat_id,target_user)
 on conflict(telegram_user_id) do update set telegram_chat_id=excluded.telegram_chat_id,user_id=excluded.user_id,linked_at=now();
 delete from public.telegram_link_codes where code_hash=code_digest;
 return target_user;
end; $$;
revoke all on function public.redeem_telegram_link_code(text,bigint,bigint) from public;
grant execute on function public.redeem_telegram_link_code(text,bigint,bigint) to service_role;
