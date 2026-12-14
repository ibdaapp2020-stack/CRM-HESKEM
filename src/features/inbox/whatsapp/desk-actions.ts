"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { AUTOMATIONS, automationKey } from "@/features/inbox/whatsapp/catalog";
import { greenChatHistory, greenConfigured, greenQrImage, greenWebhookUrl } from "@/features/inbox/whatsapp/green-api";
import { connectionHealth, sendText } from "@/features/inbox/whatsapp/service";
import { toInternationalPhone } from "@/features/inbox/whatsapp/phone";
import { jerusalemDateTime } from "@/features/inbox/whatsapp/time";
import { ingestMetaEvent } from "@/features/inbox/meta/ingest";
import type { MetaEvent } from "@/features/inbox/meta/parse";
import {
  addMessage,
  createLead,
  createScheduledMessage,
  createWhatsAppCampaign,
  findLeadByPhoneTail,
  findMessageByExternalId,
  getConversation,
  getSetting,
  knownMessageExternalIds,
  listLeads,
  listScheduledMessages,
  updateWhatsAppCampaign,
  saveMessageTemplate,
  updateScheduledMessage,
  upsertSetting,
} from "@/services/firestore/crm";

export async function whatsAppHealthAction() {
  await requireStaff();
  const checkedAt = new Date().toISOString();
  const checks: { name: string; state: "ok" | "bad" | "external"; detail: string }[] = [];
  checks.push({
    name: "משתני GREEN API",
    state: greenConfigured() ? "ok" : "bad",
    detail: greenConfigured() ? "הכתובת, המזהה והאסימון קיימים בשרת" : "חסרים פרטי GREEN API בשרת הזה",
  });
  checks.push({
    name: "מסד נתונים",
    state: isAdminConfigured() ? "ok" : "bad",
    detail: isAdminConfigured() ? "Firebase Admin מוגדר" : "כתובת חשבון השירות אינה אמיתית, ולכן יומן ההודעות לא נשמר",
  });
  try {
    await getSetting("whatsapp_last_webhook");
    checks.push({ name: "קריאת Firestore", state: "ok", detail: "קריאה מהמסד הצליחה" });
  } catch (error) {
    checks.push({
      name: "קריאת Firestore",
      state: "bad",
      detail: error instanceof Error ? error.message.slice(0, 180) : "הקריאה נכשלה",
    });
  }
  try {
    const health = await connectionHealth();
    checks.push({
      name: "חיבור לספק",
      state: health.state === "authorized" ? "ok" : "bad",
      detail: health.detail,
    });
    checks.push({
      name: "Webhook",
      state: health.webhookUrl === health.expectedWebhook ? "ok" : "external",
      detail: health.webhookUrl ? "כתובת ה-Webhook נבדקה מול GREEN API" : "לא התקבלה כתובת Webhook מהספק",
    });
  } catch (error) {
    checks.push({
      name: "חיבור לספק",
      state: "bad",
      detail: error instanceof Error ? error.message : "הבדיקה נכשלה",
    });
  }
  const instance = process.env.GREEN_API_INSTANCE_ID?.trim() || "";
  checks.push({
    name: "מזהה מופע",
    state: instance ? "ok" : "bad",
    detail: instance ? `מוסתר, מסתיים ב-${instance.slice(-4)}` : "חסר מזהה מופע",
  });
  checks.push({
    name: "אחסון קבצים",
    state: "external",
    detail: "קבצים נשלחים ישירות ל-GREEN API ולא נשמרים בשרת",
  });
  checks.push({
    name: "תור הודעות",
    state: isAdminConfigured() ? "ok" : "bad",
    detail: isAdminConfigured() ? "התור נשמר ב-Firestore" : "בלי Firebase Admin אי אפשר לשמור תור",
  });
  checks.push({
    name: "תזמון",
    state: process.env.CRON_SECRET ? "ok" : "external",
    detail: process.env.CRON_SECRET ? "CRON_SECRET מוגדר" : "אין CRON_SECRET. הרצה ידנית זמינה ממסך התזמון",
  });
  const lastWebhook = await getSetting("whatsapp_last_webhook").catch(() => null);
  checks.push({
    name: "Webhook אחרון",
    state: lastWebhook?.value ? "ok" : "external",
    detail: lastWebhook?.value || "עדיין לא נשמר אירוע Webhook",
  });
  return { checkedAt, webhook: greenWebhookUrl(), checks };
}

export async function whatsAppQrAction() {
  await requireStaff();
  const result = await greenQrImage();
  if (result.state === "authorized") return { state: result.state, image: "", detail: "החשבון מחובר. לא נוצר QR ולא בוצע ניתוק." };
  if (!result.image) return { state: result.state, image: "", detail: "אין QR להצגה במצב הנוכחי" };
  return { state: result.state, image: result.image, detail: "סרקו את הקוד רק אם החשבון אינו מחובר" };
}

