import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** オープンリダイレクトを防ぐ：アプリ内の相対パスだけを許可 */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

export function initial(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

/**
 * 頭文字が同じ人がいるときだけ、2文字にして見分ける（「あおと」「あい」→「あお」「あい」）。
 * 重ならない人は今までどおり1文字。
 */
export function avatarLabels(people: { id: string; display_name: string }[]): Record<string, string> {
  const counts = new Map<string, number>();
  for (const p of people) counts.set(initial(p.display_name), (counts.get(initial(p.display_name)) ?? 0) + 1);
  const out: Record<string, string> = {};
  for (const p of people) {
    const first = initial(p.display_name);
    const chars = Array.from(p.display_name.trim());
    out[p.id] = (counts.get(first) ?? 0) > 1 && chars.length > 1 ? first + chars[1] : first;
  }
  return out;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

export function groupBy<T, K extends string>(items: T[], key: (t: T) => K): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const it of items) (out[key(it)] ??= []).push(it);
  return out;
}
