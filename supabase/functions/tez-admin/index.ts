// Supabase Edge Function. No admin key is ever shipped in the application.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const validEmail = (v: unknown): v is string =>
  typeof v === "string" &&
  v.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
function temporaryPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return (
    "Tk!9" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  );
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST_REQUIRED" }, 405);
  const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply({ error: "AUTH_REQUIRED" }, 401);
  const url = Deno.env.get("SUPABASE_URL"),
    key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "SERVER_CONFIGURATION" }, 500);
  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const auth = await db.auth.getUser(token);
  if (auth.error || !auth.data.user)
    return reply({ error: "AUTH_REQUIRED" }, 401);
  const actor = auth.data.user.id;
  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 8192) return reply({ error: "REQUEST_TOO_LARGE" }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object") throw Error();
  } catch {
    return reply({ error: "INVALID_REQUEST" }, 400);
  }
  try {
    if (body.action === "change_password") {
      const password = body.password;
      const current = body.current_password;
      if (
        typeof current !== "string" ||
        !current ||
        current === password ||
        !auth.data.user.email
      )
        return reply({ error: "CURRENT_PASSWORD" }, 400);
      if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 72 ||
        !/[A-Za-z]/.test(password) ||
        !/[0-9]/.test(password)
      )
        return reply({ error: "PASSWORD_REQUIREMENTS" }, 400);
      // Reauthenticate separately: a still-valid JWT alone cannot replace a reset password.
      const anon = Deno.env.get("SUPABASE_ANON_KEY");
      if (!anon) return reply({ error: "SERVER_CONFIGURATION" }, 500);
      const verifying = createClient(url, anon, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const verified = await verifying.auth.signInWithPassword({
        email: auth.data.user.email,
        password: current,
      });
      if (verified.error || verified.data.user?.id !== actor)
        return reply({ error: "CURRENT_PASSWORD" }, 400);
      // Caller identity and current password verified. Never accept a target id for self-change.
      const changed = await db.auth.admin.updateUserById(actor, { password });
      if (changed.error) return reply({ error: "PASSWORD_CHANGE_FAILED" }, 400);
      const marked = await db.rpc("tk_password_changed", { p_user: actor });
      if (marked.error) return reply({ error: "PASSWORD_CHANGED_RETRY" }, 500);
      return reply({ ok: true });
    }
    if (body.action === "reset_password") {
      if (!uuid(body.store_id) || !uuid(body.user_id))
        return reply({ error: "INVALID_REQUEST" }, 400);
      const args = {
        p_actor: actor,
        p_store: body.store_id,
        p_user: body.user_id,
      };
      const check = await db.rpc("tk_can_reset", args);
      if (check.error || check.data !== true)
        return reply({ error: "ACCESS_DENIED" }, 403);
      // Mark first: if changing the password fails, user stays gated until reset is retried.
      const mark = await db.rpc("tk_mark_password_reset", args);
      if (mark.error) return reply({ error: "RESET_FAILED" }, 400);
      const temporary = temporaryPassword();
      const changed = await db.auth.admin.updateUserById(body.user_id, {
        password: temporary,
      });
      if (changed.error) return reply({ error: "RESET_FAILED_RETRY" }, 500);
      return reply({
        ok: true,
        temporary_password: temporary,
        email: changed.data.user.email,
      });
    }
    if (body.action !== "create_store" && body.action !== "create_cashier")
      return reply({ error: "UNKNOWN_ACTION" }, 400);
    if (!validEmail(body.email)) return reply({ error: "INVALID_EMAIL" }, 400);
    const email = body.email.trim().toLowerCase();
    const isStore = body.action === "create_store";
    if (isStore) {
      const admin = await db
        .from("tk_platform_admins")
        .select("user_id")
        .eq("user_id", actor)
        .maybeSingle();
      if (admin.error || !admin.data)
        return reply({ error: "ADMIN_REQUIRED" }, 403);
      if (
        typeof body.name !== "string" ||
        body.name.trim().length < 2 ||
        body.name.trim().length > 100 ||
        !Number.isInteger(body.days) ||
        Number(body.days) < 1 ||
        Number(body.days) > 366
      )
        return reply({ error: "INVALID_STORE" }, 400);
    } else {
      if (!uuid(body.store_id)) return reply({ error: "INVALID_REQUEST" }, 400);
      const owner = await db
        .from("tk_members")
        .select(
          "role,active,must_change_password,tk_stores!inner(active,valid_until)",
        )
        .eq("user_id", actor)
        .eq("store_id", body.store_id)
        .eq("role", "owner")
        .eq("active", true)
        .eq("must_change_password", false)
        .maybeSingle();
      const store = owner.data?.tk_stores as unknown as {
        active: boolean;
        valid_until: string;
      } | null;
      if (
        owner.error ||
        !owner.data ||
        !store?.active ||
        Date.parse(store.valid_until) <= Date.now()
      )
        return reply({ error: "OWNER_REQUIRED" }, 403);
    }
    const temporary = temporaryPassword();
    const created = await db.auth.admin.createUser({
      email,
      password: temporary,
      email_confirm: true,
    });
    if (created.error || !created.data.user)
      return reply({ error: "ACCOUNT_CREATE_FAILED_OR_EXISTS" }, 409);
    const user = created.data.user.id;
    const provision = isStore
      ? await db.rpc("tk_provision_store", {
          p_actor: actor,
          p_user: user,
          p_name: body.name,
          p_days: body.days,
        })
      : await db.rpc("tk_provision_cashier", {
          p_actor: actor,
          p_store: body.store_id,
          p_user: user,
        });
    if (provision.error) {
      // If SQL returned an error, remove only this newly created unassigned Auth user.
      // On an ambiguous result, do not delete a user with an existing membership.
      const member = await db
        .from("tk_members")
        .select("store_id")
        .eq("user_id", user)
        .limit(1);
      if (!member.error && member.data?.length === 0)
        await db.auth.admin.deleteUser(user);
      return reply({ error: "PROVISION_FAILED_CHECK_ADMIN" }, 500);
    }
    return reply({
      ok: true,
      email,
      temporary_password: temporary,
      store_id: isStore ? provision.data : body.store_id,
    });
  } catch {
    return reply({ error: "SERVER_ERROR" }, 500);
  }
});
