-- Supabase Storage setup for winner proof uploads

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'winner-proofs',
  'winner-proofs',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "winner_proofs_insert_own" on storage.objects;
drop policy if exists "winner_proofs_update_own" on storage.objects;
drop policy if exists "winner_proofs_delete_own" on storage.objects;

create policy "winner_proofs_insert_own"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'winner-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "winner_proofs_update_own"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'winner-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'winner-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "winner_proofs_delete_own"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'winner-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);
