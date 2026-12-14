import { InboxLive } from "@/features/inbox/components/inbox-live";
import { UnifiedInbox } from "@/features/inbox/components/unified-inbox";
import { WhatsAppAccountCard } from "@/features/inbox/components/whatsapp-account-card";
import { WhatsAppDesk } from "@/features/inbox/components/whatsapp-desk";
import { getStoredWhatsAppAccount } from "@/features/inbox/whatsapp/account";
import { AUTOMATIONS, automationKey } from "@/features/inbox/whatsapp/catalog";
import { greenConfigured } from "@/features/inbox/whatsapp/green-api";
import {
  getSetting,
  listConversationAssignments,
  listDocuments,
  listInternalNotes,
  listLeads,
  listProjects,
  listScheduledMessages,
  listStaffUsers,
} from "@/services/firestore/crm";
import { getWhatsAppLastError, listInbox } from "@/services/database";

function jerusalemDay(value: unknown) {
  const date = new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; phone?: string }>;
}) {
  const { c, phone } = await searchParams;
  const [[conversations, templates], account, errorRow, notes, documents, projects, staff, assignments, leadRows, scheduledRows, lastWebhook] = await Promise.all([
    listInbox(),
    getStoredWhatsAppAccount(),
    getWhatsAppLastError(),
    listInternalNotes(),
    listDocuments(),
    listProjects(),
    listStaffUsers(),
    listConversationAssignments(),
    listLeads(),
    listScheduledMessages(),
    getSetting("whatsapp_last_webhook"),
  ]);
  const automationRows = await Promise.all(AUTOMATIONS.map(async (item) => ({
    id: item.id,
    enabled: (await getSetting(automationKey(item.id)))?.value === "yes",
  })));
  const today = jerusalemDay(new Date());
  const messages = conversations.flatMap((conversation) => (Array.isArray(conversation.messages) ? conversation.messages : []));
  const todayMessages = messages.filter((message) => jerusalemDay((message as { createdAt?: unknown }).createdAt) === today);
  const leads = leadRows.map((lead) => ({
    id: String(lead.id),
    name: String(lead.fullName || ""),
    phone: String(lead.phone || ""),
    optIn: String(lead.tags || "").includes("whatsapp_opt_in"),
    stage: String(lead.stage || ""),
  }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">מרכז הודעות</h1>
        <p className="text-sm text-muted">WhatsApp Business ו-Instagram במסך אחד. כל ערוץ נשמר בנפרד תחת אותו לקוח.</p>
      </div>
      <InboxLive />
      <WhatsAppAccountCard account={account} error={errorRow?.value} />
      <WhatsAppDesk
        leads={leads.filter((lead) => lead.phone)}
        sentToday={todayMessages.filter((message) => String((message as { direction?: string }).direction) === "outbound").length}
        receivedToday={todayMessages.filter((message) => String((message as { direction?: string }).direction) === "inbound").length}
        unread={conversations.reduce((sum, conversation) => sum + Number(conversation.unread || 0), 0)}
        failed={messages.filter((message) => String((message as { status?: string }).status) === "failed").length}
        scheduled={scheduledRows.map((item) => ({
          id: String(item.id),
          phone: String(item.phone || ""),
          body: String(item.body || ""),
          status: String(item.status || ""),
          runAt: String(item.runAt || ""),
        }))}
        automations={automationRows}
        lastError={String(errorRow?.value || "")}
        lastWebhook={String(lastWebhook?.value || "")}
        connected={greenConfigured() && account.connected}
      >
        <UnifiedInbox
          conversations={conversations}
          templates={templates}
          notes={notes}
          documents={documents}
          projects={projects}
          staff={staff}
          assignments={assignments}
          initialId={c}
          leads={leads}
          greenActive={greenConfigured()}
          initialPhone={phone || ""}
        />
      </WhatsAppDesk>
    </div>
  );
}
