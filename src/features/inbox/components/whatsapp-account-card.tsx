import Link from "next/link";
import { refreshWhatsAppAccountAction } from "@/features/clients/office-actions";
import type { WhatsAppAccount } from "@/features/inbox/whatsapp/account";
import { Badge, Button, Card } from "@/components/ui";

export function WhatsAppAccountCard({
  account,
  error,
}: {
  account: WhatsAppAccount;
  error?: string;
}) {
  const title = account.displayName || "WhatsApp Business";
  const phone = account.displayPhone || account.phoneNumberId;
  const staleMetaError =
    account.provider === "green" &&
    account.connected &&
    /phone number id|access token/i.test(error || "");
  const shownError = staleMetaError ? "" : error;

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="font-medium">חשבון וואטסאפ</h2>
            <Badge
              tone={
                account.connectionState === "connected"
                  ? "green"
                  : account.connectionState === "missing_permissions"
                    ? "amber"
                    : account.connectionState === "error"
                      ? "rose"
                      : "slate"
              }
            >
              {account.connectionState === "connected"
                ? "מחובר"
                : account.connectionState === "missing_permissions"
                  ? "חסרות הרשאות"
                  : account.connectionState === "error"
                    ? "שגיאת חיבור"
                    : "מנותק"}
            </Badge>
          </div>
          {account.connected ? (
            <div className="flex items-start gap-3 text-sm">
              {account.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={account.avatarUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
              ) : null}
              <div className="space-y-1">
              <div className="text-lg font-semibold">{title}</div>
              {phone && <div className="text-cyan-2">{phone}</div>}
              {account.provider === "green" && <div className="text-xs text-muted">GREEN API</div>}
              <div className="flex flex-wrap gap-2 pt-1">
                {account.quality && <Badge tone="slate">איכות: {account.quality}</Badge>}
                {account.phoneStatus && <Badge tone="slate">{account.phoneStatus}</Badge>}
                {account.webhookStatus === "ok" ? (
                  <Badge tone="green">Webhook פעיל</Badge>
                ) : account.webhookStatus ? (
                  <Badge tone="amber">Webhook לא נרשם</Badge>
                ) : null}
              </div>
              {account.webhookStatus && account.webhookStatus !== "ok" && (
                <p className="text-xs text-amber-200">{account.webhookStatus}</p>
              )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">
              {account.provider === "green"
                ? "פרטי GREEN API שמורים בשרת. לחצו על בדיקת חיבור כדי לרענן את הסטטוס."
                : account.credentialsSaved
                  ? "הפרטים שמורים בשרת, אבל Meta עדיין לא אישרה את החיבור."
                  : "שמרו Access Token ו-Phone Number ID, ואז הריצו בדיקת חיבור."}
            </p>
          )}
          {shownError ? <p className="mt-2 text-xs text-rose-300">{shownError}</p> : null}
        </div>
        <div className="flex gap-2">
          {account.credentialsSaved && (
            <form action={refreshWhatsAppAccountAction} className="flex gap-2">
              <Button type="submit" variant="outline" name="intent" value="check">
                בדיקת חיבור
              </Button>
              <Button type="submit" variant="ghost" name="intent" value="refresh">
                רענן סטטוס
              </Button>
            </form>
          )}
          <Link href="/office/settings">
            <Button variant={account.connected ? "ghost" : "primary"}>
              הגדרות
            </Button>
          </Link>
        </div>
      </div>
    </Card>
  );
}
