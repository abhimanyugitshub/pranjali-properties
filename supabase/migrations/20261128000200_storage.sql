begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-media', 'property-media', false, 4194304, array['image/jpeg','image/png','image/webp','application/pdf']);

create policy approved_property_object on storage.objects for select to anon, authenticated
using (
  bucket_id = 'property-media' and exists (
    select 1 from private.catalogue_media m where m.object_path = storage.objects.name
  )
);

create policy owner_read_property_objects on storage.objects for select to authenticated
using (bucket_id = 'property-media' and (select public.is_owner()));

create policy owner_insert_property_objects on storage.objects for insert to authenticated
with check (
  bucket_id = 'property-media' and (select public.is_owner())
  and name ~ '^[0-9a-f-]{36}/(photo/[0-9a-f-]{36}\.(jpg|png|webp)|(floor-plan|document)/[0-9a-f-]{36}\.(jpg|png|webp|pdf)|brochure/[0-9a-f-]{36}\.pdf)$'
  and exists (select 1 from public.properties p where p.id::text = split_part(storage.objects.name, '/', 1))
);

create policy owner_delete_property_objects on storage.objects for delete to authenticated
using (bucket_id = 'property-media' and (select public.is_owner()));

commit;
