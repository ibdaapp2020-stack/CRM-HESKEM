"use client";

import { useState } from "react";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { AUTOMATIONS, STARTER_TEMPLATES } from "@/features/inbox/whatsapp/catalog";
import {
  cancelScheduledWhatsAppAction,
  createScheduledWhatsAppAction,
  runDueWhatsAppAction,
  importWhatsAppContactsAction,
  saveStarterTemplateAction,
  syncWhatsAppHistoryAction,
  toggleAutomationAction,
  whatsAppHealthAction,
  whatsAppQrAction,
} from "@/features/inbox/whatsapp/desk-actions";
import { sendWhatsAppBatchAction } from "@/features/inbox/whatsapp/green-test-action";

type Lead = { id: string; name: string; phone: string; optIn: boolean; stage: string };
type Scheduled = { id: string; phone: string; body: string; status: string; runAt: string };
type Check = { name: string; state: string; detail: string };

const SECTIONS = [
  ["overview", "סקירה"],
  ["chats", "שיחות"],
  ["contacts", "אנשי קשר"],
  ["lists", "רשימות תפוצה"],
  ["campaigns", "קמפיינים"],
  ["templates", "תבניות"],
  ["scheduled", "מתוזמנות"],
  ["automations", "אוטומציות"],
  ["reports", "דוחות"],
  ["settings", "חיבור"],
  ["logs", "תקלות"],
] as const;

