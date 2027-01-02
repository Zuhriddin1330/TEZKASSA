import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
await db.exec(`
create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text not null);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,storage to authenticated,anon,service_role;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant select,insert,update on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:cardinality(string_to_array(name,'/'))-1]$$;
`);
const sql = readFileSync(
  new URL("./supabase/migrations/202612290001_accounts.sql", import.meta.url),
  "utf8",
);
await db.exec(sql);
await db.exec(sql);
const intakeSQL = readFileSync(new URL("./supabase/migrations/202701020001_intake.sql",import.meta.url),"utf8");
await db.exec(intakeSQL);await db.exec(intakeSQL);
const a = "00000000-0000-4000-8000-000000000001",
  o1 = "00000000-0000-4000-8000-000000000002",
  o2 = "00000000-0000-4000-8000-000000000003",
  c1 = "00000000-0000-4000-8000-000000000004",
  bad = "00000000-0000-4000-8000-000000000005",
  d1 = "10000000-0000-4000-8000-000000000001",
  d2 = "10000000-0000-4000-8000-000000000002";
for (const [id, email] of [
  [a, "admin@example.test"],
  [o1, "one@example.test"],
  [o2, "two@example.test"],
  [c1, "cash@example.test"],
  [bad, "none@example.test"],
])
  await db.query("insert into auth.users values($1,$2)", [id, email]);
await db.query("insert into public.tk_platform_admins values($1)", [a]);
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const service = async () => {
  await db.exec("reset role;set role service_role");
};
const user = async (id) => {
  await db.exec("reset role;set role authenticated");
  await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
};
const rpc = async (f, args = [], params = []) =>
  (await q("select public." + f + "(" + args.join(",") + ") value", params))[0]
    .value;
await service();
const s1 = await rpc(
  "tk_provision_store",
  ["$1", "$2", "$3", "$4"],
  [a, o1, "Market 1", 30],
);
const s2 = await rpc(
  "tk_provision_store",
  ["$1", "$2", "$3", "$4"],
  [a, o2, "Market 2", 30],
);
await assert.rejects(() =>
  rpc(
    "tk_provision_store",
    ["$1", "$2", "$3", "$4"],
    [bad, bad, "Forbidden", 30],
  ),
);
await rpc("tk_password_changed", ["$1"], [o1]);
await rpc("tk_password_changed", ["$1"], [o2]);
await rpc("tk_provision_cashier", ["$1", "$2", "$3"], [o1, s1, c1]);
await rpc("tk_password_changed", ["$1"], [c1]);
await user(a);
assert.equal((await rpc("tk_admin_list")).length, 2);
assert.equal((await rpc("tk_access")).admin, true);
await user(o1);
assert.equal((await rpc("tk_access")).stores[0].id, s1);
assert.equal((await rpc("tk_access")).stores.length, 1);
await assert.rejects(() => q("select * from public.tk_stores"));
await assert.rejects(() => rpc("tk_admin_list"));
await assert.rejects(() =>
  rpc("tk_provision_store", ["$1", "$2", "$3", "$4"], [o1, bad, "Hacked", 30]),
);
await assert.rejects(() => rpc("tk_password_changed", ["$1"], [o1]));
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "true"], [s2, d1])).allowed,
  false,
);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "true"], [s1, d1])).allowed,
  true,
);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "true"], [s1, d2])).reason,
  "DEVICE",
);
assert.equal((await rpc("tk_team", ["$1"], [s1])).length, 2);
await assert.rejects(()=>rpc("tk_ai_reserve",["$1","$2","$3"],[o1,s1,d1]));
await service();
assert.equal(await rpc("tk_ai_reserve",["$1","$2","$3"],[c1,s1,d1]),false);
assert.equal(await rpc("tk_ai_reserve",["$1","$2","$3"],[o1,s2,d1]),false);
assert.equal(await rpc("tk_ai_reserve",["$1","$2","$3"],[o1,s1,d2]),false);
assert.equal(await rpc("tk_ai_reserve",["$1","$2","$3"],[o1,s1,d1]),true);
assert.equal(await rpc("tk_ai_reserve",["$1","$2","$3"],[o1,s1,d1]),false);
await q("insert into tk_catalog_items(code,name,approved) values('12345678','Fanta',true),('12345679','Fanta private',false)");
await user(o1);
assert.equal((await q("select * from tk_catalog_search($1,$2)",[s1,"Fanta"])).length,1);
assert.equal((await q("select * from tk_catalog_search($1,$2)",[s2,"Fanta"])).length,0);

await assert.rejects(() => rpc("tk_team", ["$1"], [s2]));
assert.equal(await rpc("tk_can_backup", ["$1"], [s1]), true);
assert.equal(await rpc("tk_can_backup", ["$1"], [s2]), false);
await q(
  "insert into storage.objects(bucket_id,name) values('tezkassa-backups',$1)",
  [s1 + "/latest.sqlite"],
);
await assert.rejects(() =>
  q(
    "insert into storage.objects(bucket_id,name) values('tezkassa-backups',$1)",
    [s2 + "/latest.sqlite"],
  ),
);
assert.equal((await q("select name from storage.objects")).length, 1);
await user(c1);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "true"], [s1, d1])).role,
  "cashier",
);
assert.equal(await rpc("tk_can_backup", ["$1"], [s1]), false);
assert.equal((await q("select name from storage.objects")).length, 0);
await assert.rejects(() => rpc("tk_team", ["$1"], [s1]));
await user(o2);
assert.equal((await q("select name from storage.objects")).length, 0);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "true"], [s2, d2])).allowed,
  true,
);
await user(o1);
await rpc("tk_cashier_active", ["$1", "$2", "false"], [s1, c1]);
await user(c1);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "false"], [s1, d1])).reason,
  "MEMBER",
);
await user(a);
await rpc("tk_admin_update_store", ["$1", "false", "0", "false"], [s1]);
await user(o1);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "false"], [s1, d1])).reason,
  "STORE",
);
await user(a);
await rpc("tk_admin_update_store", ["$1", "true", "30", "true"], [s1]);
await user(o1);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "false"], [s1, d1])).reason,
  "UNBOUND",
);
await service();
assert.equal(
  await rpc("tk_can_reset", ["$1", "$2", "$3"], [o2, s1, c1]),
  false,
);
assert.equal(await rpc("tk_can_reset", ["$1", "$2", "$3"], [a, s1, o1]), true);
await rpc("tk_mark_password_reset", ["$1", "$2", "$3"], [a, s1, o1]);
await user(o1);
assert.equal(
  (await rpc("tk_claim_device", ["$1", "$2", "true"], [s1, d1])).reason,
  "PASSWORD",
);
await db.close();
console.log(
  "OK: PostgreSQL schema/RPC isolation, admin permissions, owner/cashier roles, device binding, expiry/revocation, private backup RLS",
);
