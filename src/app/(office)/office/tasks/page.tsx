import Link from "next/link";
import { Button, Card, Field, Input } from "@/components/ui";
import { completeAppointmentAction, createOfficeAppointmentAction } from "@/features/tasks/actions";
import { listAppointments, listLeads } from "@/services/firestore/crm";
import { formatDateTime } from "@/lib/utils";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const [appointments, leads] = await Promise.all([listAppointments(), listLeads()]);
  const names = new Map(leads.map((lead) => [String(lead.id), String(lead.fullName || "")]));
  const recent = leads.slice(0, 40);
  const now = new Date();
  const rows = appointments.map((item) => {
    const when = new Date(String(item.scheduledAt || item.createdAt || ""));
    const time = when.getTime();
    return { ...item, time, overdue: !item.completed && !Number.isNaN(time) && time < now.getTime() };
  });
  const visible = view === "calendar" ? rows.filter((item) => !Number.isNaN(item.time)) : rows;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">{view === "calendar" ? "יומן" : "משימות ופגישות"}</h1>
        <p className="text-sm text-muted">פגישות שמורות במערכת. אין כאן אירועים מדומים.</p>
      </div>
      <Card className="grid gap-3 p-4 md:grid-cols-4">
        <form action={createOfficeAppointmentAction} className="contents">
          <Field label="לקוח שעודכן לאחרונה">
            <select name="leadId" required className="w-full rounded-xl border border-line bg-navy px-3 py-2 text-sm">
              <option value="">בחרו לקוח</option>
              {recent.map((lead) => (
                <option key={String(lead.id)} value={String(lead.id)}>{String(lead.fullName || lead.phone || lead.id)}</option>
              ))}
            </select>
          </Field>
          <Field label="כותרת">
            <Input name="title" required />
          </Field>
          <Field label="מועד">
            <Input name="scheduledAt" type="datetime-local" required />
          </Field>
          <div className="flex items-end">
            <Button type="submit">שמור</Button>
          </div>
        </form>
      </Card>
      <div className="space-y-2">
        {visible.length === 0 && <p className="text-sm text-muted">אין פגישות שמורות.</p>}
        {visible.map((item) => (
          <Card key={String(item.id)} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
            <div>
              <div className="font-medium">{String(item.title || "פגישה")}</div>
              <div className="text-xs text-muted">
                {item.leadId ? (
                  <Link href={`/office/leads/${item.leadId}`} className="text-cyan-2">{names.get(String(item.leadId)) || "לקוח"}</Link>
                ) : "בלי לקוח"}
                {" · "}
                {Number.isNaN(item.time) ? "בלי מועד" : formatDateTime(new Date(item.time))}
                {item.overdue ? " · באיחור" : ""}
                {item.completed ? " · הושלם" : ""}
              </div>
            </div>
            {!item.completed && (
              <form action={completeAppointmentAction}>
                <input type="hidden" name="id" value={String(item.id)} />
                <Button type="submit" variant="outline">סמן כבוצע</Button>
              </form>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
