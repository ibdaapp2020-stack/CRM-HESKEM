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

async function greenCall(method: string, body?: unknown) {
  if (!greenConfigured()) throw new Error("פרטי GREEN API חסרים בשרת");
  let response: Response;
  try {
    response = await fetch(endpoint(method), {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("GREEN API לא זמין");
  }
  const data = (await response.json().catch(() => ({}))) as {
    idMessage?: string;
    stateInstance?: string;
    message?: string;
    phone?: string;
    avatar?: string;
    pushname?: string;
    webhookUrl?: string;
    webhookUrlToken?: string;
    saveSettings?: boolean;
  };
  if (!response.ok) {
    throw new Error((data.message || `GREEN API ${response.status}`).slice(0, 180));
  }
  return data;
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
      phone: String(wa.phone || ""),
      name: String(wa.pushname || ""),
      avatar: String(wa.avatar || ""),
      webhookUrl: String(settings.webhookUrl || ""),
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

export async function ensureGreenWebhook() {
  const url = greenWebhookUrl();
  const current = await greenCall("getSettings");
  await greenCall("setSettings", {
    webhookUrl: url,
    webhookUrlToken: current.webhookUrlToken || "",
    incomingWebhook: "yes",
    outgoingWebhook: "yes",
    outgoingMessageWebhook: "yes",
    outgoingAPIMessageWebhook: "yes",
    stateWebhook: "yes",
  });
  return url;
}

export async function greenConnectionState(): Promise<GreenState> {
  if (!greenConfigured()) {
    return { configured: false, state: "missing", detail: "פרטי החיבור חסרים בשרת" };
  }
  try {
    const data = await greenCall("getStateInstance");
    const state = data.stateInstance || "unknown";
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

export async function sendGreenText(phone: string, message: string) {
  const data = await greenCall("sendMessage", {
    chatId: toWhatsAppChatId(phone),
    message,
  });
  if (!data.idMessage) throw new Error("GREEN API לא החזיר מזהה הודעה");
  return data.idMessage;
}

export async function sendGreenFile(phone: string, urlFile: string, fileName: string, caption: string) {
  const data = await greenCall("sendFileByUrl", {
    chatId: toWhatsAppChatId(phone),
    urlFile,
    fileName,
    caption: caption || undefined,
  });
  if (!data.idMessage) throw new Error("GREEN API לא החזיר מזהה קובץ");
  return data.idMessage;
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
    const externalId = await sendGreenText(message.toPhone, message.body);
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
