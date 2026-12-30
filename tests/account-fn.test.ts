import { test } from "node:test";
import assert from "node:assert/strict";
import { callAccountFunction } from "../src/lib/account-fn";
import { toMessage } from "../src/lib/errors";

// テスト用のダミー設定（本物のキーではない）。設定は呼ぶときに読まれる
process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_ANON_KEY = "test-anon-key";

type Call = { url: string; init: RequestInit };
function mockFetch(respond: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const c = { url: String(url), init };
    calls.push(c);
    return respond(c);
  }) as typeof fetch;
  return calls;
}

test("再設定：Edge Function「account」に、公開キーだけで送る", async () => {
  const calls = mockFetch(() => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  const err = await callAccountFunction({ action: "reset", email: "a@example.com", code: "123456", password: "abcdefgh" });
  assert.equal(err, null);
  assert.equal(calls[0].url, "https://example.supabase.co/functions/v1/account");
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h.apikey, "test-anon-key");
  assert.equal(h.Authorization, "Bearer test-anon-key");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { action: "reset", email: "a@example.com", code: "123456", password: "abcdefgh" });
});

test("メールの変更：ログイン中の利用者のトークンを付けて送る", async () => {
  const calls = mockFetch(() => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  await callAccountFunction({ action: "change_email", new_email: "b@example.com", password: "x" }, "user-jwt");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer user-jwt");
});

test("関数が返したエラーコードをそのまま返す（画面で日本語にする）", async () => {
  mockFetch(() => new Response(JSON.stringify({ error: "INVALID_RESET_CODE" }), { status: 400 }));
  assert.equal(await callAccountFunction({ action: "reset" }), "INVALID_RESET_CODE");
  mockFetch(() => new Response("not json", { status: 500 }));
  assert.equal(await callAccountFunction({ action: "reset" }), "SERVER_ERROR");
  mockFetch(() => {
    throw new TypeError("fetch failed");
  });
  assert.equal(await callAccountFunction({ action: "reset" }), "NETWORK_ERROR");
});

test("エラーコードは利用者向けの日本語になる", () => {
  for (const code of ["INVALID_RESET_CODE", "SELF_RESET", "NOT_GROUP_MEMBER", "WRONG_PASSWORD", "EMAIL_TAKEN", "SAME_EMAIL", "NETWORK_ERROR"]) {
    const m = toMessage(code);
    assert.match(m, /[\u3040-\u30ff\u4e00-\u9fff]/, code);
    assert.doesNotMatch(m, /時間をおいてもう一度お試しください。$/, `${code} が汎用のエラー文になっている`);
  }
});
