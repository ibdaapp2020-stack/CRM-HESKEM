import { toInternationalPhone, toWhatsAppChatId } from "./phone";
import type { OutboundMessage, WhatsAppProvider } from "./types";

type GreenState = {
  configured: boolean;
  state: string;
  detail: string;
};

function instanceId() {
  return process.env.GREEN_API_INSTANCE_ID?.trim() || "";
}

function apiToken() {
  return process.env.GREEN_API_TOKEN?.trim() || "";
}

function apiHost(kind: "api" | "media") {
  const raw = kind === "media" ? process.env.GREEN_API_MEDIA_URL : process.env.GREEN_API_URL;
  return (raw || process.env.GREEN_API_URL || "").trim().replace(/\/$/, "");
}

export function greenConfigured() {
  return Boolean(instanceId() && apiToken() && apiHost("api"));
}

function endpoint(method: string) {
  const host = method.startsWith("sendFile") ? apiHost("media") || apiHost("api") : apiHost("api");
  return `${host}/waInstance${instanceId()}/${method}/${apiToken()}`;
}

export class UncertainDeliveryError extends Error {
  constructor() {
    super("תוצאת השליחה לא ודאית. ההודעה לא נשלחה שוב לפני בירור הסטטוס.");
    this.name = "UncertainDeliveryError";
  }
}

export class GreenRateLimitError extends Error {
  constructor() {
    super("GREEN API הגיע למגבלת בקשות. מוצג החיבור האחרון שנשמר.");
    this.name = "GreenRateLimitError";
  }
}

const READ_METHODS = new Set(["getStateInstance", "getSettings", "getWaSettings", "getChats", "getContacts"]);
const readCache = new Map<string, { at: number; data: Record<string, unknown> }>();
const readInflight = new Map<string, Promise<Record<string, unknown>>>();

async function greenCall(method: string, body?: unknown, timeoutMs = 20000) {
  if (!greenConfigured()) throw new Error("פרטי GREEN API חסרים בשרת");
  const cacheKey = `${method}:${body === undefined ? "" : JSON.stringify(body)}`;
  if (READ_METHODS.has(method)) {
    const hit = readCache.get(cacheKey);
    if (hit && Date.now() - hit.at < 60_000) return hit.data;
    const pending = readInflight.get(cacheKey);
    if (pending) return pending;
  }
  const request = requestGreen(method, body, timeoutMs, cacheKey);
  if (READ_METHODS.has(method)) {
    readInflight.set(cacheKey, request);
    void request.finally(() => readInflight.delete(cacheKey));
  }
  return request;
}

