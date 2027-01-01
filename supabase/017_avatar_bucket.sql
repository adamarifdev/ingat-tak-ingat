-- The hosted Storage service serves these small, public game portraits.
-- No upload/update/delete policy is granted to client roles. Server-only credentials write.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('player-avatars','player-avatars',true,25600,array['image/webp']::text[])
on conflict(id) do nothing;
