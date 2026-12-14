"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { systemHealthAction, type HealthCheck } from "@/features/health/actions";

function tone(state: HealthCheck["state"]) {
  if (state === "ok") return "green" as const;
  if (state === "bad") return "rose" as const;
  return "amber" as const;
}

function label(state: HealthCheck["state"]) {
  if (state === "ok") return "תקין";
  if (state === "bad") return "תקלה";
  return "חיצוני";
}

function when(value: string) {
  if (!value) return "טרם נבדק";
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(value));
}

export function HealthPanel() {
  const [checks, setChecks] = useState<HealthCheck[] | null>(null);
  const [checkedAt, setCheckedAt] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const started = useRef(false);

  function run() {
    setError("");
    start(async () => {
      try {
        const result = await systemHealthAction();
        setChecks(result.checks);
        setCheckedAt(result.checkedAt);
      } catch (caught) {
        setChecks(null);
        setError(caught instanceof Error ? caught.message.slice(0, 180) : "הבדיקה נכשלה");
      }
    });
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted">בדיקה אחרונה: {when(checkedAt)}</div>
        <Button type="button" onClick={run} disabled={pending}>
          {pending ? "בודק..." : "בדיקה חוזרת"}
        </Button>
      </div>
      {error && <Card className="border border-rose-400/40 p-4 text-sm">{error}</Card>}
      {!checks && !error && (
        <Card className="p-4 text-sm text-muted">הבדיקה רצה מול השרת. אין כאן נתוני דוגמה.</Card>
      )}
      {checks && (
        <div className="space-y-3">
          {checks.map((check) => (
            <Card key={check.name} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-medium">{check.name}</h2>
                <Badge tone={tone(check.state)}>{label(check.state)}</Badge>
              </div>
              <p className="text-sm">{check.detail}</p>
              <p className="text-xs text-muted">פעולה נדרשת: {check.action}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
