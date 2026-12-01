import { NextResponse } from "next/server";
import { ingestMetaEvent } from "@/features/inbox/meta/ingest";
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

function phoneFromChat(value: string) {
  return value.split("@")[0]?.replace(/\D/g, "") || "";
}

function messageBody(data: Loose) {
  const type = text(data.typeMessage);
  const textData = objectOf(data.textMessageData);
  const extended = objectOf(data.extendedTextMessageData);
  const image = objectOf(data.fileMessageData);
  const caption = text(image.caption);
  const fileName = text(image.fileName);
  const plain = text(textData.textMessage) || text(extended.text);
  if (plain) return plain;
  if (caption) return caption;
  if (type.includes("image")) return "תמונה";
  if (type.includes("document")) return fileName || "מסמך";
  if (type.includes("audio") || type.includes("ptt")) return "הודעה קולית";
  if (type.includes("video")) return "סרטון";
  return type || "הודעה";
}

function toEvent(payload: Loose): MetaEvent | null {
  const type = text(payload.typeWebhook);
  const idMessage = text(payload.idMessage);
  const sender = objectOf(payload.senderData);
  const chatId = text(sender.chatId) || text(payload.chatId);
  const phone = phoneFromChat(chatId);
  if (type === "outgoingMessageStatus" || type === "outgoingAPIMessageReceived") {
    if (type === "outgoingMessageStatus" && idMessage) {
      const status = text(payload.status);
      return {
        eventId: webhookEventId("whatsapp", [idMessage, "status", status]),
        channel: "whatsapp",
        kind: "status",
        externalId: idMessage,
        externalUserId: phone,
        direction: "outbound",
        body: "",
        messageType: "status",
        status: status === "pending" ? "sent" : status,
      };
    }
    return null;
  }
  if (type !== "incomingMessageReceived") return null;
  if (!idMessage || !phone) return null;
  const body = messageBody(objectOf(payload.messageData));
  return {
    eventId: webhookEventId("whatsapp", [idMessage, "message"]),
    channel: "whatsapp",
    kind: "message",
    externalId: idMessage,
    externalUserId: phone,
    profileName: text(sender.senderName) || text(sender.senderContactName),
    direction: "inbound",
    body,
    messageType: text(objectOf(payload.messageData).typeMessage) || "text",
  };
}

export async function receiveGreenWebhook(request: Request) {
  const expected = process.env.GREEN_API_INSTANCE_ID?.trim() || "";
  let payload: Loose = {};
  try {
    payload = objectOf(await request.json());
  } catch {
    return new NextResponse("invalid json", { status: 400 });
  }
  const instance = text(objectOf(payload.instanceData).idInstance);
  if (expected && instance && instance !== expected) return new NextResponse("forbidden", { status: 403 });
  const event = toEvent(payload);
  if (event) await ingestMetaEvent(event);
  return NextResponse.json({ ok: true });
}
