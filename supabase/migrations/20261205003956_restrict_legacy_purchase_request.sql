-- Earlier installations also have a client-callable predecessor to the inquiry API.
do $$
begin
  if to_regprocedure('public.create_public_purchase_request(jsonb,text,text,text)') is not null then
    revoke execute on function public.create_public_purchase_request(jsonb,text,text,text)
      from public, anon, authenticated;
    grant execute on function public.create_public_purchase_request(jsonb,text,text,text)
      to service_role;
  end if;
end
$$;
