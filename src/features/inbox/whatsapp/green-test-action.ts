"use server";

import { requireStaff } from "@/lib/auth";
import { sendGreenFile, sendGreenText } from "@/features/inbox/whatsapp/green-api";
import { toInternationalPhone } from "@/features/inbox/whatsapp/phone";
import {
  addActivity,
  addMessage,
  createConversation,
  findLeadByPhoneTail,
  listLeads,
  updateConversation,
  updateLead,
  updateMessage,
} from "@/services/firestore/crm";

export async function sendGreenTestAction(formData: FormData) {
  const staff = await requireStaff();
  const phone = toInternationalPhone(String(formData.get("phone") || ""));
  const body = String(formData.get("body") || "").trim();
  const fileUrl = String(formData.get("fileUrl") || "").trim();
  const fileName = String(formData.get("fileName") || "").trim();
  const clientRequestId = String(formData.get("clientRequestId") || "").trim();
  if (!body && !fileUrl) throw new Error("אין תוכן להודעה");
  if (fileUrl && !fileUrl.startsWith("https://")) throw new Error("קובץ נשלח רק מכתובת https");

  const history = await rememberOutbound({
    phone,
    body: body || fileName || "קובץ",
    fileUrl,
    clientRequestId,
    authorId: staff.id,
  });
  if (history.duplicate) return { ok: true, message: "ההודעה כבר נשלחה" };

  try {
    const externalId = fileUrl
      ? await sendGreenFile(phone, fileUrl, fileName || "file", body)
      : await sendGreenText(phone, body);
    if (history.messageId) {
      await updateMessage(history.messageId, { status: "sent", externalId }).catch(() => undefined);
    }
    if (history.conversationId) {
      await updateConversation(history.conversationId, {
        lastAt: new Date(),
        lastMessagePreview: (body || fileName || "קובץ").slice(0, 180),
      }).catch(() => undefined);
    }
    if (history.leadId) {
      await addActivity({
        leadId: history.leadId,
        actorId: staff.id,
        type: "message",
        message: "נשלחה הודעת וואטסאפ",
      }).catch(() => undefined);
    }
    return {
      ok: true,
      message: history.saved ? "ההודעה נשלחה ונשמרה בכרטיס הלקוח" : "ההודעה נשלחה",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "השליחה נכשלה";
    if (history.messageId) {
      await updateMessage(history.messageId, { status: "failed", error: reason.slice(0, 300) }).catch(() => undefined);
    }
    throw new Error(reason);
  }
}

const OPT_IN = "whatsapp_opt_in";
const SEND_GAP_MS = 1200;

export async function sendWhatsAppBatchAction(formData: FormData) {
  const staff = await requireStaff();
  const mode = String(formData.get("mode") || "phone");
  const body = String(formData.get("body") || "").trim();
  const fileUrl = String(formData.get("fileUrl") || "").trim();
  const fileName = String(formData.get("fileName") || "").trim();
  const requestId = String(formData.get("clientRequestId") || "").trim();
  if (mode === "optin" && String(formData.get("confirm") || "") !== "yes") {
    throw new Error("הקמפיין לא נשלח. חסר אישור.");
  }
  if (!body && !fileUrl) throw new Error("אין תוכן להודעה");
  if (fileUrl && !fileUrl.startsWith("https://")) throw new Error("קובץ נשלח רק מכתובת https");

  const recipients = await recipientsFor(mode, formData);
  if (recipients.length === 0) throw new Error("לא נבחרו נמענים");
  if (recipients.length > 30) throw new Error("אפשר לשלוח עד 30 נמענים בכל פעם, לפי מגבלת הקצב של GREEN API");

  let sent = 0;
  const ids: string[] = [];
  const errors: string[] = [];
  for (const recipient of recipients) {
    try {
      const externalId = await deliverOne({
        staffId: staff.id,
        phone: recipient.phone,
        body: body || fileName || "קובץ",
        fileUrl,
        fileName,
        clientRequestId: requestId ? `${requestId}:${recipient.phone}` : "",
        templateKey: String(formData.get("templateKey") || ""),
      });
      if (externalId) {
        ids.push(externalId);
        sent += 1;
      }
    } catch (error) {
      errors.push(`${recipient.phone}: ${error instanceof Error ? error.message : "נכשל"}`);
    }
    if (recipients.length > 1) await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
  }
  return {
    ok: errors.length === 0,
    message: errors.length
      ? `הספק קיבל ${sent}. ${errors.join(" · ")}`
      : `הספק קיבל ${sent} הודעות${ids.length ? `: ${ids.join(", ")}` : ""}`,
  };
}

export async function removeWhatsAppOptInAction(formData: FormData) {
  await requireStaff();
  const ids = formData.getAll("leadId").map(String).filter(Boolean);
  for (const id of ids) {
    const leads = await listLeads();
    const lead = leads.find((item) => item.id === id);
    if (!lead) continue;
    const tags = parseTags(lead.tags).filter((tag) => tag !== OPT_IN);
    await updateLead(id, { tags: JSON.stringify(tags) });
  }
  return { ok: true, message: "הנמענים הוסרו מרשימת התפוצה" };
}

async function recipientsFor(mode: string, formData: FormData) {
  if (mode === "optin") {
    const leads = await listLeads();
    return leads
      .filter((lead) => parseTags(lead.tags).includes(OPT_IN) && String(lead.phone || "").replace(/\D/g, ""))
      .map((lead) => ({ phone: String(lead.phone) }));
  }
  if (mode === "selected") {
    const ids = new Set(formData.getAll("leadId").map(String));
    const leads = await listLeads();
    return leads
      .filter((lead) => ids.has(String(lead.id)) && String(lead.phone || "").replace(/\D/g, ""))
      .map((lead) => ({ phone: String(lead.phone) }));
  }
  return [{ phone: String(formData.get("phone") || "") }];
}

function parseTags(value: unknown) {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

async function deliverOne(input: {
  staffId: string;
  phone: string;
  body: string;
  fileUrl: string;
  fileName: string;
  clientRequestId: string;
  templateKey: string;
}) {
  const phone = toInternationalPhone(input.phone);
  const history = await rememberOutbound({
    phone,
    body: input.body,
    fileUrl: input.fileUrl,
    clientRequestId: input.clientRequestId,
    templateKey: input.templateKey,
    authorId: input.staffId,
  });
  if (history.duplicate) return "";
  const externalId = input.fileUrl
    ? await sendGreenFile(phone, input.fileUrl, input.fileName || "file", input.body)
    : await sendGreenText(phone, input.body);
  if (history.messageId) await updateMessage(history.messageId, { status: "sent", externalId }).catch(() => undefined);
  if (history.conversationId) {
    await updateConversation(history.conversationId, {
      lastAt: new Date(),
      lastMessagePreview: input.body.slice(0, 180),
    }).catch(() => undefined);
  }
  if (history.leadId) {
    await addActivity({
      leadId: history.leadId,
      actorId: input.staffId,
      type: "message",
      message: "נשלחה הודעת וואטסאפ",
    }).catch(() => undefined);
  }
  return externalId;
}

async function rememberOutbound(input: {
  phone: string;
  body: string;
  fileUrl: string;
  clientRequestId: string;
  templateKey?: string;
  authorId: string;
}) {
  try {
    const tail = input.phone.slice(-9);
    if (!tail) return { saved: false, duplicate: false, leadId: null, messageId: null, conversationId: null };
    const lead = await findLeadByPhoneTail(tail);
    if (!lead) return { saved: false, duplicate: false, leadId: null, messageId: null, conversationId: null };
    const conversation = await createConversation(String(lead.id), "whatsapp");
    const message = await addMessage({
      conversationId: conversation.id,
      leadId: lead.id,
      direction: "outbound",
      channel: "whatsapp",
      body: input.body,
      messageType: input.fileUrl ? "document" : "text",
      authorId: input.authorId,
      clientRequestId: input.clientRequestId || null,
      templateKey: input.templateKey || null,
      status: "pending",
    });
    const duplicate = message.status === "sent" || message.status === "delivered" || message.status === "read";
    return {
      saved: true,
      duplicate,
      leadId: String(lead.id),
      messageId: String(message.id),
      conversationId: String(conversation.id),
    };
  } catch {
    return { saved: false, duplicate: false, leadId: null, messageId: null, conversationId: null };
  }
}
