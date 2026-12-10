-- UNHEARD: grant every currently implemented profile role to @rawboyg.
-- Run this once in Supabase SQL Editor as the project owner.
-- This UUID is the CEO account ID already configured in index.html.
update public.profiles
set roles = array['listener','ceo','reviewer','critic','artist','curator','moderator']::text[],
    updated_at = now()
where id = 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid;

-- Verify the target account and assigned roles.
select id, username, handle, roles
from public.profiles
where id = 'd40ea622-937b-4dc5-87de-21cb92811bb7'::uuid;
