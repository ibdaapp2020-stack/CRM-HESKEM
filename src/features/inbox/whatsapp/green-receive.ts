import { NextResponse } from "next/server";
import { parseGreenWebhook } from "@/features/inbox/whatsapp/events";
import { ingestMetaEvent } from "@/features/inbox/meta/ingest";
import { upsertSetting } from "@/services/firestore/crm";

type Loose = Record<string, unknown>;

function objectOf(value: unknown): Loose {
  return value && typeof value === "object" ? (value as Loose) : {};
}

function text(value: unknown) {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function authorized(request: Request) {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "";
  if (!expected) return true;
  const header = request.headers.get("authorization")?.trim() || "";
  if (!header) return true;
  return header === expected || header === `Bearer ${expected}`;
}

export async function receiveGreenWebhook(request: Request) {
  if (!authorized(request)) return new NextResponse("forbidden", { status: 403 });
  const expected = process.env.GREEN_API_INSTANCE_ID?.trim() || "";
  let payload: Loose = {};
  try {
    payload = objectOf(await request.json());
  } catch {
    return new NextResponse("invalid json", { status: 400 });
  }
  const instance = text(objectOf(payload.instanceData).idInstance);
  if (expected && instance && instance !== expected) return new NextResponse("forbidden", { status: 403 });
  const event = parseGreenWebhook(payload);
  if (event && "channel" in event) await ingestMetaEvent(event);
  if (event && "state" in event) {
    await upsertSetting("whatsapp_connection_state", event.state).catch(() => undefined);
  }
  await upsertSetting("whatsapp_last_webhook", new Date().toISOString()).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
