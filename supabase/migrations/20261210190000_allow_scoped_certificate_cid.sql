begin;
create or replace function public.certificate_cid(_certificate_id uuid)
returns text language sql stable security definer set search_path='' as $$
 select c.cid from public.medical_certificates c
 where c.id=_certificate_id and auth.uid() is not null
 and private.allowed_screen('atestados');
$$;
revoke all on function public.certificate_cid(uuid) from public,anon;
grant execute on function public.certificate_cid(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
