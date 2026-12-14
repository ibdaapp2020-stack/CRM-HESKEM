"use server";

import { requireStaff } from "@/lib/auth";
import { getAdminApp, getAdminFirestore, getAdminStorage, isAdminConfigured } from "@/lib/firebase/admin";
import {
  greenConfigured,
  greenConnectionState,
  greenWebhookStatus,
  greenWebhookUrl,
  stateLabel,
} from "@/features/inbox/whatsapp/green-api";
import { getSetting } from "@/services/firestore/crm";

const PRODUCTION = "https://crm-heskem.vercel.app";

export type HealthCheck = {
  name: string;
  state: "ok" | "bad" | "external";
  detail: string;
  action: string;
};

const ORDER = [
  "Firebase Admin",
  "Firebase Authentication",
  "Firestore",
  "Firebase Storage",
  "Database Read",
  "Database Write",
  "Vercel Production",
  "GREEN API",
  "WhatsApp Authorization",
  "Webhook",
  "Message Queue",
  "Cron Jobs",
  "Scheduled Messages",
  "API Routes",
] as const;

function safe(error: unknown) {
  const message = error instanceof Error ? error.message : "הבדיקה נכשלה";
  return message
    .replace(/-----BEGIN[\s\S]*?KEY-----/g, "[key]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/[A-Za-z0-9+/=]{40,}/g, "[secret]")
    .slice(0, 180);
}

function missing(name: string, detail: string, action: string): HealthCheck {
  return { name, state: "bad", detail, action };
}

async function httpStatus(path: string) {
  const response = await fetch(`${PRODUCTION}${path}`, {
    method: "GET",
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  return response.status;
}

export async function systemHealthAction() {
  await requireStaff();
  const checkedAt = new Date().toISOString();
  const found = new Map<string, HealthCheck>();
  const put = (check: HealthCheck) => found.set(check.name, check);

  const adminReady = isAdminConfigured();
  put({
    name: "Firebase Admin",
    state: adminReady ? "ok" : "bad",
    detail: adminReady
      ? "חשבון השירות מוגדר בשרת שמריץ את הבדיקה"
      : "FIREBASE_CLIENT_EMAIL או FIREBASE_PRIVATE_KEY אינם תקינים בשרת שמריץ את הבדיקה",
    action: adminReady ? "אין" : "הגדירו את פרטי חשבון השירות ב-Production ופרסו מחדש",
  });

  if (!adminReady) {
    const wait = "השלימו את הגדרת Firebase Admin";
    for (const name of [
      "Firebase Authentication",
      "Firestore",
      "Firebase Storage",
      "Database Read",
      "Database Write",
      "Message Queue",
      "Scheduled Messages",
    ]) {
      put(missing(name, "לא נבדק כי Firebase Admin אינו מוגדר", wait));
    }
  } else {
    try {
      const { getAuth } = await import("firebase-admin/auth");
      const page = await getAuth(getAdminApp()).listUsers(1);
      put({
        name: "Firebase Authentication",
        state: "ok",
        detail: page.users.length > 0 ? "השירות עונה ויש לפחות משתמש אחד" : "השירות עונה ואין משתמשים",
        action: "אין",
      });
    } catch (error) {
      put(missing("Firebase Authentication", safe(error), "ודאו שלחשבון השירות יש הרשאה ל-Firebase Authentication"));
    }

    try {
      const db = getAdminFirestore();
      const leadCount = (await db.collection("leads").count().get()).data().count;
      put({ name: "Firestore", state: "ok", detail: "החיבור למסד הצליח", action: "אין" });
      put({
        name: "Database Read",
        state: "ok",
        detail: `נקראו נתונים קיימים. מספר הלידים: ${leadCount}`,
        action: "אין",
      });

      const ref = db.collection("_diagnostics").doc("connection-check");
      const marker = `health-${Date.now()}`;
      let wrote = false;
      let deleted = false;
      try {
        await ref.set({ purpose: "health-check", marker, at: new Date().toISOString() });
        const snap = await ref.get();
        wrote = snap.exists && snap.get("marker") === marker;
      } finally {
        try {
          await ref.delete();
          deleted = !(await ref.get()).exists;
        } catch {
          deleted = false;
        }
      }
      put({
        name: "Database Write",
        state: wrote && deleted ? "ok" : "bad",
        detail: wrote && deleted ? "מסמך אבחון מבודד נכתב ונמחק" : "מסמך האבחון לא הושלם",
        action: wrote && deleted ? "אין" : "בדקו הרשאות כתיבה של חשבון השירות",
      });

      const queued = (
        await db.collection("scheduledMessages").where("status", "==", "scheduled").count().get()
      ).data().count;
      put({
        name: "Message Queue",
        state: "ok",
        detail: `התור נקרא. הודעות ממתינות: ${queued}`,
        action: "אין",
      });
      const scheduled = (await db.collection("scheduledMessages").count().get()).data().count;
      put({
        name: "Scheduled Messages",
        state: "ok",
        detail: `נקראו רשומות תזמון: ${scheduled}`,
        action: "אין",
      });
    } catch (error) {
      const detail = safe(error);
      const action = "בדקו את חיבור Firestore ואת הרשאות חשבון השירות";
      for (const name of ["Firestore", "Database Read", "Database Write", "Message Queue", "Scheduled Messages"]) {
        if (!found.has(name)) put(missing(name, detail, action));
      }
    }

    if (!found.has("Firebase Storage")) {
      try {
        const [exists] = await getAdminStorage().bucket().exists();
        put({
          name: "Firebase Storage",
          state: exists ? "ok" : "external",
          detail: exists ? "דלי האחסון קיים" : "דלי האחסון לא נמצא. קבצי WhatsApp נשלחים ישירות לספק",
          action: exists ? "אין" : "הגדירו דלי אחסון רק אם המערכת צריכה לשמור קבצים בעצמה",
        });
      } catch (error) {
        put({
          name: "Firebase Storage",
          state: "external",
          detail: safe(error),
          action: "שליחת קבצים ב-WhatsApp אינה תלויה בדלי הזה",
        });
      }
    }
  }

  try {
    const status = await httpStatus("/");
    const up = status === 200 || status === 307 || status === 308;
    put({
      name: "Vercel Production",
      state: up ? "ok" : "bad",
      detail: `האתר החי החזיר ${status}. הבדיקה רצה בסביבה ${process.env.VERCEL_ENV || "local"}`,
      action: up ? "אין" : "בדקו את הדיפלוי של הפרויקט הקיים",
    });
  } catch (error) {
    put(missing("Vercel Production", safe(error), "בדקו שהאתר החי זמין"));
  }

  put({
    name: "GREEN API",
    state: greenConfigured() ? "ok" : "bad",
    detail: greenConfigured()
      ? "כתובת, מזהה ואסימון קיימים בשרת"
      : "חסרים GREEN_API_URL, GREEN_API_INSTANCE_ID או GREEN_API_TOKEN",
    action: greenConfigured() ? "אין" : "הגדירו את משתני GREEN API ב-Production",
  });

  try {
    const state = await greenConnectionState();
    put({
      name: "WhatsApp Authorization",
      state: state.state === "authorized" ? "ok" : "bad",
      detail: state.detail || stateLabel(state.state),
      action: state.state === "authorized" ? "אין" : "בדקו את מצב המופע בלי לנתק את החשבון",
    });
  } catch (error) {
    put(missing("WhatsApp Authorization", safe(error), "בדקו את חיבור GREEN API"));
  }

  try {
    const hook = await greenWebhookStatus();
    const expected = greenWebhookUrl();
    const events = hook.incoming && hook.outgoing && hook.outgoingMessage && hook.outgoingAPI && hook.state;
    const match = hook.webhookUrl === expected;
    const last = adminReady ? await getSetting("whatsapp_last_webhook").catch(() => null) : null;
    put({
      name: "Webhook",
      state: match && events ? "ok" : "bad",
      detail: [
        match ? "הכתובת תואמת ל-Production" : "הכתובת אצל הספק אינה כתובת Production",
        events ? "אירועי קבלה, שליחה וסטטוס פעילים" : "חסר אירוע Webhook נדרש",
        last?.value ? `אירוע אחרון שנשמר: ${last.value}` : "עדיין לא נשמר אירוע נכנס",
      ].join(". "),
      action: match && events ? "אין" : "עדכנו את כתובת ה-Webhook ל-Production בלי לנתק את החשבון",
    });
  } catch (error) {
    put(missing("Webhook", safe(error), "בדקו את הגדרות ה-Webhook אצל GREEN API"));
  }

  let cronStatus = 0;
  let greenRoute = 0;
  let loginRoute = 0;
  try {
    [greenRoute, cronStatus, loginRoute] = await Promise.all([
      httpStatus("/api/green/webhook"),
      httpStatus("/api/whatsapp/cron"),
      httpStatus("/api/login"),
    ]);
    const routesOk = greenRoute === 405 && cronStatus === 401 && loginRoute === 405;
    put({
      name: "API Routes",
      state: routesOk ? "ok" : "bad",
      detail: `webhook ${greenRoute}, cron ${cronStatus}, login ${loginRoute}`,
      action: routesOk ? "אין" : "ודאו שהדיפלוי החי כולל את נתיבי ה-API",
    });
  } catch (error) {
    put(missing("API Routes", safe(error), "בדקו את זמינות נתיבי ה-API באתר החי"));
  }

  const hasSecret = Boolean(process.env.CRON_SECRET?.trim());
  const cronReady = hasSecret && cronStatus === 401;
  put({
    name: "Cron Jobs",
    state: cronReady ? "ok" : "bad",
    detail: !hasSecret
      ? "CRON_SECRET חסר בשרת שמריץ את הבדיקה"
      : cronStatus === 401
        ? "CRON_SECRET מוגדר. נתיב התזמון דוחה קריאה בלי אימות. לוח הזמנים ב-vercel.json הוא 06:00 UTC"
        : `CRON_SECRET מוגדר, אבל נתיב התזמון החזיר ${cronStatus || "שגיאת רשת"}`,
    action: !hasSecret ? "הגדירו CRON_SECRET ב-Production" : cronReady ? "אין" : "ודאו שנתיב התזמון פרוס",
  });

  const checks = ORDER.map(
    (name) => found.get(name) ?? missing(name, "הבדיקה לא רצה", "הריצו את הבדיקה שוב"),
  );
  return { checkedAt, checks };
}
