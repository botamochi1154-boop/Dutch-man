// WariNote：メールを使わないアカウント操作（Supabase Edge Function「account」）
// - reset       : 同じグループのメンバーが出した6桁の再設定コードを確かめて、パスワードを変える（ログイン前）
// - change_email: ログイン中の本人が、いまのパスワードを入れ直してメールアドレスを変える
//                 （確認メールは届かないので、管理APIで確認済みとして変える）
// 秘密のキーは Supabase がこの関数の環境変数として渡すもので、ブラウザにもリポジトリにも出ない。
// WariNote のサーバー（Next.js のサーバー処理）から呼ぶ。
import { createClient } from "jsr:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://dutch-man.botamochi-1154.workers.dev", "http://localhost:3000"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function secretKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  return keys.default ?? Object.values(keys)[0];
}

function publicKey(): string {
  const legacy = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacy) return legacy;
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
  return keys.default ?? Object.values(keys)[0];
}

Deno.serve(async (req) => {
  const headers = { ...cors(req), "Content-Type": "application/json" };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply(405, { error: "METHOD_NOT_ALLOWED" });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "BAD_REQUEST" });
  }
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

  if (body.action === "reset") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const code = String(body.code ?? "").replace(/\D/g, "");
    if (!EMAIL_RE.test(email) || email.length > 254) return reply(400, { error: "INVALID_EMAIL" });
    if (password.length < 8 || password.length > 72) return reply(400, { error: "WEAK_PASSWORD" });
    if (code.length !== 6) return reply(400, { error: "INVALID_RESET_CODE" });
    const { data: userId, error: rpcErr } = await admin.rpc("consume_reset_code", { p_email: email, p_code: code });
    if (rpcErr) return reply(500, { error: "SERVER_ERROR" });
    if (!userId) return reply(400, { error: "INVALID_RESET_CODE" });
    const { error } = await admin.auth.admin.updateUserById(userId as string, { password });
    if (error) {
      const weak = (error as { code?: string }).code === "weak_password";
      return reply(weak ? 400 : 500, { error: weak ? "WEAK_PASSWORD" : "SERVER_ERROR" });
    }
    return reply(200, { ok: true });
  }

  if (body.action === "change_email") {
    // ログイン中の本人であること
    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
    if (whoErr || !who.user?.email) return reply(401, { error: "NOT_AUTHENTICATED" });
    const newEmail = String(body.new_email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!EMAIL_RE.test(newEmail) || newEmail.length > 254) return reply(400, { error: "INVALID_EMAIL" });
    if (newEmail === who.user.email.toLowerCase()) return reply(400, { error: "SAME_EMAIL" });
    // いまのパスワードを確かめる（ほかの人が開きっぱなしの画面から変えられないように）
    const check = createClient(url, publicKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: pwErr } = await check.auth.signInWithPassword({ email: who.user.email, password });
    if (pwErr) return reply(400, { error: "WRONG_PASSWORD" });
    const { error } = await admin.auth.admin.updateUserById(who.user.id, { email: newEmail, email_confirm: true });
    if (error) {
      const code = (error as { code?: string }).code ?? "";
      if (code === "email_exists" || /already been registered|already exists/i.test(error.message)) return reply(409, { error: "EMAIL_TAKEN" });
      if (code === "email_address_invalid") return reply(400, { error: "INVALID_EMAIL" });
      return reply(500, { error: "SERVER_ERROR" });
    }
    return reply(200, { ok: true });
  }

  return reply(400, { error: "BAD_REQUEST" });
});
