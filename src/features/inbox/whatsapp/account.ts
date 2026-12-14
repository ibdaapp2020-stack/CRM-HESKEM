import { getSetting, listSettings, upsertSetting } from "@/services/firestore/crm";
import { GreenRateLimitError, greenAccountProfile, greenConfigured, greenWebhookUrl } from "./green-api";
import { getWhatsAppConfig } from "./index";
import type { WhatsAppConfig } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

export type ConnectionState = "connected" | "missing_permissions" | "error" | "disconnected";

export type WhatsAppAccount = {
  connected: boolean;
  connectionState: ConnectionState;
  credentialsSaved: boolean;
  provider: string;
  phoneNumberId: string;
  displayPhone: string;
  displayName: string;
  quality: string;
  wabaId: string;
  phoneStatus: string;
  webhookStatus: string;
  avatarUrl?: string;
};

export async function getStoredWhatsAppAccount(): Promise<WhatsAppAccount> {
  if (greenConfigured()) {
    try {
    const profile = await greenAccountProfile();
    const connected = profile.state === "authorized";
    if (connected) {
      const lastError = await getSetting("whatsapp_last_error");
      if (lastError?.value && /phone number id|access token/i.test(lastError.value)) {
        await upsertSetting("whatsapp_last_error", "").catch(() => undefined);
      }
      await upsertSetting(
        "whatsapp_green_cached",
        JSON.stringify({
          phone: profile.phone,
          name: profile.name,
          detail: profile.detail,
          webhookOk: profile.webhookUrl === greenWebhookUrl(),
          at: new Date().toISOString(),
        }),
      ).catch(() => undefined);
    }
    return {
      connected,
      connectionState: connected ? "connected" : profile.state === "missing" ? "disconnected" : "error",
      credentialsSaved: true,
      provider: "green",
      phoneNumberId: "",
      displayPhone: profile.phone,
      displayName: profile.name || "WhatsApp",
      quality: "",
      wabaId: "",
      phoneStatus: profile.detail,
      webhookStatus: profile.webhookUrl === greenWebhookUrl() ? "ok" : profile.webhookUrl || "",
      avatarUrl: profile.avatar,
    };
    } catch (error) {
      if (!(error instanceof GreenRateLimitError)) throw error;
      const cached = await getSetting("whatsapp_green_cached").catch(() => null);
      let saved: { phone?: string; name?: string; detail?: string; webhookOk?: boolean } = {};
      try {
        saved = cached?.value ? (JSON.parse(cached.value) as typeof saved) : {};
      } catch {
        saved = {};
      }
      return {
        connected: Boolean(saved.phone || saved.name),
        connectionState: saved.phone || saved.name ? "connected" : "error",
        credentialsSaved: true,
        provider: "green",
        phoneNumberId: "",
        displayPhone: saved.phone || "",
        displayName: saved.name || "WhatsApp",
        quality: "",
        wabaId: "",
        phoneStatus: "מגבלת בקשות אצל הספק",
        webhookStatus: saved.webhookOk ? "ok" : "",
      } satisfies WhatsAppAccount;
    }
  }
  const config = await getWhatsAppConfig();
  const rows = await listSettings([
    "whatsapp_display_phone",
    "whatsapp_display_name",
    "whatsapp_quality",
    "whatsapp_waba_id",
    "whatsapp_phone_status",
    "whatsapp_webhook_status",
    "whatsapp_connection_state",
  ]);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const connectionState = (["connected", "missing_permissions", "error"].includes(map.whatsapp_connection_state)
    ? map.whatsapp_connection_state
    : "disconnected") as ConnectionState;
  return {
    connected: connectionState === "connected",
    connectionState,
    credentialsSaved: Boolean(config.token && config.phoneNumberId),
    provider: config.provider,
    phoneNumberId: config.phoneNumberId,
    displayPhone: map.whatsapp_display_phone || "",
    displayName: map.whatsapp_display_name || "",
    quality: map.whatsapp_quality || "",
    wabaId: map.whatsapp_waba_id || "",
    phoneStatus: map.whatsapp_phone_status || "",
    webhookStatus: map.whatsapp_webhook_status || "",
  };
}

