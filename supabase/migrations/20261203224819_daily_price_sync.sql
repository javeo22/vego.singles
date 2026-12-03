begin;

-- Documents are checkpoints for interrupted feed downloads. Readers only see
-- quotes from a release after its inventory pass commits.
create table daily_price_documents (
  release_at timestamptz not null, url text not null, document jsonb not null,
  primary key (release_at, url)
);
create table daily_price_releases (
  release_at timestamptz primary key, completed_at timestamptz not null default now(),
  automatic boolean not null
);
create table daily_price_items (
  release_at timestamptz not null references daily_price_releases on delete cascade,
  listing_id uuid not null references listings on delete cascade, identity jsonb not null,
  proof jsonb not null, before_crc integer not null, after_crc integer, reason text,
  outcome text not null check (outcome in ('changed','unchanged','review','applied')),
  primary key (release_at,listing_id)
);
alter table daily_price_documents enable row level security;
alter table daily_price_releases enable row level security;
alter table daily_price_items enable row level security;
revoke all on daily_price_documents,daily_price_releases,daily_price_items from public,anon,authenticated;
grant select,insert,delete on daily_price_documents to service_role;
grant select on daily_price_releases to service_role;

create function daily_price_identity(p_listing uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  select price_variant_snapshot(l.id) || jsonb_build_object('sourceTitle',c.metadata#>>'{original_data,Product Name}')
  from listings l join card_printings c on c.id=l.card_printing_id where l.id=p_listing
$$;

create function daily_price_inventory(p_after uuid, p_limit integer) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(page) order by page.id),'[]') from (
    select l.id,to_jsonb(l) listing,to_jsonb(c) printing,
      daily_price_identity(l.id) identity,store_card_snapshot(l.id) expected,
      is_collectr_printing(c.id) "trustedCollectr",
      (select i.proof from daily_price_items i where i.listing_id=l.id
        and i.release_at=(select max(release_at) from daily_price_releases)
        and i.identity=daily_price_identity(l.id)) previous
    from listings l join card_printings c on c.id=l.card_printing_id
    where (p_after is null or l.id>p_after) and l.published and l.archived_at is null and free_stock(l.id)>0
    order by l.id limit greatest(1,least(200,p_limit))
  ) page
$$;