export async function createScheduledWhatsAppAction(formData: FormData) {
  await requireStaff();
  const phone = toInternationalPhone(String(formData.get("phone") || ""));
  const body = String(formData.get("body") || "").trim();
  const runAt = String(formData.get("runAt") || "");
  if (!body) throw new Error("אין תוכן להודעה");
  if (!runAt) throw new Error("חסר מועד");
  const when = jerusalemDateTime(runAt);
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) {
    throw new Error("המועד צריך להיות בעתיד");
  }
  const saved = await createScheduledMessage({ phone, body, runAt: when, status: "scheduled" });
  revalidatePath("/office/inbox");
  return { id: String(saved.id) };
}

export async function cancelScheduledWhatsAppAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  await updateScheduledMessage(id, { status: "cancelled" });
  revalidatePath("/office/inbox");
}

export async function duplicateScheduledWhatsAppAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  const item = (await listScheduledMessages()).find((row) => row.id === id);
  if (!item) throw new Error("הודעה מתוזמנת לא נמצאה");
  await createScheduledMessage({
    phone: item.phone,
    body: item.body,
    runAt: new Date(Date.now() + 60 * 60 * 1000),
    status: "scheduled",
  });
  revalidatePath("/office/inbox");
}

export async function scheduleOptInCampaignAction(formData: FormData) {
  await requireStaff();
  if (String(formData.get("confirm") || "") !== "yes") throw new Error("הקמפיין לא נשמר. חסר אישור.");
  const name = String(formData.get("name") || "").trim();
  const body = String(formData.get("body") || "").trim();
  const when = jerusalemDateTime(String(formData.get("runAt") || ""));
  if (!name || !body) throw new Error("חסרים שם או תוכן");
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) throw new Error("המועד צריך להיות בעתיד");
  const recipients = (await listLeads()).filter((lead) => {
    const tags = String(lead.tags || "");
    return tags.includes("whatsapp_opt_in") && String(lead.phone || "").replace(/\D/g, "");
  });
  if (recipients.length === 0) throw new Error("אין נמענים שאישרו קבלת הודעות");
  if (recipients.length > 30) throw new Error("אפשר לתזמן עד 30 נמענים בכל פעם");
  const campaign = await createWhatsAppCampaign({
    name,
    body,
    status: "scheduled",
    recipientCount: recipients.length,
    runAt: when,
  });
  for (const lead of recipients) {
    await createScheduledMessage({
      phone: String(lead.phone),
      body,
      runAt: when,
      status: "scheduled",
      campaignId: campaign.id,
    });
  }
  revalidatePath("/office/inbox");
  return { id: String(campaign.id), count: recipients.length };
}

export async function cancelCampaignAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  const rows = await listScheduledMessages();
  for (const row of rows) {
    if (row.campaignId === id && row.status === "scheduled") {
      await updateScheduledMessage(String(row.id), { status: "cancelled" });
    }
  }
  await updateWhatsAppCampaign(id, { status: "cancelled" });
  revalidatePath("/office/inbox");
}

export async function toggleAutomationAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  if (!AUTOMATIONS.some((item) => item.id === id)) throw new Error("אוטומציה לא נמצאה");
  const next = String(formData.get("enabled") || "") === "yes" ? "yes" : "no";
  await upsertSetting(automationKey(id), next);
  revalidatePath("/office/inbox");
}

export async function saveStarterTemplateAction(formData: FormData) {
  await requireStaff();
  const key = String(formData.get("key") || "").trim();
  const title = String(formData.get("title") || "").trim();
  const body = String(formData.get("body") || "");
  if (!key || !title) throw new Error("חסרים פרטי תבנית");
  await saveMessageTemplate({ key, title, body, category: "whatsapp" });
  revalidatePath("/office/inbox");
  revalidatePath("/office/templates");
}

export async function runEnabledAutomation(id: string, phone: string, body: string) {
  if (!AUTOMATIONS.some((item) => item.id === id)) return { ran: false as const };
  const setting = await getSetting(automationKey(id)).catch(() => null);
  if (setting?.value !== "yes") return { ran: false as const };
  const result = await sendText(phone, body);
  return { ran: true as const, externalId: result.externalId };
}

