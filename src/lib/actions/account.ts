"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toMessage } from "@/lib/errors";
import { callAccountFunction } from "@/lib/account-fn";
import { AVATAR_COLORS } from "@/lib/constants";
import type { ActionResult, FormState } from "@/lib/types";

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("display_name") ?? "").trim();
  const color = String(formData.get("avatar_color") ?? "");
  if (name.length < 1 || name.length > 30) return { error: "表示名は1〜30文字で入力してください。" };
  if (!AVATAR_COLORS.includes(color)) return { error: "アイコンの色を選んでください。" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: toMessage("NOT_AUTHENTICATED") };
  // 記号アイコン（avatar_key）は使わなくなったので、名前と色だけ保存する
  const { error } = await supabase.from("profiles").update({ display_name: name, avatar_color: color }).eq("id", data.user.id);
  if (error) return { error: toMessage(error) };
  revalidatePath("/", "layout");
  return { success: "プロフィールを保存しました。" };
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  if (error) return { ok: false, error: toMessage(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** 同じグループのメンバーに、6桁の再設定コードを出す（30分有効）。コードは本人に口頭などで伝えてもらう */
export async function issueResetCode(userId: string): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_reset_code", { p_user_id: userId });
  if (error) return { ok: false, error: toMessage(error) };
  return { ok: true, code: String(data) };
}

/**
 * メールアドレスを変える。確認メールは届かないため、いまのパスワードを入れ直してもらい、サーバーの関数で変える。
 */
export async function changeEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const newEmail = String(formData.get("new_email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return { error: "メールアドレスの形式が正しくありません。" };
  if (!password) return { error: "いまのパスワードを入れてください。" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { error: toMessage("NOT_AUTHENTICATED") };
  const err = await callAccountFunction({ action: "change_email", new_email: newEmail, password }, token);
  if (err) return { error: toMessage(err) };
  // 新しいメールアドレスでログインし直す（画面の表示も新しいアドレスになる）
  await supabase.auth.signInWithPassword({ email: newEmail, password });
  revalidatePath("/settings");
  return { success: `メールアドレスを ${newEmail.toLowerCase()} に変えました。次からはこのアドレスでログインしてください。` };
}
