begin;

create table daily_price_decisions (
  release_at timestamptz not null,
  listing_id uuid not null,
  decision text not null check (decision in ('approved','rejected')),
  actor uuid not null references auth.users(id),
  decided_at timestamptz not null default now(),
  primary key (release_at,listing_id),
  foreign key (release_at,listing_id) references daily_price_items on delete cascade
);
alter table daily_price_decisions enable row level security;
revoke all on daily_price_decisions from public, anon, authenticated;

-- Capture the effective exchange rate (the worker may fetch it from Hacienda)
-- and revisions for new previews. Earlier previews are recalculated on approval.
do $patch$
declare definition text; original text='insert into daily_price_items values(p_release,l.id,identity_now,proof,';
begin
  definition=pg_get_functiondef('public.finish_daily_prices(timestamptz,jsonb,boolean,jsonb)'::regprocedure);
  if position(original in definition)=0 then raise exception 'Review changed daily price writer'; end if;
  execute replace(definition,original,$new$insert into daily_price_items values(p_release,l.id,identity_now,
    proof||jsonb_build_object('pricing',jsonb_build_object('revision',s.revision,'priceRevision',l.price_revision,
      'fx',s.fx,'fxAt',s.fx_at,'fxMode',s.fx_mode,'fxSource',s.fx_source)),$new$);
end $patch$;

create or replace function daily_price_summary() returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  perform require_role(array['owner','reviewer','stock']);
  return (select jsonb_build_object('release',r.release_at,'automatic',r.automatic,
    'changed',count(*) filter(where outcome in ('changed','applied')),
    'unchanged',count(*) filter(where outcome='unchanged'),
    'review',count(*) filter(where outcome='review'),
    'items',coalesce(jsonb_agg(jsonb_build_object(
      'id',i.listing_id,'name',i.identity->>'name','set',i.identity->>'set','number',i.identity->>'number',
      'finish',i.identity->>'finish','condition',i.identity->>'condition','language',i.identity->>'language','treatment',i.identity->>'treatment',
      'before',before_crc,'after',after_crc,'reason',reason,'source',i.proof#>>'{reference,sourceUrl}',
      'outcome',outcome,'decision',d.decision)
      order by i.identity->>'name',i.listing_id) filter(where outcome in ('review','changed','applied')),'[]'::jsonb))
    from daily_price_releases r left join daily_price_items i using(release_at)
    left join daily_price_decisions d on d.release_at=i.release_at and d.listing_id=i.listing_id
    where r.release_at=(select max(release_at) from daily_price_releases) group by r.release_at);
end $$;

create function decide_daily_price(p_release timestamptz,p_listing uuid,p_decision text)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare item daily_price_items; l listings; s operation_settings; c card_printings; prior text;
  ref jsonb; pricing jsonb; target numeric; cost_floor numeric; step integer; calculated numeric; evidence uuid; details jsonb;
begin
  perform require_role(array['owner','reviewer']);
  if auth.uid() is null or p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Decisión inválida'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('finish_daily_prices',0));
  select * into item from daily_price_items where release_at=p_release and listing_id=p_listing for update;
  if not found or item.outcome not in ('review','changed') or item.after_crc is null or item.after_crc=item.before_crc then
    raise exception 'Esta carta no tiene un precio propuesto.'; end if;
  select decision into prior from daily_price_decisions where release_at=p_release and listing_id=p_listing;
  if found then return prior; end if;
  if p_release is distinct from (select max(release_at) from daily_price_releases) then raise exception 'Hay un informe más reciente. Actualiza la cola.'; end if;
  details=jsonb_build_object('releaseAt',p_release,'before',item.before_crc,'after',item.after_crc,'decision',p_decision);
  if p_decision='approved' then
    select * into l from listings where id=p_listing for update;
    select * into c from card_printings where id=l.card_printing_id for share;
    select * into strict s from operation_settings for share;
    if not l.published or l.archived_at is not null or free_stock(l.id)<=0 or l.price_locked_until>now()
      or not l.price_verified or not c.identity_verified or l.approved_price_crc<>item.before_crc
      or daily_price_identity(l.id) is distinct from item.identity then
      raise exception 'Cambió la carta, el stock, el bloqueo o el precio. Revisa la ficha.'; end if;
    pricing=item.proof->'pricing'; ref=item.proof->'reference';
    if pricing is not null then
      if s.revision is distinct from (pricing->>'revision')::integer or l.price_revision is distinct from (pricing->>'priceRevision')::integer then
        raise exception 'Cambió el precio, el costo o la política. Vuelve a calcular la carta.'; end if;
      s.fx=(pricing->>'fx')::numeric; s.fx_at=(pricing->>'fxAt')::timestamptz; s.fx_source=pricing->>'fxSource';
    end if;
    if not pricing_fx_ready(s.fx,s.fx_at,s.fx_mode) or not coalesce((ref->>'providerUpdatedAt')::timestamptz
      between now()-make_interval(hours=>(s.policy->>'maxAgeHours')::integer) and now()+interval '1 hour',false) then
      raise exception 'La referencia o el tipo de cambio venció. Consulta un precio actualizado.'; end if;
    if item.proof->>'matched' is distinct from 'true' or ref->>'currency' is distinct from 'USD' or ref->>'feed' is distinct from 'tcgcsv'
      or ref->>'productId' is distinct from item.proof#>>'{product,productId}' or coalesce((ref->>'amount')::numeric,0)<=0
      or canonical_finish(ref->>'finish') is distinct from canonical_finish(l.finish) then raise exception 'La referencia no corresponde a esta variante.'; end if;
    target=(ref->>'amount')::numeric*s.fx*(s.policy->>'marketFactor')::numeric;
    if l.cost_confirmed then cost_floor=(l.acquisition_cost+(s.policy->>'handlingCrc')::numeric+(s.policy->>'fixedFeeCrc')::numeric)/(1-(s.policy->>'variableFee')::numeric-(s.policy->>'targetMargin')::numeric); end if;
    step=case when target<10000 then 100 else 500 end;
    calculated=greatest(step,round(target/step)*step,ceil(cost_floor/step)*step);
    if calculated<>item.after_crc then raise exception 'El precio calculado cambió. Revisa la ficha.'; end if;
    insert into market_prices(listing_id,provider,market_price_usd,amount,currency,source_url,market_subtype,condition,finish,language,exact_variant,match_confidence,provider_updated_at)
    values(l.id,'tcgplayer-via-tcgcsv',(ref->>'amount')::numeric,(ref->>'amount')::numeric,'USD',ref->>'sourceUrl','market_reference',l.condition,l.finish,c.language,false,'daily_product_match',(ref->>'providerUpdatedAt')::timestamptz) returning id into evidence;
    update price_proposals set status='superseded' where listing_id=l.id and status='pending';
    insert into price_proposals(listing_id,current_price_crc,suggested_price_crc,market_price_usd,status,reviewed_at,reviewed_by,evidence_id,expected_revision,policy_revision,calculation,review_reason)
    values(l.id,item.before_crc,item.after_crc,(ref->>'amount')::numeric,'approved',now(),auth.uid(),evidence,l.price_revision,s.revision,
      details||jsonb_build_object('sourceReference',ref,'fx',s.fx,'fxAt',s.fx_at,'fxSource',s.fx_source,'fxMode',s.fx_mode,'policy',s.policy,'floorCrc',ceil(cost_floor),'marketTargetCrc',round(target)),'Aprobación del precio diario en administración');
    update listings set approved_price_crc=item.after_crc where id=l.id;
  end if;
  insert into daily_price_decisions(release_at,listing_id,decision,actor) values(p_release,p_listing,p_decision,auth.uid());
  perform log_operation('daily_price_decision',p_listing,details);
  return p_decision;
end $$;
revoke all on function decide_daily_price(timestamptz,uuid,text) from public,anon,service_role;
grant execute on function decide_daily_price(timestamptz,uuid,text) to authenticated;
alter table store_update_items drop constraint store_update_items_status_check;
alter table store_update_items add constraint store_update_items_status_check
  check(status in ('pending','processing','updated','unchanged','review','rejected'));

create function reject_store_price(p_item uuid) returns text
language plpgsql security definer set search_path=public,pg_temp as $$
declare item store_update_items;
begin
  perform require_role(array['owner','reviewer']);
  if auth.uid() is null then raise exception 'Inicia sesión para decidir el precio.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store_update',0));
  select * into item from store_update_items where id=p_item for update;
  if item.status='rejected' then return 'rejected'; end if;
  if item.id is null or item.status<>'review' or (item.result->>'canAccept')::boolean is not true
    or exists(select 1 from store_update_runs where status='running')
    or p_item is distinct from (select i.id from store_update_items i join store_update_runs r on r.id=i.run_id
      where i.listing_id=item.listing_id order by r.created_at desc,r.id desc,i.created_at desc,i.id desc limit 1)
    then raise exception 'La propuesta cambió. Recarga esta carta.'; end if;
  update store_update_items set status='rejected',updated_at=now(),
    result=result||jsonb_build_object('canAccept',false,'rejectedBy',auth.uid(),'rejectedAt',now()) where id=p_item;
  perform log_operation('reject_store_price',item.listing_id,jsonb_build_object('item',item.id,'run',item.run_id,'after',item.result->'after'));
  return 'rejected';
end $$;
revoke all on function reject_store_price(uuid) from public,anon,service_role;
grant execute on function reject_store_price(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
