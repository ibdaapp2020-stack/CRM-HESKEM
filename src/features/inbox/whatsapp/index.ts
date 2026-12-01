import { listSettings } from "@/services/firestore/crm";
import { cloudProvider } from "./cloud-provider";
import { greenConfigured, greenProvider } from "./green-api";
import { inboxProvider } from "./inbox-provider";
import type { WhatsAppConfig, WhatsAppProvider } from "./types";

export async function getWhatsAppConfig(): Promise<WhatsAppConfig> {
  const rows = await listSettings([
    "whatsapp_provider",
    "whatsapp_token",
    "whatsapp_phone_id",
    "whatsapp_business_account_id",
    "whatsapp_waba_id",
    "whatsapp_verify_token",
    "whatsapp_app_secret",
  ]);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    provider: map.whatsapp_provider || process.env.WHATSAPP_PROVIDER || "inbox",
    token: map.whatsapp_token || process.env.WHATSAPP_ACCESS_TOKEN || "",
    phoneNumberId: map.whatsapp_phone_id || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    businessAccountId:
      map.whatsapp_business_account_id ||
      map.whatsapp_waba_id ||
      process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ||
      "",
    verifyToken: map.whatsapp_verify_token || process.env.WHATSAPP_VERIFY_TOKEN || "",
    appSecret:
      map.whatsapp_app_secret || process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET || "",
  };
}

export async function getWhatsAppProvider(): Promise<WhatsAppProvider> {
  const config = await getWhatsAppConfig();
  if (greenConfigured()) return greenProvider;
  if (config.provider === "cloud" && config.token && config.phoneNumberId) {
    return cloudProvider(config);
  }
  return inboxProvider;
}

export type { WhatsAppProvider, WhatsAppConfig } from "./types";
