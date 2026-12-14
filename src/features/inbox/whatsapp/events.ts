import { webhookEventId } from "@/features/inbox/meta/parse";
import type { MetaEvent } from "@/features/inbox/meta/parse";

type Loose = Record<string, unknown>;

function objectOf(value: unknown): Loose {
  return value && typeof value === "object" ? (value as Loose) : {};
}

function text(value: unknown) {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? value.trim() : "";
}

export function phoneFromChat(value: string) {
  return value.split("@")[0]?.replace(/\D/g, "") || "";
}

export function mapGreenStatus(status: string) {
  if (status === "pending") return "sent";
  if (status === "sent" || status === "delivered" || status === "read" || status === "failed") return status;
  if (status === "noAccount" || status === "notInGroup" || status === "yellowCard") return "failed";
  return status || "uncertain";
}

function messageBody(data: Loose) {
  const type = text(data.typeMessage);
  const textData = objectOf(data.textMessageData);
  const extended = objectOf(data.extendedTextMessageData);
  const file = objectOf(data.fileMessageData);
  const caption = text(file.caption);
  const fileName = text(file.fileName);
  const plain = text(textData.textMessage) || text(extended.text);
  if (plain) return plain;
  if (caption) return caption;
  if (type.includes("image")) return "תמונה";
  if (type.includes("document")) return fileName || "מסמך";
  if (type.includes("audio") || type.includes("ptt")) return "הודעה קולית";
  if (type.includes("video")) return "סרטון";
  return type || "הודעה";
}

export function parseGreenWebhook(payload: Loose): MetaEvent | { kind: "state"; state: string } | null {
  const type = text(payload.typeWebhook);
  const idMessage = text(payload.idMessage);
  const sender = objectOf(payload.senderData);
  const chatId = text(sender.chatId) || text(payload.chatId);
  const phone = phoneFromChat(chatId);
  if (type === "stateInstanceChanged") {
    return { kind: "state", state: text(payload.stateInstance) || "unknown" };
  }
  if (type === "outgoingAPIMessageReceived") return null;
  if (type === "outgoingMessageStatus" && idMessage) {
    const status = mapGreenStatus(text(payload.status));
    return {
      eventId: webhookEventId("whatsapp", [idMessage, "status", status]),
      channel: "whatsapp",
      kind: "status",
      externalId: idMessage,
      externalUserId: phone,
      direction: "outbound",
      body: "",
      messageType: "status",
      status,
    };
  }
  if (type !== "incomingMessageReceived" && type !== "outgoingMessageReceived") return null;
  if (!idMessage || !phone) return null;
  const messageData = objectOf(payload.messageData);
  const file = objectOf(messageData.fileMessageData);
  const direction = type === "outgoingMessageReceived" ? "outbound" : "inbound";
  return {
    eventId: webhookEventId("whatsapp", [idMessage, direction]),
    channel: "whatsapp",
    kind: "message",
    externalId: idMessage,
    externalUserId: phone,
    profileName: text(sender.senderName) || text(sender.senderContactName),
    direction,
    body: messageBody(messageData),
    messageType: text(messageData.typeMessage) || "text",
    mediaUrl: text(file.downloadUrl),
    fileName: text(file.fileName),
    mimeType: text(file.mimeType),
  };
}
