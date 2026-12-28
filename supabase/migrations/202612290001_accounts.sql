-- TEZKASSA 0.9. Fresh Supabase project. Safe to run again; does not remove stores or users.
begin;
create table if not exists public.tk_platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.tk_stores (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('TK-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  active boolean not null default true,
  valid_until timestamptz not null default now()+interval '30 days',
  device_key uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.tk_members (
  store_id uuid not null references public.tk_stores(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','cashier')),
  active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (store_id,user_id)
);
create index if not exists tk_members_user on public.tk_members(user_id);
alter table public.tk_platform_admins enable row level security;
alter table public.tk_stores enable row level security;
alter table public.tk_members enable row level security;
-- These tables are never directly accessible from an APK; only scoped RPCs below.
revoke all on public.tk_platform_admins,public.tk_stores,public.tk_members from public,anon,authenticated;
grant select,insert,update,delete on public.tk_platform_admins,public.tk_stores,public.tk_members to service_role;

create or replace function public.tk_access() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'admin',exists(select 1 from public.tk_platform_admins a where a.user_id=auth.uid()),
  'email',(select u.email from auth.users u where u.id=auth.uid()),
  'stores',coalesce((select jsonb_agg(jsonb_build_object(
    'id',s.id,'code',s.code,'name',s.name,'role',m.role,'active',s.active and m.active,
    'valid_until',s.valid_until,'must_change_password',m.must_change_password,'device_bound',s.device_key is not null
  ) order by s.name) from public.tk_members m join public.tk_stores s on s.id=m.store_id where m.user_id=auth.uid()),'[]'::jsonb)
 );
$$;

-- Device key is a 128-bit random identifier stored in SecureStore, not a password or a substitute for Auth.
-- Only an owner can initially bind one till device. Cashier must use that device in 0.9.
create or replace function public.tk_claim_device(p_store uuid,p_device uuid,p_claim boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.tk_stores%rowtype; m public.tk_members%rowtype;
begin
 if auth.uid() is null or p_device is null then return jsonb_build_object('allowed',false,'reason','AUTH'); end if;
 select * into m from public.tk_members where store_id=p_store and user_id=auth.uid();
 if not found or not m.active then return jsonb_build_object('allowed',false,'reason','MEMBER'); end if;
 select * into s from public.tk_stores where id=p_store for update;
 if not found or not s.active then return jsonb_build_object('allowed',false,'reason','STORE'); end if;
 if s.valid_until<=now() then return jsonb_build_object('allowed',false,'reason','EXPIRED'); end if;
 if m.must_change_password then return jsonb_build_object('allowed',false,'reason','PASSWORD'); end if;
 if s.device_key is null and p_claim and m.role='owner' then
   update public.tk_stores set device_key=p_device where id=s.id; s.device_key=p_device;
 end if;
 if s.device_key is null then return jsonb_build_object('allowed',false,'reason','UNBOUND'); end if;
 if s.device_key<>p_device then return jsonb_build_object('allowed',false,'reason','DEVICE'); end if;
 return jsonb_build_object('allowed',true,'id',s.id,'code',s.code,'name',s.name,'role',m.role,'valid_until',s.valid_until,'server_time',now());
end;
$$;

create or replace function public.tk_admin_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.tk_platform_admins where user_id=auth.uid()) then raise exception 'ADMIN_REQUIRED'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
  'id',s.id,'code',s.code,'name',s.name,'active',s.active,'valid_until',s.valid_until,'device_bound',s.device_key is not null,
  'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'email',u.email,'role',m.role,'active',m.active,'must_change_password',m.must_change_password) order by m.role desc,u.email) from public.tk_members m join auth.users u on u.id=m.user_id where m.store_id=s.id),'[]'::jsonb)
 ) order by s.created_at desc) from public.tk_stores s),'[]'::jsonb);
end;
$$;

create or replace function public.tk_admin_update_store(p_store uuid,p_active boolean default null,p_extend_days integer default 0,p_release boolean default false) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.tk_platform_admins where user_id=auth.uid()) then raise exception 'ADMIN_REQUIRED'; end if;
 if p_extend_days is null or p_extend_days<0 or p_extend_days>366 then raise exception 'INVALID_DAYS'; end if;
 update public.tk_stores set active=coalesce(p_active,active),
 valid_until=case when p_extend_days>0 then greatest(now(),valid_until)+make_interval(days=>p_extend_days) else valid_until end,
 device_key=case when p_release then null else device_key end where id=p_store;
 if not found then raise exception 'STORE_NOT_FOUND'; end if;
end;
$$;

create or replace function public.tk_is_owner(p_store uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tk_members m join public.tk_stores s on s.id=m.store_id
 where m.store_id=p_store and m.user_id=auth.uid() and m.role='owner' and m.active and not m.must_change_password and s.active and s.valid_until>now());
$$;

create or replace function public.tk_team(p_store uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.tk_is_owner(p_store) then raise exception 'OWNER_REQUIRED'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'email',u.email,'role',m.role,'active',m.active,'must_change_password',m.must_change_password) order by m.role desc,u.email) from public.tk_members m join auth.users u on u.id=m.user_id where m.store_id=p_store),'[]'::jsonb);
end;
$$;

