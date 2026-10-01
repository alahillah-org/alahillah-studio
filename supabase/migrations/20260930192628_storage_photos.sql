-- P0-02 · Private `photos` bucket: one folder per company, companies/<company_id>/<file>.
--
-- Members read and write only their companies' folders; agency staff (aal2) read all.
-- The Storage API evaluates these policies with the caller's JWT (auth.uid(), aal).

-- Limits are enforced by the Storage API (Postgres does not see the bytes). The MIME check trusts
-- the declared Content-Type, so the build pipeline still re-encodes every image (plan §23).
-- The list is explicit: `image/*` would admit image/svg+xml (scriptable).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'photos',
  'photos',
  false,
  10485760, -- 10 MiB
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
);

-- The only key shape members may write: companies/<lowercase uuid>/<file name>, one level, no
-- leading dot. Storage does not normalise keys, so this also rules out "..", "//" and "/x".
create function private.is_valid_photo_path(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_name ~ '^companies/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$',
    false
  );
$$;

revoke execute on function private.is_valid_photo_path(text) from public;
grant execute on function private.is_valid_photo_path(text) to authenticated;

-- The company segment is compared as text, never cast to uuid: a cast fails on any stray
-- non-uuid key and breaks listing for everyone (see the research note).

create policy photos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and (
      (select private.is_agency_staff())
      or (
        (storage.foldername(name))[1] = 'companies'
        and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
      )
    )
  );

create policy photos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and private.is_valid_photo_path(name)
    and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
  );

-- Update covers upsert (overwrite) and move; with check also applies to the new name.
create policy photos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = 'companies'
    and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
  )
  with check (
    bucket_id = 'photos'
    and private.is_valid_photo_path(name)
    and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
  );

create policy photos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = 'companies'
    and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
  );
