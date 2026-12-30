"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { changeEmail } from "@/lib/actions/account";
import type { FormState } from "@/lib/types";

/**
 * メールアドレスの確認と変更。
 * 確認メールは届かない設定なので、いまのパスワードを入れ直してもらって変える（サーバーの関数で処理）。
 */
export function EmailForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeEmail, null);
  const [open, setOpen] = useState(false);
  return (
    <div className="px-5 py-3.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">メールアドレス（ログインに使います。他のメンバーには公開されません）</p>
          <p className="mt-0.5 break-all text-sm font-semibold text-ink">{email}</p>
        </div>
        {!open && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            変更
          </Button>
        )}
      </div>
      {state?.success && (
        <Alert tone="success" className="mt-3">
          {state.success}
        </Alert>
      )}
      {open && !state?.success && (
        <form action={action} className="mt-3 space-y-3">
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          <Field label="新しいメールアドレス" htmlFor="new_email">
            <Input id="new_email" name="new_email" type="email" autoComplete="email" inputMode="email" required />
          </Field>
          <Field label="いまのパスワード" htmlFor="current_password" hint="本人の確認のために入れてください">
            <Input id="current_password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" loading={pending}>
              変える
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              やめる
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