create or replace function public.tk_cashier_active(p_store uuid,p_user uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.tk_is_owner(p_store) then raise exception 'OWNER_REQUIRED'; end if;
 update public.tk_members set active=p_active where store_id=p_store and user_id=p_user and role='cashier';
 if not found then raise exception 'CASHIER_NOT_FOUND'; end if;
end;
$$;

-- Internal provisioning is callable only by the trusted Edge Function's service role.
-- Actor is always derived from a server-verified JWT, never from the request body.
create or replace function public.tk_provision_store(p_actor uuid,p_user uuid,p_name text,p_days integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if not exists(select 1 from public.tk_platform_admins where user_id=p_actor) then raise exception 'ADMIN_REQUIRED'; end if;
 if p_days is null or p_days<1 or p_days>366 or p_name is null or char_length(btrim(p_name)) not between 2 and 100 then raise exception 'INVALID_STORE'; end if;
 insert into public.tk_stores(name,valid_until) values(btrim(p_name),now()+make_interval(days=>p_days)) returning id into sid;
 insert into public.tk_members(store_id,user_id,role,must_change_password) values(sid,p_user,'owner',true);
 return sid;
end;
$$;

create or replace function public.tk_provision_cashier(p_actor uuid,p_store uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.tk_members m join public.tk_stores s on s.id=m.store_id where m.store_id=p_store and m.user_id=p_actor and m.role='owner' and m.active and not m.must_change_password and s.active and s.valid_until>now()) then raise exception 'OWNER_REQUIRED'; end if;
 insert into public.tk_members(store_id,user_id,role,must_change_password) values(p_store,p_user,'cashier',true);
end;
$$;

create or replace function public.tk_password_changed(p_user uuid) returns void
language sql security definer set search_path='' as $$
 update public.tk_members set must_change_password=false where user_id=p_user;
$$;

-- Reset is intentionally restricted to platform admin -> owner, or owner -> cashier
-- and is not allowed for platform administrators.
create or replace function public.tk_can_reset(p_actor uuid,p_store uuid,p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.tk_platform_admins where user_id=p_user)
 and exists(select 1 from public.tk_members target where target.store_id=p_store and target.user_id=p_user
 and ( (target.role='owner' and exists(select 1 from public.tk_platform_admins where user_id=p_actor))
 or (target.role='cashier' and exists(select 1 from public.tk_members m join public.tk_stores s on s.id=m.store_id where m.store_id=p_store and m.user_id=p_actor and m.role='owner' and m.active and not m.must_change_password and s.active and s.valid_until>now())) ));
$$;
create or replace function public.tk_mark_password_reset(p_actor uuid,p_store uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.tk_can_reset(p_actor,p_store,p_user) then raise exception 'RESET_DENIED'; end if;
 update public.tk_members set must_change_password=true where user_id=p_user;
end;
$$;

-- Owner-only private cloud backup. This is snapshot backup, not multi-device sync.
create or replace function public.tk_can_backup(p_store text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tk_members m join public.tk_stores s on s.id=m.store_id
 where s.id::text=p_store and m.user_id=auth.uid() and m.role='owner' and m.active and not m.must_change_password);
$$;

revoke execute on function public.tk_access(), public.tk_claim_device(uuid,uuid,boolean), public.tk_admin_list(), public.tk_admin_update_store(uuid,boolean,integer,boolean), public.tk_is_owner(uuid), public.tk_team(uuid), public.tk_cashier_active(uuid,uuid,boolean), public.tk_can_backup(text), public.tk_provision_store(uuid,uuid,text,integer), public.tk_provision_cashier(uuid,uuid,uuid), public.tk_password_changed(uuid), public.tk_can_reset(uuid,uuid,uuid), public.tk_mark_password_reset(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.tk_access(), public.tk_claim_device(uuid,uuid,boolean), public.tk_admin_list(), public.tk_admin_update_store(uuid,boolean,integer,boolean), public.tk_team(uuid), public.tk_cashier_active(uuid,uuid,boolean), public.tk_can_backup(text) to authenticated;
grant execute on function public.tk_is_owner(uuid), public.tk_provision_store(uuid,uuid,text,integer), public.tk_provision_cashier(uuid,uuid,uuid), public.tk_password_changed(uuid), public.tk_can_reset(uuid,uuid,uuid), public.tk_mark_password_reset(uuid,uuid,uuid) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('tezkassa-backups','tezkassa-backups',false,6291456,array['application/octet-stream','application/x-sqlite3'])
on conflict(id) do update set public=false,file_size_limit=6291456,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists tk_backup_read on storage.objects;
drop policy if exists tk_backup_insert on storage.objects;
drop policy if exists tk_backup_update on storage.objects;
create policy tk_backup_read on storage.objects for select to authenticated using (
 bucket_id='tezkassa-backups' and array_length(storage.foldername(name),1)=1 and
 name=(storage.foldername(name))[1]||'/latest.sqlite' and public.tk_can_backup((storage.foldername(name))[1]));
create policy tk_backup_insert on storage.objects for insert to authenticated with check (
 bucket_id='tezkassa-backups' and array_length(storage.foldername(name),1)=1 and
 name=(storage.foldername(name))[1]||'/latest.sqlite' and public.tk_can_backup((storage.foldername(name))[1]));
create policy tk_backup_update on storage.objects for update to authenticated using (
 bucket_id='tezkassa-backups' and array_length(storage.foldername(name),1)=1 and
 name=(storage.foldername(name))[1]||'/latest.sqlite' and public.tk_can_backup((storage.foldername(name))[1]))
with check (bucket_id='tezkassa-backups' and array_length(storage.foldername(name),1)=1 and name=(storage.foldername(name))[1]||'/latest.sqlite' and public.tk_can_backup((storage.foldername(name))[1]));
commit;

-- Bootstrap ONLY after creating your own administrator in Authentication > Users:
-- insert into public.tk_platform_admins(user_id) select id from auth.users where lower(email)=lower('YOUR_REAL_EMAIL') on conflict do nothing;