export function WhatsAppDesk({
  children,
  leads,
  sentToday,
  receivedToday,
  unread,
  failed,
  scheduled,
  automations,
  lastError,
  lastWebhook,
  connected,
}: {
  children: React.ReactNode;
  leads: Lead[];
  sentToday: number;
  receivedToday: number;
  unread: number;
  failed: number;
  scheduled: Scheduled[];
  automations: { id: string; enabled: boolean }[];
  lastError: string;
  lastWebhook: string;
  connected: boolean;
}) {
  const [section, setSection] = useState<(typeof SECTIONS)[number][0]>("chats");
  const [notice, setNotice] = useState("");
  const [checks, setChecks] = useState<Check[]>([]);
  const [qr, setQr] = useState("");
  const enabled = new Map(automations.map((item) => [item.id, item.enabled]));
  const opted = leads.filter((lead) => lead.optIn && lead.phone);

  return (
    <div className="space-y-3">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs ${section === id ? "bg-cyan text-navy" : "bg-navy-3 text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {notice && <p className="text-sm text-muted">{notice}</p>}
      {section === "chats" && children}
      {section === "overview" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="נשלחו היום" value={sentToday} />
          <Stat label="התקבלו היום" value={receivedToday} />
          <Stat label="לא נקראו" value={unread} />
          <Stat label="נכשלו" value={failed} />
          <Card className="col-span-2 p-4 text-sm text-muted lg:col-span-4">
            {connected ? "GREEN API מורשה בשרת הזה." : "GREEN API לא מוגדר בשרת הזה, ולכן אי אפשר לשלוח."}
            {lastWebhook ? ` Webhook אחרון: ${lastWebhook}` : " עדיין אין Webhook שמור."}
          </Card>
        </div>
      )}
      {section === "contacts" && (
        <div className="space-y-3">
          <People leads={leads} empty="אין לקוחות עם טלפון ביומן." />
          <Card className="space-y-3 p-4">
            <form
              className="space-y-3"
              onSubmit={async (event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                if (data.get("confirm") !== "yes") {
                  setNotice("היבוא לא בוצע. צריך לאשר אותו.");
                  return;
                }
                try {
                  const result = await importWhatsAppContactsAction(data);
                  setNotice(`נוספו ${result.created}. דולגו ${result.skipped} כפילויות או מספרים לא תקינים. לא מוזגו לקוחות.`);
                } catch (error) {
                  setNotice(error instanceof Error ? error.message : "היבוא נכשל");
                }
              }}
            >
              <Field label="ייבוא CSV: שם,טלפון">
                <Textarea name="csv" rows={4} placeholder={"שם,טלפון\nלקוח,0501234567"} />
              </Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" /> אני מאשר יצירת לקוחות חדשים בלבד</label>
              <Button type="submit" variant="outline">ייבוא אחרי בדיקה</Button>
            </form>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={async (event) => {
                event.preventDefault();
                try {
                  const result = await syncWhatsAppHistoryAction(new FormData(event.currentTarget));
                  setNotice(`נשמרו ${result.stored} הודעות מתוך ${result.seen}.`);
                } catch (error) {
                  setNotice(error instanceof Error ? error.message : "הסנכרון נכשל");
                }
              }}
            >
              <Field label="סנכרון היסטוריה ללקוח קיים"><Input name="phone" required /></Field>
              <Button type="submit" variant="outline">סנכרון</Button>
            </form>
          </Card>
        </div>
      )}
      {section === "lists" && <People leads={opted} empty="אין נמענים עם תג whatsapp_opt_in." />}
      {section === "campaigns" && (
        <Card className="space-y-3 p-4">
          <p className="text-sm text-muted">שליחה רק לנמענים שאישרו, ורק אחרי סימון האישור. {opted.length} נמענים מאושרים.</p>
          <form
            className="space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              if (data.get("confirm") !== "yes") {
                setNotice("הקמפיין לא נשלח. צריך לאשר את השליחה.");
                return;
              }
              data.set("mode", "optin");
              data.set("clientRequestId", crypto.randomUUID());
              try {
                const result = await sendWhatsAppBatchAction(data);
                setNotice(result.message);
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "השליחה נכשלה");
              }
            }}
          >
            <Textarea name="body" rows={4} required placeholder="תוכן ההודעה" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" /> אני מאשר שליחה לרשימה המאושרת</label>
            <Button type="submit">שליחת קמפיין</Button>
          </form>
        </Card>
      )}
      {section === "templates" && (
        <div className="grid gap-3 md:grid-cols-2">
          {STARTER_TEMPLATES.map((item) => (
            <Card key={item.key} className="space-y-2 p-4 text-sm">
              <div className="font-medium">{item.title}</div>
              <p className="text-muted">{item.body}</p>
              <form action={saveStarterTemplateAction}>
                <input type="hidden" name="key" value={item.key} />
                <input type="hidden" name="title" value={item.title} />
                <input type="hidden" name="body" value={item.body} />
                <Button type="submit" variant="outline">שמירה במערכת</Button>
              </form>
            </Card>
          ))}
        </div>
      )}
      {section === "scheduled" && (
        <Card className="space-y-3 p-4">
          <form
            className="grid gap-3 md:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              try {
                await createScheduledWhatsAppAction(new FormData(event.currentTarget));
                setNotice("ההודעה נשמרה לתזמון. היא לא נשלחה עכשיו.");
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "השמירה נכשלה");
              }
            }}
          >
            <Field label="טלפון"><Input name="phone" required /></Field>
            <Field label="מועד"><Input name="runAt" type="datetime-local" required /></Field>
            <div className="md:col-span-2"><Textarea name="body" rows={3} required /></div>
            <Button type="submit">שמירת תזמון</Button>
          </form>
          <form action={runDueWhatsAppAction}><Button type="submit" variant="outline">הרץ הודעות שהגיע זמנן</Button></form>
          {scheduled.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{item.phone} · {item.status} · {item.runAt}</span>
              {item.status === "scheduled" && (
                <form action={cancelScheduledWhatsAppAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <Button type="submit" variant="ghost">ביטול</Button>
                </form>
              )}
            </div>
          ))}
        </Card>
      )}
      {section === "automations" && (
        <div className="grid gap-3 md:grid-cols-2">
          {AUTOMATIONS.map((item) => (
            <Card key={item.id} className="space-y-2 p-4 text-sm">
              <div className="font-medium">{item.title}</div>
              <p className="text-muted">{item.detail}</p>
              <form action={toggleAutomationAction}>
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="enabled" value={enabled.get(item.id) ? "no" : "yes"} />
                <Button type="submit" variant="outline">{enabled.get(item.id) ? "כיבוי" : "הפעלה"}</Button>
              </form>
            </Card>
          ))}
        </div>
      )}
      {section === "reports" && (
        <Card className="p-4 text-sm text-muted">
          היום נשלחו {sentToday} והתקבלו {receivedToday}. לא נקראו {unread}. נכשלו {failed}. מתוזמנות פתוחות {scheduled.filter((item) => item.status === "scheduled").length}. אין אחוזי מסירה כשאין אירועי סטטוס מהספק.
        </Card>
      )}
      {section === "settings" && (
        <Card className="space-y-3 p-4">
          <Button
            type="button"
            onClick={async () => {
              try {
                const result = await whatsAppHealthAction();
                setChecks(result.checks);
                setNotice(`נבדק ב-${result.checkedAt}`);
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "הבדיקה נכשלה");
              }
            }}
          >
            בדיקת תקינות מלאה
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                const result = await whatsAppQrAction();
                setQr(result.image);
                setNotice(result.detail);
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "בדיקת QR נכשלה");
              }
            }}
          >
            QR לחיבור מחדש
          </Button>
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="QR" className="h-48 w-48" />
          )}
          {checks.map((check) => (
            <div key={check.name} className="text-sm">
              <span className="font-medium">{check.name}</span> · {check.state} · {check.detail}
            </div>
          ))}
        </Card>
      )}
      {section === "logs" && <Card className="p-4 text-sm text-muted">{lastError || "אין שגיאת WhatsApp שמורה."}</Card>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <Card className="p-4"><div className="text-2xl font-bold text-cyan-2">{value}</div><div className="text-xs text-muted">{label}</div></Card>;
}

function People({ leads, empty }: { leads: Lead[]; empty: string }) {
  if (leads.length === 0) return <Card className="p-4 text-sm text-muted">{empty}</Card>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[520px] text-start text-sm">
        <tbody>
          {leads.map((lead) => (
            <tr key={lead.id} className="border-t border-line">
              <td className="p-3">{lead.name || "ללא שם"}</td>
              <td className="p-3">{lead.phone}</td>
              <td className="p-3">{lead.stage}</td>
              <td className="p-3">{lead.optIn ? "אישר" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