async function requestGreen(method: string, body: unknown, timeoutMs: number, cacheKey: string) {
  let response: Response;
  try {
    response = await fetch(endpoint(method), {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new UncertainDeliveryError();
    }
    throw new Error("GREEN API לא זמין");
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.status === 429) {
    const stale = readCache.get(cacheKey);
    if (READ_METHODS.has(method) && stale) return stale.data;
    throw new GreenRateLimitError();
  }
  if (!response.ok) {
    throw new Error(String(data.message || `GREEN API ${response.status}`).slice(0, 180));
  }
  if (READ_METHODS.has(method)) readCache.set(cacheKey, { at: Date.now(), data });
  return data;
}

function textOf(value: unknown) {
  return typeof value === "string" ? value : "";
}

export function greenWebhookUrl() {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  const base = configured.startsWith("https://") ? configured : "https://crm-heskem.vercel.app";
  return `${base}/api/green/webhook`;
}

export async function greenAccountProfile() {
  const state = await greenConnectionState();
  if (!state.configured || state.state === "error") {
    return { ...state, phone: "", name: "", avatar: "", webhookUrl: "" };
  }
  try {
    const [wa, settings] = await Promise.all([greenCall("getWaSettings"), greenCall("getSettings")]);
    return {
      ...state,
      phone: textOf(wa.phone),
      name: textOf(wa.pushname),
      avatar: textOf(wa.avatar),
      webhookUrl: textOf(settings.webhookUrl),
    };
  } catch (error) {
    return {
      ...state,
      phone: "",
      name: "",
      avatar: "",
      webhookUrl: "",
      detail: error instanceof Error ? error.message : state.detail,
    };
  }
}

export async function greenWebhookStatus() {
  const settings = await greenCall("getSettings");
  const flag = (key: string) => textOf(settings[key]) === "yes";
  return {
    webhookUrl: textOf(settings.webhookUrl),
    incoming: flag("incomingWebhook"),
    outgoing: flag("outgoingWebhook"),
    outgoingMessage: flag("outgoingMessageWebhook"),
    outgoingAPI: flag("outgoingAPIMessageWebhook"),
    state: flag("stateWebhook"),
    hasToken: Boolean(textOf(settings.webhookUrlToken)),
  };
}

export async function ensureGreenWebhook() {
  const url = greenWebhookUrl();
  const current = await greenCall("getSettings");
  const token = textOf(current.webhookUrlToken) || process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "";
  await greenCall("setSettings", {
    webhookUrl: url,
    webhookUrlToken: token,
    incomingWebhook: "yes",
    outgoingWebhook: "yes",
    outgoingMessageWebhook: "yes",
    outgoingAPIMessageWebhook: "yes",
    stateWebhook: "yes",
  });
  return url;
}

export async function greenQrImage() {
  const state = await greenConnectionState();
  if (state.state !== "notAuthorized") return { state: state.state, image: "" };
  const response = await fetch(endpoint("qr"), { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!response.ok) return { state: state.state, image: "" };
  const type = response.headers.get("content-type") || "";
  if (type.includes("json")) {
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const message = textOf(data.message);
    return { state: state.state, image: message.startsWith("data:image") ? message : "" };
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  return { state: state.state, image: `data:image/png;base64,${bytes.toString("base64")}` };
}

export async function greenConnectionState(): Promise<GreenState> {
  if (!greenConfigured()) {
    return { configured: false, state: "missing", detail: "פרטי החיבור חסרים בשרת" };
  }
  try {
    const data = await greenCall("getStateInstance");
    const state = textOf(data.stateInstance) || "unknown";
    return { configured: true, state, detail: stateLabel(state) };
  } catch (error) {
    return {
      configured: true,
      state: "error",
      detail: error instanceof Error ? error.message : "בדיקת החיבור נכשלה",
    };
  }
}

export function stateLabel(state: string) {
  if (state === "authorized") return "מחובר";
  if (state === "notAuthorized") return "ממתין לסריקת QR";
  if (state === "starting") return "מתחבר";
  if (state === "sleepMode") return "במצב שינה";
  if (state === "blocked") return "חסום";
  if (state === "yellowCard") return "אזהרה מהספק";
  if (state === "missing") return "חסרים פרטי חיבור";
  return "שגיאת חיבור";
}

export async function sendGreenText(phone: string, message: string, quotedMessageId?: string) {
  const data = await greenCall("sendMessage", {
    chatId: toWhatsAppChatId(phone),
    message,
    quotedMessageId: quotedMessageId || undefined,
  });
  const idMessage = textOf(data.idMessage);
  if (!idMessage) throw new Error("GREEN API לא החזיר מזהה הודעה");
  return idMessage;
}

export async function checkGreenWhatsapp(phone: string) {
  const data = await greenCall("checkWhatsapp", { phoneNumber: Number(toInternationalPhone(phone)) });
  return data.existsWhatsapp === true;
}

export async function sendGreenUpload(phone: string, file: Blob, fileName: string, caption: string) {
  if (!greenConfigured()) throw new Error("פרטי GREEN API חסרים בשרת");
  const form = new FormData();
  form.set("chatId", toWhatsAppChatId(phone));
  form.set("fileName", fileName || "file");
  if (caption) form.set("caption", caption);
  form.set("file", file, fileName || "file");
  let response: Response;
  try {
    response = await fetch(endpoint("sendFileByUpload"), {
      method: "POST",
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new UncertainDeliveryError();
    }
    throw new Error("GREEN API לא זמין");
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(data.message || `GREEN API ${response.status}`).slice(0, 180));
  const idMessage = textOf(data.idMessage);
  if (!idMessage) throw new Error("GREEN API לא החזיר מזהה קובץ");
  return idMessage;
}

export async function greenMessageStatus(phone: string, idMessage: string) {
  const data = await greenCall("getMessage", { chatId: toWhatsAppChatId(phone), idMessage });
  return textOf(data.statusMessage);
}

function listOf(data: unknown) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    for (const key of ["chats", "contacts", "messages"]) {
      if (Array.isArray(record[key])) return record[key] as unknown[];
    }
  }
  return [];
}

export async function greenChats() {
  return listOf(await greenCall("getChats"));
}

export async function greenChatHistory(phone: string, count = 20) {
  return listOf(await greenCall("getChatHistory", { chatId: toWhatsAppChatId(phone), count }));
}

export async function greenContacts() {
  return listOf(await greenCall("getContacts"));
}

export async function greenContactInfo(phone: string) {
  return greenCall("getContactInfo", { chatId: toWhatsAppChatId(phone) });
}

export async function greenAvatar(phone: string) {
  const data = await greenCall("getAvatar", { chatId: toWhatsAppChatId(phone) });
  return textOf(data.urlAvatar);
}

export async function markGreenChatRead(phone: string, idMessage: string) {
  await greenCall("readChat", { chatId: toWhatsAppChatId(phone), idMessage });
}

export async function greenDownloadUrl(phone: string, idMessage: string) {
  const data = await greenCall("downloadFile", { chatId: toWhatsAppChatId(phone), idMessage });
  return textOf(data.downloadUrl);
}

export function forwardedMessageId(data: Record<string, unknown>) {
  const messages = data.messages;
  if (Array.isArray(messages)) {
    for (const item of messages) {
      if (typeof item === "string" && item.trim()) return item.trim();
      if (item && typeof item === "object") {
        const id = textOf((item as Record<string, unknown>).idMessage);
        if (id) return id;
      }
    }
  }
  return textOf(data.idMessage);
}

export async function forwardGreenMessage(fromPhone: string, toPhone: string, idMessage: string) {
  const data = await greenCall("forwardMessages", {
    chatId: toWhatsAppChatId(toPhone),
    chatIdFrom: toWhatsAppChatId(fromPhone),
    messages: [idMessage],
  });
  const id = forwardedMessageId(data);
  if (!id) throw new Error("GREEN API לא החזיר מזהה להעברה");
  return id;
}

export async function sendGreenFile(phone: string, urlFile: string, fileName: string, caption: string) {
  const data = await greenCall("sendFileByUrl", {
    chatId: toWhatsAppChatId(phone),
    urlFile,
    fileName,
    caption: caption || undefined,
  });
  const idMessage = textOf(data.idMessage);
  if (!idMessage) throw new Error("GREEN API לא החזיר מזהה קובץ");
  return idMessage;
}

export const greenProvider: WhatsAppProvider = {
  channel: "green",
  async send(message: OutboundMessage) {
    toInternationalPhone(message.toPhone);
    if (message.fileUrl) {
      const fileName = message.fileName || fileNameFromUrl(message.fileUrl);
      const externalId = await sendGreenFile(message.toPhone, message.fileUrl, fileName, message.body);
      return { ok: true, externalId };
    }
    const externalId = await sendGreenText(message.toPhone, message.body, message.quotedMessageId);
    return { ok: true, externalId };
  },
};

function fileNameFromUrl(url: string) {
  try {
    const name = new URL(url).pathname.split("/").filter(Boolean).pop();
    return name || "file";
  } catch {
    return "file";
  }
}
