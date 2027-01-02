-- Additive migration; old shops, identities and backups preserved.
begin;
create table if not exists public.tk_ai_usage (
 store_id uuid not null references public.tk_stores(id) on delete cascade,
 day date not null, requests integer not null check(requests between 1 and 25),
 last_at timestamptz not null, primary key(store_id,day)
);
alter table public.tk_ai_usage enable row level security;
revoke all on public.tk_ai_usage from public,anon,authenticated;
grant select,insert,update,delete on public.tk_ai_usage to service_role;
-- Only the server may reserve an AI call; owner, active subscription, bound till device.
create or replace function public.tk_ai_reserve(p_actor uuid,p_store uuid,p_device uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare accepted integer;
begin
 if not exists(select 1 from public.tk_members m join public.tk_stores s on s.id=m.store_id
 where m.user_id=p_actor and m.store_id=p_store and m.role='owner' and m.active
 and not m.must_change_password and s.active and s.valid_until>now() and s.device_key=p_device) then return false; end if;
 insert into public.tk_ai_usage(store_id,day,requests,last_at)
 values(p_store,(now() at time zone 'Asia/Tashkent')::date,1,now())
 on conflict(store_id,day) do update set requests=public.tk_ai_usage.requests+1,last_at=now()
 where public.tk_ai_usage.requests<25 and public.tk_ai_usage.last_at<now()-interval '8 seconds'
 returning requests into accepted;
 return accepted is not null;
end $$;
revoke execute on function public.tk_ai_reserve(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.tk_ai_reserve(uuid,uuid,uuid) to service_role;
-- Curated catalogue: no store stock, price, costs, owner photos or other private data.
create table if not exists public.tk_catalog_items (
 code text primary key check(code ~ '^[0-9]{8,14}$'), name text not null check(char_length(btrim(name)) between 1 and 120),
 category text not null default '' check(char_length(category)<=50),
 approved boolean not null default false
);
alter table public.tk_catalog_items enable row level security;
revoke all on public.tk_catalog_items from public,anon,authenticated;
grant select,insert,update,delete on public.tk_catalog_items to service_role;
create or replace function public.tk_catalog_search(p_store uuid,p_query text)
returns table(code text,name text,category text) language sql stable security definer set search_path='' as $$
 select c.code,c.name,c.category from public.tk_catalog_items c
 where public.tk_is_owner(p_store) and c.approved and char_length(btrim(p_query)) between 2 and 100
 and (position(lower(btrim(p_query)) in lower(c.name))>0 or position(btrim(p_query) in c.code)>0)
 order by c.name limit 40
$$;
revoke execute on function public.tk_catalog_search(uuid,text) from public,anon,authenticated;
grant execute on function public.tk_catalog_search(uuid,text) to authenticated;
commit;
