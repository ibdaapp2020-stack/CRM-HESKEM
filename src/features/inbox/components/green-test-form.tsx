"use client";

import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { sendGreenTestAction } from "@/features/inbox/whatsapp/green-test-action";

export function GreenTestForm() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        data.set("clientRequestId", crypto.randomUUID());
        setPending(true);
        setResult("");
        try {
          const sent = await sendGreenTestAction(data);
          setResult(sent.message);
          form.reset();
        } catch (error) {
          setResult(error instanceof Error ? error.message : "השליחה נכשלה");
        } finally {
          setPending(false);
        }
      }}
    >
      <Field label="מספר טלפון">
        <Input name="phone" type="tel" required placeholder="05XXXXXXXX" autoComplete="off" />
      </Field>
      <Field label="תוכן ההודעה">
        <Input name="body" required placeholder="עברית, ערבית أو English" />
      </Field>
      <Field label="קובץ (כתובת https, לא חובה)">
        <Input name="fileUrl" type="url" placeholder="https://…/file.pdf" />
      </Field>
      <Field label="שם הקובץ">
        <Input name="fileName" placeholder="document.pdf" />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "שולח…" : "שליחת הודעת בדיקה"}
      </Button>
      {result && <p className="text-sm text-muted">{result}</p>}
    </form>
  );
}