export async function importWhatsAppContactsAction(formData: FormData) {
  const staff = await requireStaff();
  if (String(formData.get("confirm") || "") !== "yes") throw new Error("היבוא לא בוצע. חסר אישור.");
  const lines = String(formData.get("csv") || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const leads = await listLeads();
  let created = 0;
  let skipped = 0;
  for (const line of lines.slice(0, 200)) {
    const cells = line.split(/[,;\t]/).map((cell) => cell.trim());
    if (/^(name|שם|phone|טלפון)$/i.test(cells[0] || "")) continue;
    const phoneCell = cells.length > 1 ? cells[1] : cells[0];
    const name = cells.length > 1 ? cells[0] : "";
    let phone = "";
    try {
      phone = toInternationalPhone(phoneCell || "");
    } catch {
      skipped += 1;
      continue;
    }
    const tail = phone.slice(-9);
    if (!tail || leads.some((lead) => String(lead.phoneDigits || "").endsWith(tail))) {
      skipped += 1;
      continue;
    }
    const saved = await createLead({
      fullName: name || phone,
      phone,
      source: "whatsapp",
      stage: "NEW_LEAD",
      ownerId: staff.id,
    });
    leads.push({ phoneDigits: phone, id: saved.id });
    created += 1;
  }
  revalidatePath("/office/inbox");
  revalidatePath("/office/leads");
  return { created, skipped };
}

export async function importConversationHistoryAction(conversationId: string) {
  await requireStaff();
  if (!greenConfigured()) return { imported: 0, seen: 0 };
  const conversation = await getConversation(conversationId);
  if (!conversation) return { imported: 0, seen: 0 };
  const phoneSource = String(conversation.phone || conversation.lead?.phone || conversation.externalUserId || "");
  let phone = "";
  try {
    phone = toInternationalPhone(phoneSource);
  } catch {
    return { imported: 0, seen: 0 };
  }
  const rows = await greenChatHistory(phone, 100);
  const known = await knownMessageExternalIds("whatsapp");
  let imported = 0;
  for (const row of rows) {
    const item = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
    const idMessage = String(item.idMessage || "");
    if (!idMessage || known.has(idMessage)) continue;
    known.add(idMessage);
    const direction = String(item.type) === "outgoing" ? "outbound" : "inbound";
    const timestamp = typeof item.timestamp === "number" ? item.timestamp : 0;
    await addMessage({
      conversationId,
      leadId: conversation.leadId ?? conversation.lead?.id ?? null,
      direction,
      channel: "whatsapp",
      body: String(item.textMessage || item.caption || item.typeMessage || "הודעה"),
      messageType: String(item.typeMessage || "text"),
      externalId: idMessage,
      mediaUrl: typeof item.downloadUrl === "string" ? item.downloadUrl : null,
      fileName: typeof item.fileName === "string" ? item.fileName : null,
      status: direction === "inbound" ? "received" : "sent",
      createdAt: timestamp ? new Date(timestamp > 1_000_000_000_000 ? timestamp : timestamp * 1000) : new Date(),
    });
    imported += 1;
  }
  if (imported > 0) revalidatePath("/office/inbox");
  return { imported, seen: rows.length };
}

export async function syncWhatsAppHistoryAction(formData: FormData) {
  await requireStaff();
  const phone = toInternationalPhone(String(formData.get("phone") || ""));
  const tail = phone.slice(-9);
  const lead = tail ? await findLeadByPhoneTail(tail) : null;
  if (!lead) throw new Error("אין לקוח עם המספר הזה, ולכן ההיסטוריה לא נשמרה ולא נוצר לקוח.");
  const rows = await greenChatHistory(phone, 100);
  let stored = 0;
  for (const row of rows) {
    const item = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
    const idMessage = String(item.idMessage || "");
    if (!idMessage) continue;
    if (await findMessageByExternalId("whatsapp", idMessage)) continue;
    const direction = String(item.type) === "outgoing" ? "outbound" : "inbound";
    const event: MetaEvent = {
      eventId: `whatsapp:history:${idMessage}:${direction}`,
      channel: "whatsapp",
      kind: "message",
      externalId: idMessage,
      externalUserId: phone,
      direction,
      body: String(item.textMessage || item.caption || item.typeMessage || "הודעה"),
      messageType: String(item.typeMessage || "text"),
      mediaUrl: typeof item.downloadUrl === "string" ? item.downloadUrl : undefined,
      fileName: typeof item.fileName === "string" ? item.fileName : undefined,
      createdAt: typeof item.timestamp === "number" ? new Date(item.timestamp > 1_000_000_000_000 ? item.timestamp : item.timestamp * 1000) : undefined,
    };
    const result = await ingestMetaEvent(event);
    if (!result.duplicate) stored += 1;
  }
  revalidatePath("/office/inbox");
  return { stored, seen: rows.length };
}

export async function runDueWhatsAppAction() {
  await requireStaff();
  await runDueWhatsApp();
  revalidatePath("/office/inbox");
}

export async function runDueWhatsApp() {
  const due = (await listScheduledMessages()).filter((item) => {
    if (item.status !== "scheduled") return false;
    const when = new Date(String(item.runAt ?? ""));
    return !Number.isNaN(when.getTime()) && when.getTime() <= Date.now();
  });
  let sent = 0;
  for (const item of due.slice(0, 20)) {
    try {
      const result = await sendText(String(item.phone || ""), String(item.body || ""));
      await updateScheduledMessage(String(item.id), { status: "sent", externalId: result.externalId, sentAt: new Date() });
      sent += 1;
    } catch (error) {
      const uncertain = error instanceof Error && error.name === "UncertainDeliveryError";
      await updateScheduledMessage(String(item.id), {
        status: uncertain ? "uncertain" : "failed",
        error: error instanceof Error ? error.message.slice(0, 180) : "נכשל",
      }).catch(() => undefined);
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  return { due: due.length, sent };
}