create function latest_daily_price(p_listing uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  perform require_role(array['owner','reviewer','stock']);
  return (select i.proof || jsonb_build_object('expected',store_card_snapshot(p_listing))
    from daily_price_items i where i.listing_id=p_listing and i.identity=daily_price_identity(p_listing)
    and i.release_at=(select max(release_at) from daily_price_releases));
end $$;

-- Bind the cached quote to the same listing snapshot and lease as the claim.
do $patch$
declare definition text; original text=$guard$'expected',store_card_snapshot(l.id)$guard$;
begin
  definition=pg_get_functiondef('public.claim_store_updates(uuid,integer)'::regprocedure);
  if position(original in definition)=0 then raise exception 'Review changed store claim'; end if;
  execute replace(definition,original,original||$extra$,'savedPrice',latest_daily_price(l.id)$extra$);
end $patch$;

-- One transaction publishes the complete release. Re-read costs, variant,
-- availability, locks and policy under lock before any opt-in price change.
create function finish_daily_prices(p_release timestamptz,p_items jsonb,p_apply boolean default false,p_exchange jsonb default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e jsonb; l listings; s operation_settings; identity_now jsonb; proof jsonb; ref jsonb;
  reason text; outcome text; price integer; target numeric; cost_floor numeric; step integer; evidence uuid;
  automatic boolean; last_release timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('finish_daily_prices',0));
  select max(release_at) into last_release from daily_price_releases;
  if last_release>=p_release then return; end if;
  automatic=coalesce(p_apply,false) and last_release is not null;
  insert into daily_price_releases(release_at,automatic) values(p_release,automatic);
  select * into strict s from operation_settings for share;
  if s.fx_mode='automatic' and p_exchange is not null then
    if p_exchange->>'sourceUrl' is distinct from 'https://api.hacienda.go.cr/indicadores/tc/dolar'
      or not pricing_fx_ready((p_exchange->>'fx')::numeric,(p_exchange->>'observedAt')::timestamptz,'automatic')
      then raise exception 'Tipo de cambio oficial inválido'; end if;
    s.fx=(p_exchange->>'fx')::numeric; s.fx_at=(p_exchange->>'observedAt')::timestamptz; s.fx_source=p_exchange->>'sourceUrl';
  end if;
  for e in select value from jsonb_array_elements(p_items) order by value->>'id' loop
    select * into l from listings where id=(e->>'id')::uuid for update;
    if not found or not l.published or l.archived_at is not null or free_stock(l.id)<=0 then continue; end if;
    perform 1 from card_printings where id=l.card_printing_id for share;
    identity_now=daily_price_identity(l.id);
    proof=e->'proof'; ref=proof->'reference'; price=null; cost_floor=null;
    reason=nullif(proof->>'reason','');
    if identity_now is distinct from e->'identity' then
      -- Never attach an old product mapping to edited inventory.
      reason='La impresión cambió durante la consulta. Verifica la variante.';
      proof=jsonb_build_object('reason',reason);
    elsif l.price_locked_until>now() then reason='Precio bloqueado por decisión manual.';
    elsif not l.price_verified or identity_now->>'identityVerified'<>'true' then reason='Confirma la impresión y el precio actual.';
    elsif reason is null then
      if identity_now->>'language' <> 'en' and not (identity_now->>'language'='ja' and identity_now->>'game'='magic'
        and coalesce(ref->>'sourceLanguage','')='ja' and coalesce(identity_now->>'sourceTitle','') ~* '\mJP Alternate Art\M'
        and coalesce(proof#>>'{product,name}','') ~* '\mJP Alternate Art\M') then reason='Busca una referencia del mismo idioma.';
      elsif identity_now->>'condition' is distinct from (case when identity_now->>'kind'='sealed' then 'Sealed Product' else 'Near Mint' end)
        then reason='Busca una referencia de la misma condición.';
      elsif proof->>'matched' is distinct from 'true' or ref is null or ref->>'feed' is distinct from 'tcgcsv' or ref->>'currency' is distinct from 'USD'
        or coalesce((ref->>'amount')::numeric,0)<=0 or ref->>'productId' is distinct from proof#>>'{product,productId}'
        or ref->>'sourceUrl' is distinct from ('https://www.tcgplayer.com/product/'||(ref->>'productId'))
        or canonical_finish(ref->>'finish') is distinct from identity_now->>'finish'
        or not coalesce((ref->>'providerUpdatedAt')::timestamptz between now()-make_interval(hours=>(s.policy->>'maxAgeHours')::int) and now()+interval '1 hour',false)
        then reason='Falta una referencia vigente de este producto y acabado.';
      elsif not pricing_fx_ready(s.fx,s.fx_at,s.fx_mode) then reason='Actualiza el tipo de cambio en Ajustes.';
      elsif e->'expected' is distinct from store_card_snapshot(l.id) then reason='El precio o las reglas cambiaron durante la consulta.';
      else
        target=(ref->>'amount')::numeric*s.fx*(s.policy->>'marketFactor')::numeric;
        if l.cost_confirmed then cost_floor=(l.acquisition_cost+(s.policy->>'handlingCrc')::numeric+(s.policy->>'fixedFeeCrc')::numeric)/(1-(s.policy->>'variableFee')::numeric-(s.policy->>'targetMargin')::numeric); end if;
        step=case when target<10000 then 100 else 500 end;
        if greatest(target,cost_floor)>2147483000 then reason='Precio fuera de rango.';
        else
          price=greatest(step,round(target/step)*step,ceil(cost_floor/step)*step);
          if price<>l.approved_price_crc then
            reason=case when price>=50000 then 'Carta de alto valor: revisa el precio.'
              when cost_floor>target then 'El mínimo de costo supera el mercado.'
              when abs(price-l.approved_price_crc)>l.approved_price_crc*0.10 then 'El cambio supera el 10%.' end;
          end if;
        end if;
      end if;
    end if;
    outcome=case when reason is not null then 'review' when price=l.approved_price_crc then 'unchanged' when automatic then 'applied' else 'changed' end;
    if outcome='applied' then
      insert into market_prices(listing_id,provider,market_price_usd,amount,currency,source_url,market_subtype,condition,finish,language,exact_variant,match_confidence,provider_updated_at)
      values(l.id,'tcgplayer-via-tcgcsv',(ref->>'amount')::numeric,(ref->>'amount')::numeric,'USD',ref->>'sourceUrl','market_reference',l.condition,l.finish,identity_now->>'language',false,'daily_product_match',(ref->>'providerUpdatedAt')::timestamptz) returning id into evidence;
      update price_proposals set status='superseded' where listing_id=l.id and status='pending';
      insert into price_proposals(listing_id,current_price_crc,suggested_price_crc,market_price_usd,status,reviewed_at,evidence_id,expected_revision,policy_revision,calculation,review_reason)
      values(l.id,l.approved_price_crc,price,(ref->>'amount')::numeric,'approved',now(),evidence,l.price_revision,s.revision,
        jsonb_build_object('sourceReference',ref,'releaseAt',p_release,'fx',s.fx,'fxAt',s.fx_at,'fxMode',s.fx_mode,'fxSource',s.fx_source,'policy',s.policy,'marketTargetCrc',round(target),'floorCrc',ceil(cost_floor)),'Actualización diaria automática');
      update listings set approved_price_crc=price where id=l.id;
      insert into activity_log(action,entity_id,details) values('daily_price_update',l.id,jsonb_build_object('before',l.approved_price_crc,'after',price,'releaseAt',p_release));
    end if;
    insert into daily_price_items values(p_release,l.id,identity_now,proof,l.approved_price_crc,price,reason,outcome);
  end loop;
  delete from daily_price_documents where release_at<p_release;
  delete from daily_price_releases where release_at<p_release-interval '30 days';
end $$;

create function daily_price_summary() returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  perform require_role(array['owner','reviewer','stock']);
  return (select jsonb_build_object('release',r.release_at,'automatic',r.automatic,
    'changed',count(i.listing_id) filter(where outcome in ('changed','applied')),
    'unchanged',count(i.listing_id) filter(where outcome='unchanged'),
    'review',count(i.listing_id) filter(where outcome='review'),
    'items',coalesce(jsonb_agg(jsonb_build_object('id',i.listing_id,'name',i.identity->>'name','set',i.identity->>'set','finish',i.identity->>'finish',
      'before',before_crc,'after',after_crc,'reason',reason,'source',i.proof#>>'{reference,sourceUrl}') order by i.identity->>'name',i.listing_id)
      filter(where outcome in ('review','changed','applied')),'[]'::jsonb))
    from daily_price_releases r left join daily_price_items i using(release_at)
    where r.release_at=(select max(release_at) from daily_price_releases) group by r.release_at);
end $$;
revoke all on function daily_price_identity(uuid),daily_price_inventory(uuid,integer),finish_daily_prices(timestamptz,jsonb,boolean,jsonb),latest_daily_price(uuid),daily_price_summary() from public,anon,authenticated;
grant execute on function daily_price_inventory(uuid,integer),finish_daily_prices(timestamptz,jsonb,boolean,jsonb),latest_daily_price(uuid),daily_price_summary() to service_role;
grant execute on function latest_daily_price(uuid),daily_price_summary() to authenticated;
do $patch$
declare definition text; original text=$guard$if report#>>'{variantSnapshot,identityVerified}'<>'true' or report#>>'{variantSnapshot,language}'<>'en'
  or report#>>'{variantSnapshot,treatment}'<>'standard'$guard$;
begin
 definition=pg_get_functiondef('public.checked_price_reference(uuid,uuid,text)'::regprocedure);
 if position(original in definition)=0 then raise exception 'Review changed variant guard'; end if;
 execute replace(definition,original,$guard$if report#>>'{variantSnapshot,identityVerified}'<>'true' or (
   (report#>>'{variantSnapshot,language}'<>'en' or report#>>'{variantSnapshot,treatment}'<>'standard')
   and not exists(select 1 from jsonb_array_elements(report->'references') r
     where r->>'id'=p_reference and (r-'freshness')=latest_daily_price(p_listing)->'reference'
       and (report#>>'{variantSnapshot,language}'='en' or r->>'sourceLanguage'='ja')))$guard$);
end $patch$;
notify pgrst,'reload schema';
commit;
