"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import {
  addAccessChange,
  addActivity,
  createAccess,
  createReceipt,
  createRetainer,
  getRetainer,
  upsertRetainerEntry,
  listSettings,
  upsertSetting,
} from "@/services/firestore/crm";
import { getInstagramConfig } from "@/features/inbox/instagram/config";
import { probeInstagramConnection } from "@/features/inbox/instagram/probe";
import { classifyGraphFailure } from "@/features/inbox/meta/parse";
import { getWhatsAppConfig } from "@/features/inbox/whatsapp";
import { refreshWhatsAppAccountFromMeta } from "@/features/inbox/whatsapp/account";
import { greenConfigured } from "@/features/inbox/whatsapp/green-api";

export async function saveWhatsAppSettingsAction(formData: FormData) {
  const staff = await requireStaff();
  const entries = [
    ["whatsapp_provider", String(formData.get("provider") || "inbox")],
    ["whatsapp_token", String(formData.get("token") || "").trim()],
    ["whatsapp_phone_id", String(formData.get("phoneNumberId") || "").trim()],
    ["whatsapp_waba_id", String(formData.get("wabaId") || "").trim()],
    ["whatsapp_verify_token", String(formData.get("verifyToken") || "").trim()],
    ["whatsapp_app_secret", String(formData.get("appSecret") || "").trim()],
  ] as const;

  for (const [key, value] of entries) {
    if (key !== "whatsapp_provider" && key !== "whatsapp_verify_token" && !value) {
      continue;
    }
    await upsertSetting(key, value);
  }

  let accountNote = "עודכנו הגדרות וואטסאפ";
  try {
    const account = await refreshWhatsAppAccountFromMeta();
    if (account.connected && (account.displayName || account.displayPhone)) {
      accountNote = `וואטסאפ מחובר: ${account.displayName || ""} ${account.displayPhone || ""}`.trim();
      if (account.webhookStatus === "ok") accountNote += " · Webhook נרשם ב-Meta";
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "שגיאה בחיבור Meta";
    await upsertSetting("whatsapp_last_error", message);
    await upsertSetting(
      "whatsapp_connection_state",
      message.includes("חסר") ? "disconnected" : classifyGraphFailure(message),
    );
    accountNote = `הגדרות נשמרו, חיבור Meta נכשל: ${message}`;
  }

  await addActivity({ actorId: staff.id, type: "settings", message: accountNote });
  revalidatePath("/office");
  revalidatePath("/office/settings");
  revalidatePath("/office/inbox");
}

export async function refreshWhatsAppAccountAction() {
  await requireStaff();
  try {
    if (greenConfigured()) {
      const { ensureGreenWebhook, greenAccountProfile } = await import("@/features/inbox/whatsapp/green-api");
      await ensureGreenWebhook();
      const profile = await greenAccountProfile();
      if (profile.state !== "authorized") {
        throw new Error(profile.detail || "GREEN API לא מחובר");
      }
    } else {
      await refreshWhatsAppAccountFromMeta();
    }
    await upsertSetting("whatsapp_last_error", "").catch(() => undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : "שגיאה בחיבור WhatsApp";
    const databaseError = message.includes("Firebase Admin");
    await upsertSetting("whatsapp_last_error", databaseError ? "" : message).catch(() => undefined);
    if (!databaseError) {
      await upsertSetting(
        "whatsapp_connection_state",
        message.includes("חסר") ? "disconnected" : classifyGraphFailure(message),
      ).catch(() => undefined);
    }
  }
  revalidatePath("/office");
  revalidatePath("/office/settings");
  revalidatePath("/office/inbox");
}

export async function addReceiptAction(formData: FormData) {
  const staff = await requireStaff();
  const leadId = String(formData.get("leadId") || "");
  const amount = Number(formData.get("amount") || 0);
  if (!leadId || !amount) throw new Error("יש להזין סכום");

  await createReceipt({
    leadId,
    method: String(formData.get("method") || "TRANSFER"),
    amount,
    receivedAt: new Date(String(formData.get("receivedAt") || Date.now())),
    reference: String(formData.get("reference") || "").trim() || null,
    bank: String(formData.get("bank") || "").trim() || null,
    checkNumber: String(formData.get("checkNumber") || "").trim() || null,
    notes: String(formData.get("notes") || "").trim() || null,
  });
  await addActivity({
    leadId,
    actorId: staff.id,
    type: "receipt",
    message: `נרשם תקבול ${amount} ₪`,
  });
  revalidatePath(`/office/leads/${leadId}`);
}

export async function saveSystemAccessAction(formData: FormData) {
  const staff = await requireStaff();
  const leadId = String(formData.get("leadId") || "");
  await createAccess({
    leadId,
    label: String(formData.get("label") || "מערכת הלקוח"),
    url: String(formData.get("url") || "").trim() || null,
    username: String(formData.get("username") || "").trim() || null,
    secret: String(formData.get("secret") || "").trim() || null,
    version: String(formData.get("version") || "").trim() || null,
    notes: String(formData.get("notes") || "").trim() || null,
  });
  await addActivity({
    leadId,
    actorId: staff.id,
    type: "access",
    message: "נשמרה גישה למערכת הלקוח",
  });
  revalidatePath(`/office/leads/${leadId}`);
}

export async function addSystemChangeAction(formData: FormData) {
  const staff = await requireStaff();
  const accessId = String(formData.get("accessId") || "");
  const leadId = String(formData.get("leadId") || "");
  const version = String(formData.get("version") || "").trim();
  const summary = String(formData.get("summary") || "").trim();
  if (!version || !summary) throw new Error("יש גרסה ותיאור שינוי");

  await addAccessChange(accessId, { version, summary });
  await addActivity({
    leadId,
    actorId: staff.id,
    type: "version",
    message: `גרסה ${version}: ${summary}`,
  });
  revalidatePath(`/office/leads/${leadId}`);
}

export async function saveRetainerPlanAction(formData: FormData) {
  const staff = await requireStaff();
  const leadId = String(formData.get("leadId") || "");
  await createRetainer({
    leadId,
    title: String(formData.get("title") || "שירות שיווק חודשי"),
    unitLabel: String(formData.get("unitLabel") || "סרטונים"),
    quotaPerPeriod: Number(formData.get("quota") || 4),
  });
  await addActivity({
    leadId,
    actorId: staff.id,
    type: "retainer",
    message: "נפתח מעקב חודשי לשירות",
  });
  revalidatePath(`/office/leads/${leadId}`);
}

export async function updateRetainerEntryAction(formData: FormData) {
  const staff = await requireStaff();
  const planId = String(formData.get("planId") || "");
  const leadId = String(formData.get("leadId") || "");
  const periodKey = String(formData.get("periodKey") || "");
  const delivered = Number(formData.get("delivered") || 0);
  const notes = String(formData.get("notes") || "").trim() || null;
  const plan = await getRetainer(planId);
  if (!plan) throw new Error("אין תוכנית מעקב");

  const status = delivered >= Number(plan.quotaPerPeriod) ? "DONE" : "OPEN";
  await upsertRetainerEntry(planId, periodKey, { delivered, notes, status });
  await addActivity({
    leadId,
    actorId: staff.id,
    type: "retainer_update",
    message: `${periodKey}: ${delivered}/${plan.quotaPerPeriod} ${plan.unitLabel}`,
  });
  revalidatePath(`/office/leads/${leadId}`);
}

export async function currentWhatsAppSettings() {
  return getWhatsAppConfig();
}

export async function saveInstagramSettingsAction(formData: FormData) {
  const staff = await requireStaff();
  const entries = [
    ["instagram_token", String(formData.get("token") || "").trim()],
    ["instagram_account_id", String(formData.get("accountId") || "").trim()],
    ["instagram_login_mode", String(formData.get("loginMode") || "instagram")],
    ["instagram_app_secret", String(formData.get("appSecret") || "").trim()],
    ["instagram_verify_token", String(formData.get("verifyToken") || "").trim()],
    ["inbox_auto_create_lead", formData.get("autoLead") === "yes" ? "yes" : "no"],
  ] as const;
  for (const [key, value] of entries) {
    if ((key === "instagram_token" || key === "instagram_app_secret" || key === "instagram_verify_token") && !value) {
      continue;
    }
    await upsertSetting(key, value);
  }
  const probe = await probeInstagramConnection();
  await addActivity({
    actorId: staff.id,
    type: "settings",
    message:
      probe.state === "connected"
        ? `Instagram מחובר${probe.username ? `: @${probe.username}` : ""}`
        : `בדיקת Instagram: ${probe.state}`,
  });
  revalidatePath("/office/settings");
  revalidatePath("/office/inbox");
}

export async function probeInstagramAction() {
  await requireStaff();
  await probeInstagramConnection();
  revalidatePath("/office/settings");
  revalidatePath("/office/inbox");
}

export async function currentInstagramSettings() {
  const config = await getInstagramConfig();
  const rows = await listSettings([
    "instagram_connection_state",
    "instagram_username",
    "instagram_last_error",
    "inbox_auto_create_lead",
  ]);
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  const state = ["connected", "missing_permissions", "error"].includes(map.instagram_connection_state)
    ? map.instagram_connection_state
    : "disconnected";
  return {
    accountId: config.accountId,
    loginMode: config.loginMode,
    verifyToken: config.verifyToken,
    connectionState: state,
    username: map.instagram_username || "",
    error: map.instagram_last_error || "",
    autoLead: map.inbox_auto_create_lead === "yes" ? "yes" : "no",
    credentialsSaved: Boolean(config.token && config.accountId),
  };
}
