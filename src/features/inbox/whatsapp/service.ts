import { getWhatsAppProvider } from "@/features/inbox/whatsapp";
import {
  checkGreenWhatsapp,
  greenAccountProfile,
  greenAvatar,
  greenChatHistory,
  greenChats,
  greenConfigured,
  greenConnectionState,
  greenContacts,
  greenDownloadUrl,
  greenMessageStatus,
  greenWebhookUrl,
  markGreenChatRead,
  sendGreenFile,
  sendGreenText,
  sendGreenUpload,
  UncertainDeliveryError,
} from "@/features/inbox/whatsapp/green-api";
import { toInternationalPhone } from "@/features/inbox/whatsapp/phone";

export { UncertainDeliveryError };

export type ProviderSend = { externalId: string; provider: "green" | "meta" };

async function activeSend(phone: string, body: string, quotedMessageId?: string): Promise<ProviderSend> {
  toInternationalPhone(phone);
  if (greenConfigured()) {
    return { externalId: await sendGreenText(phone, body, quotedMessageId), provider: "green" };
  }
  const provider = await getWhatsAppProvider();
  if (provider.channel === "cloud_api") {
    const sent = await provider.send({ toPhone: phone, body, quotedMessageId });
    if (!sent.externalId) throw new Error("הספק לא החזיר מזהה הודעה");
    return { externalId: sent.externalId, provider: "meta" };
  }
  throw new Error("WhatsApp לא מחובר");
}

export async function sendText(phone: string, body: string, quotedMessageId?: string) {
  const trimmed = body.trim();
  if (!trimmed) throw new Error("אין תוכן להודעה");
  return activeSend(phone, trimmed, quotedMessageId);
}

export async function sendFileUrl(phone: string, url: string, fileName: string, caption: string) {
  if (!url.startsWith("https://")) throw new Error("קובץ נשלח רק מכתובת https");
  if (!greenConfigured()) throw new Error("שליחת קובץ זמינה דרך GREEN API");
  return { externalId: await sendGreenFile(phone, url, fileName || "file", caption), provider: "green" as const };
}

export async function sendFileUpload(phone: string, file: Blob, fileName: string, caption: string) {
  if (!greenConfigured()) throw new Error("שליחת קובץ זמינה דרך GREEN API");
  if (file.size > 8_000_000) throw new Error("הקובץ גדול מ-8MB");
  return { externalId: await sendGreenUpload(phone, file, fileName, caption), provider: "green" as const };
}

export async function messageStatus(phone: string, idMessage: string) {
  if (!greenConfigured()) return "";
  return greenMessageStatus(phone, idMessage);
}

export async function numberExists(phone: string) {
  if (!greenConfigured()) throw new Error("WhatsApp לא מחובר");
  return checkGreenWhatsapp(phone);
}

export async function connectionHealth() {
  const state = await greenConnectionState();
  const profile = state.state === "authorized" ? await greenAccountProfile() : null;
  return {
    configured: greenConfigured(),
    state: state.state,
    detail: state.detail,
    phone: profile?.phone || "",
    name: profile?.name || "",
    avatar: Boolean(profile?.avatar),
    webhookUrl: profile?.webhookUrl || "",
    expectedWebhook: greenWebhookUrl(),
  };
}

export async function providerChats() {
  if (!greenConfigured()) return [];
  return greenChats();
}

export async function providerContacts() {
  if (!greenConfigured()) return [];
  return greenContacts();
}

export async function providerHistory(phone: string, count = 20) {
  if (!greenConfigured()) return [];
  return greenChatHistory(phone, count);
}

export async function contactAvatar(phone: string) {
  if (!greenConfigured()) return "";
  return greenAvatar(phone);
}

export async function markRead(phone: string, idMessage: string) {
  if (!greenConfigured() || !idMessage) return;
  await markGreenChatRead(phone, idMessage);
}

export async function fileDownloadUrl(phone: string, idMessage: string) {
  if (!greenConfigured()) return "";
  return greenDownloadUrl(phone, idMessage);
}
