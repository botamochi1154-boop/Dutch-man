"use client";

import { useActionState, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert, Avatar } from "@/components/ui/misc";
import { updateProfile } from "@/lib/actions/account";
import { AVATAR_COLORS, AVATAR_PRESETS } from "@/lib/constants";
import type { FormState } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProfileForm({ name, color, iconKey }: { name: string; color: string; iconKey?: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, null);
  const [n, setN] = useState(name);
  const [c, setC] = useState(color);
  const [k, setK] = useState<string>(iconKey ?? "");
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="avatar_color" value={c} />
      <input type="hidden" name="avatar_key" value={k} />
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}
      <div className="flex items-center gap-4">
        <Avatar name={n || "?"} color={c} iconKey={k || null} size={56} />
        <Field label="表示名" htmlFor="display_name" className="flex-1">
          <Input id="display_name" name="display_name" value={n} onChange={(e) => setN(e.target.value)} maxLength={30} required />
        </Field>
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold text-ink">アイコン</p>
        <p className="mb-2.5 text-xs text-muted">頭文字のままか、記号を選べます。頭文字が同じ人がいるときは、自動で2文字になります。</p>
        <div className="grid grid-cols-6 gap-2.5">
          <button
            type="button"
            onClick={() => setK("")}
            aria-label="頭文字"
            aria-pressed={k === ""}
            className={cn("flex items-center justify-center rounded-full", k === "" && "ring-2 ring-offset-2 ring-ink/70")}
          >
            <Avatar name={n || "?"} color={c} size={44} />
          </button>
          {AVATAR_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setK(p.key)}
              aria-label={p.label}
              aria-pressed={k === p.key}
              className={cn("flex items-center justify-center rounded-full", k === p.key && "ring-2 ring-offset-2 ring-ink/70")}
            >
              <Avatar name={n || "?"} color={c} iconKey={p.key} size={44} />
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-ink">色</p>
        <div className="flex flex-wrap gap-2.5">
          {AVATAR_COLORS.map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => setC(col)}
              aria-label={`色 ${col}`}
              aria-pressed={c === col}
              className={cn("flex size-8 items-center justify-center rounded-full ring-offset-2", c === col && "ring-2 ring-ink/70")}
              style={{ backgroundColor: col }}
            >
              {c === col && <Check className="size-4 text-white" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </div>

      <Button type="submit" loading={pending}>
        保存
      </Button>
    </form>
  );
}
