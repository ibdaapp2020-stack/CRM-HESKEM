"use client";

import { useState } from "react";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { createScheduledWhatsAppAction } from "@/features/inbox/whatsapp/desk-actions";
import { removeWhatsAppOptInAction, sendWhatsAppBatchAction } from "@/features/inbox/whatsapp/green-test-action";

type Person = { id: string; name: string; phone: string; optIn: boolean };

export function NewWhatsAppMessage({ leads, initialPhone = "" }: { leads: Person[]; initialPhone?: string }) {
  const [open, setOpen] = useState(Boolean(initialPhone));
  const [mode, setMode] = useState("phone");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  const opted = leads.filter((lead) => lead.optIn && lead.phone);

  return (
    <div className="space-y-2">
      <Button type="button" className="w-full" onClick={() => setOpen((value) => !value)}>
        הודעה חדשה
      </Button>
      {open && (
        <form
          className="space-y-2 rounded-xl border border-line p-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            const data = new FormData(event.currentTarget);
            data.set("mode", mode);
            data.set("clientRequestId", crypto.randomUUID());
            if (mode === "optin" && data.get("confirm") !== "yes") {
              setResult("הרשימה לא נשלחה. צריך לאשר שליחה לנמענים שאישרו.");
              return;
            }
            setPending(true);
            setResult("");
            try {
              if (mode === "phone" && String(data.get("runAt") || "")) {
                await createScheduledWhatsAppAction(data);
                setResult("ההודעה נשמרה לתזמון ולא נשלחה עכשיו.");
                return;
              }
              const sent = await sendWhatsAppBatchAction(data);
              setResult(sent.message);
            } catch (error) {
              setResult(error instanceof Error ? error.message : "השליחה נכשלה");
            } finally {
              setPending(false);
            }
          }}
        >
          <div className="flex flex-wrap gap-1">
            {[
              ["phone", "מספר"],
              ["selected", "לקוחות"],
              ["optin", "רשימת תפוצה"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`rounded-full px-2 py-1 text-xs ${mode === id ? "bg-cyan text-navy" : "bg-navy-3 text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === "phone" && (
            <Field label="טלפון">
              <Input name="phone" type="tel" required placeholder="05XXXXXXXX" defaultValue={initialPhone} />
            </Field>
          )}
          {mode === "selected" && (
            <div className="max-h-36 space-y-1 overflow-y-auto text-xs">
              {leads.filter((lead) => lead.phone).map((lead) => (
                <label key={lead.id} className="flex items-center gap-2">
                  <input type="checkbox" name="leadId" value={lead.id} />
                  <span>{lead.name || lead.phone}</span>
                </label>
              ))}
            </div>
          )}
          {mode === "optin" && (
            <p className="text-xs text-muted">
              {opted.length
                ? `יישלח ל-${opted.length} נמענים עם התג whatsapp_opt_in, הודעה אחרי הודעה.`
                : "אין נמענים מאושרים. מוסיפים את התג whatsapp_opt_in ללקוח."}
            </p>
          )}
          <Textarea name="body" rows={3} required placeholder="עברית, ערבית או English" />
          <Input name="fileUrl" type="url" placeholder="https://…/file.pdf (לא חובה)" />
          <Input name="fileName" placeholder="שם הקובץ" />
          {mode === "phone" && <Field label="תזמון, לא חובה"><Input name="runAt" type="datetime-local" /></Field>}
          {mode === "optin" && <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="confirm" value="yes" /> אני מאשר שליחה לרשימה</label>}
          <Button type="submit" disabled={pending}>
            {pending ? "שולח…" : "שליחה"}
          </Button>
          {mode === "optin" && opted.length > 0 && (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={async () => {
                const data = new FormData();
                for (const lead of opted) data.append("leadId", lead.id);
                const removed = await removeWhatsAppOptInAction(data);
                setResult(removed.message);
              }}
            >
              הסרה מרשימת התפוצה
            </Button>
          )}
          {result && <p className="text-xs text-muted">{result}</p>}
        </form>
      )}
    </div>
  );
}
