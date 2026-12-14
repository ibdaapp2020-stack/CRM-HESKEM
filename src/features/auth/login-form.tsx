"use client";

import { useState } from "react";
import { requestPasswordResetAction } from "@/features/auth/actions";
import { Button, Field, Input } from "@/components/ui";

export function LoginForm({
  next,
  labels,
}: {
  next: string;
  labels: { email: string; password: string; submit: string; remember: string; forgot: string; show: string; hide: string };
}) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <div className="space-y-4">
      <form action="/api/login" method="post" className="space-y-4" onSubmit={() => setPending(true)}>
        <input type="hidden" name="next" value={next} />
        <Field label={labels.email}>
          <Input name="email" type="email" required autoComplete="username" />
        </Field>
        <Field label={labels.password}>
          <div className="flex gap-2">
            <Input name="password" type={visible ? "text" : "password"} required autoComplete="current-password" />
            <button type="button" className="rounded-xl border border-line px-3 text-xs text-muted" onClick={() => setVisible((value) => !value)}>
              {visible ? labels.hide : labels.show}
            </button>
          </div>
        </Field>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="remember" value="yes" defaultChecked />
          {labels.remember}
        </label>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "..." : labels.submit}
        </Button>
      </form>
      <button type="button" className="text-xs text-cyan-2" onClick={() => setResetOpen((value) => !value)}>
        {labels.forgot}
      </button>
      {resetOpen && (
        <form action={requestPasswordResetAction} className="space-y-2">
          <Field label={labels.email}>
            <Input name="email" type="email" required />
          </Field>
          <Button type="submit" variant="outline" className="w-full">
            {labels.forgot}
          </Button>
        </form>
      )}
    </div>
  );
}
