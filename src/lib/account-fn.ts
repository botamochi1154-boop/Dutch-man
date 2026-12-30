import { getSupabaseConfig } from "@/lib/env";

/**
 * Supabase の Edge Function「account」を呼ぶ（メールを使わないアカウント操作）。
 * 秘密のキーは関数側だけが持つ。ここで渡すのは公開してよいキーと、必要ならログイン中の利用者のトークン。
 * 戻り値は関数が返したエラーコード（成功なら null）。
 */
export async function callAccountFunction(body: Record<string, string>, accessToken?: string): Promise<string | null> {
  const { url, anonKey } = getSupabaseConfig();
  try {
    const res = await fetch(`${url}/functions/v1/account`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
        Authorization: `Bearer ${accessToken ?? anonKey}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (res.ok) return null;
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    return json?.error ?? "SERVER_ERROR";
  } catch {
    return "NETWORK_ERROR";
  }
}