type GraphError = { error?: { message?: string } };

async function graph<T>(
  path: string,
  token: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const hasBody = init?.body !== undefined;
  const res = await fetch(`${GRAPH}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
    },
    body: hasBody ? JSON.stringify(init?.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Graph API ${res.status}`);
  }
  return data;
}

/** מוצא את מזהה חשבון העסק (WABA): קודם מה שהוזן ידנית, אחרת מתוך הרשאות ה-Token. */
async function findWabaId(config: WhatsAppConfig, stored: string): Promise<string> {
  if (stored) return stored;

  const debug = await graph<{
    data?: { granular_scopes?: { scope?: string; target_ids?: string[] }[] };
  }>(`/debug_token?input_token=${encodeURIComponent(config.token)}`, config.token);

  const candidates = new Set<string>();
  for (const entry of debug.data?.granular_scopes ?? []) {
    if (entry.scope?.startsWith("whatsapp_business")) {
      for (const id of entry.target_ids ?? []) candidates.add(id);
    }
  }

  for (const id of candidates) {
    const numbers = await graph<{ data?: { id?: string }[] }>(
      `/${id}/phone_numbers?fields=id&limit=100`,
      config.token,
    ).catch(() => null);
    if (numbers?.data?.some((n) => n.id === config.phoneNumberId)) return id;
  }

  return candidates.size === 1 ? Array.from(candidates)[0] : "";
}

/** רושם ב-Meta את כתובת ה-Webhook של המערכת על חשבון העסק, כך שלא צריך להגדיר אותה ידנית. */
async function registerWebhook(config: WhatsAppConfig, wabaId: string): Promise<string> {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  if (!base.startsWith("https://")) {
    return "רישום Webhook אוטומטי דורש כתובת HTTPS ציבורית (האתר החי)";
  }

  await graph(`/${wabaId}/subscribed_apps`, config.token, {
    method: "POST",
    body: {
      override_callback_uri: `${base}/api/whatsapp/webhook`,
      verify_token: config.verifyToken,
    },
  });
  return "ok";
}

export async function refreshWhatsAppAccountFromMeta() {
  const config = await getWhatsAppConfig();
  if (!config.token || !config.phoneNumberId) {
    throw new Error("חסר Access Token או Phone Number ID");
  }

  const data = await graph<{
    display_phone_number?: string;
    verified_name?: string;
    quality_rating?: string;
  }>(
    `/${config.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`,
    config.token,
  );

  await upsertSetting("whatsapp_provider", "cloud");
  await upsertSetting("whatsapp_display_phone", data.display_phone_number || "");
  await upsertSetting("whatsapp_display_name", data.verified_name || "");
  await upsertSetting("whatsapp_quality", data.quality_rating || "");
  await upsertSetting("whatsapp_connection_state", "connected");
  await upsertSetting("whatsapp_last_error", "");

  // פרטים נוספים על המספר — לא קריטי, לכן כשל כאן לא עוצר את החיבור.
  try {
    const extra = await graph<{ status?: string; platform_type?: string }>(
      `/${config.phoneNumberId}?fields=status,platform_type`,
      config.token,
    );
    await upsertSetting(
      "whatsapp_phone_status",
      [extra.status, extra.platform_type].filter(Boolean).join(" / "),
    );
  } catch {
    await upsertSetting("whatsapp_phone_status", "");
  }

  // רישום Webhook אוטומטי — גם כאן כשל לא מפיל את החיבור, אלא מוצג בכרטיס.
  let webhookStatus: string;
  try {
    const stored = await getSetting("whatsapp_waba_id");
    const wabaId = await findWabaId(config, stored?.value || "");
    if (!wabaId) {
      webhookStatus = "לא נמצא מזהה חשבון עסק (WABA) — הזינו אותו בהגדרות";
    } else {
      await upsertSetting("whatsapp_waba_id", wabaId);
      webhookStatus = await registerWebhook(config, wabaId);
    }
  } catch (error) {
    webhookStatus = error instanceof Error ? error.message : "רישום Webhook נכשל";
  }
  await upsertSetting("whatsapp_webhook_status", webhookStatus);

  return getStoredWhatsAppAccount();
}
