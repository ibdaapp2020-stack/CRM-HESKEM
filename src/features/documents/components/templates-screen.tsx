"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Field, Input, Textarea } from "@/components/ui";
import { resendDocumentAction, sendTemplateDirectAction } from "@/features/documents/actions";
import {
  createCatalogTemplateAction,
  deleteCatalogTemplateAction,
  duplicateCatalogTemplateAction,
  installSystemTemplateAction,
  renameCatalogTemplateAction,
} from "@/features/documents/template-actions";
import { fillTemplate, TEMPLATE_VARIABLES, type TemplateValues } from "@/features/documents/variables";
import { sendWhatsAppBatchAction } from "@/features/inbox/whatsapp/green-test-action";
import type { Locale } from "@/lib/i18n";
import { formatDateTime } from "@/lib/utils";

type Category = "agreement" | "quote" | "general" | "whatsapp" | "email" | "reminder";
type Kind = "document" | "message" | "builtin";

export type CatalogTemplate = {
  id: string;
  kind: Kind;
  category: Category;
  type: string;
  name: string;
  title: string;
  intro: string;
  body: string;
  footer: string;
  sourceFileName: string;
  sourceDataUrl: string;
};

export type LeadOption = {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  optIn: boolean;
};

export type SentRecord = {
  id: string;
  title: string;
  recipient: string;
  at: string | null;
  channel: string;
  delivery: string;
  signature: string;
  href: string | null;
  canResend: boolean;
  downloadText: string;
};

const CATEGORIES: { id: Category; he: string; ar: string; en: string }[] = [
  { id: "agreement", he: "הסכמים וחוזים", ar: "اتفاقيات وعقود", en: "Agreements" },
  { id: "quote", he: "הצעות מחיר", ar: "عروض أسعار", en: "Quotes" },
  { id: "general", he: "מסמכים כלליים", ar: "مستندات عامة", en: "General documents" },
  { id: "whatsapp", he: "הודעות WhatsApp", ar: "رسائل واتساب", en: "WhatsApp messages" },
  { id: "email", he: "הודעות דוא״ל", ar: "رسائل البريد", en: "Email messages" },
  { id: "reminder", he: "תזכורות אוטומטיות", ar: "تذكيرات", en: "Reminders" },
];

const TEXT = {
  he: {
    new: "תבנית חדשה",
    search: "חיפוש לפי שם או תוכן",
    all: "הכל",
    cards: "כרטיסיות",
    table: "טבלה",
    saved: "תבניות שמורות",
    system: "תבניות מערכת",
    sent: "נשלחו",
    signed: "נחתמו",
    empty: "אין תבניות בקטגוריה הזו.",
    reason: "המסך היה ריק כי הוא הציג רק רשומות Firestore, בלי תבניות המערכת שכבר קיימות בקוד.",
    db: "שמירה למסד הנתונים ממתינה לכתובת חשבון שירות אמיתית של Firebase.",
    history: "היסטוריית מסמכים והודעות שנשלחו",
    noHistory: "עדיין אין מסמכים או הודעות תבנית שנשלחו.",
    preview: "תצוגה מקדימה",
    edit: "עריכה",
    copy: "שכפול",
    rename: "שינוי שם",
    download: "הורדה",
    send: "שליחה",
    remove: "מחיקה",
    confirm: "לאשר מחיקה",
    cancel: "ביטול",
    upload: "העלאת מסמך קיים",
    variables: "משתנים",
    lead: "לקוח לתצוגה",
    noLead: "בלי לקוח — שדות חסרים יישארו כמות שהם",
    manual: "תזמון אוטומטי כבוי. תזכורת נשלחת רק אחרי לחיצה על שליחה.",
    green: "השליחה יוצאת דרך GREEN API, בלי אישור תבנית של Meta.",
    mail: "פתיחה בדוא״ל",
    close: "סגירה",
    name: "שם",
    content: "תוכן",
    phone: "טלפון",
    file: "כתובת https לקובץ PDF",
    recipient: "נמען",
    when: "נשלח",
    channel: "ערוץ",
    delivery: "מסירה",
    signature: "חתימה",
    view: "צפייה",
    again: "שליחה חוזרת",
  },
  ar: {
    new: "قالب جديد",
    search: "بحث بالاسم أو المحتوى",
    all: "الكل",
    cards: "بطاقات",
    table: "جدول",
    saved: "قوالب محفوظة",
    system: "قوالب النظام",
    sent: "أُرسلت",
    signed: "وُقّعت",
    empty: "لا توجد قوالب في هذا التصنيف.",
    reason: "كانت الشاشة فارغة لأنها عرضت سجلات Firestore فقط.",
    db: "الحفظ ينتظر بريد حساب خدمة Firebase الحقيقي.",
    history: "سجل المستندات والرسائل المرسلة",
    noHistory: "لا توجد مستندات أو رسائل قوالب مرسلة بعد.",
    preview: "معاينة",
    edit: "تعديل",
    copy: "نسخ",
    rename: "إعادة تسمية",
    download: "تنزيل",
    send: "إرسال",
    remove: "حذف",
    confirm: "تأكيد الحذف",
    cancel: "إلغاء",
    upload: "رفع مستند موجود",
    variables: "متغيرات",
    lead: "عميل للمعاينة",
    noLead: "بدون عميل",
    manual: "الإرسال التلقائي متوقف. التذكير يُرسل فقط بعد الضغط.",
    green: "الإرسال عبر GREEN API دون اعتماد قالب Meta.",
    mail: "فتح في البريد",
    close: "إغلاق",
    name: "الاسم",
    content: "المحتوى",
    phone: "الهاتف",
    file: "رابط https لملف PDF",
    recipient: "المستلم",
    when: "وقت الإرسال",
    channel: "القناة",
    delivery: "التسليم",
    signature: "التوقيع",
    view: "عرض",
    again: "إعادة الإرسال",
  },
  en: {
    new: "New template",
    search: "Search by name or content",
    all: "All",
    cards: "Cards",
    table: "Table",
    saved: "Saved templates",
    system: "System templates",
    sent: "Sent",
    signed: "Signed",
    empty: "No templates in this category.",
    reason: "The screen was empty because it listed Firestore rows only, without the system templates already in the product.",
    db: "Saving waits for a real Firebase service-account email.",
    history: "Sent documents and messages",
    noHistory: "No sent documents or template messages yet.",
    preview: "Preview",
    edit: "Edit",
    copy: "Duplicate",
    rename: "Rename",
    download: "Download",
    send: "Send",
    remove: "Delete",
    confirm: "Confirm delete",
    cancel: "Cancel",
    upload: "Upload an existing document",
    variables: "Variables",
    lead: "Preview client",
    noLead: "No client — missing fields stay as tokens",
    manual: "Automatic scheduling is off. A reminder is sent only after you press send.",
    green: "Sending uses GREEN API, without a Meta template approval.",
    mail: "Open in email",
    close: "Close",
    name: "Name",
    content: "Content",
    phone: "Phone",
    file: "https URL for a PDF",
    recipient: "Recipient",
    when: "Sent",
    channel: "Channel",
    delivery: "Delivery",
    signature: "Signature",
    view: "View",
    again: "Send again",
  },
} as const;

function label(locale: Locale, category: Category) {
  return CATEGORIES.find((item) => item.id === category)?.[locale] ?? category;
}

function valuesFor(lead: LeadOption | undefined): TemplateValues {
  return {
    clientName: lead?.name || "",
    businessName: lead?.company || "",
    phone: lead?.phone || "",
    email: lead?.email || "",
    date: new Intl.DateTimeFormat("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date()),
  };
}

function download(name: string, content: string, href?: string) {
  const link = document.createElement("a");
  if (href) {
    link.href = href;
    link.download = name;
  } else {
    link.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    link.download = `${name}.txt`;
  }
  link.click();
}

export function TemplatesScreen({
  locale,
  templates,
  leads,
  sent,
  databaseReady,
  greenActive,
}: {
  locale: Locale;
  templates: CatalogTemplate[];
  leads: LeadOption[];
  sent: SentRecord[];
  databaseReady: boolean;
  greenActive: boolean;
}) {
  const t = TEXT[locale];
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [creating, setCreating] = useState(false);
  const [active, setActive] = useState<CatalogTemplate | null>(null);
  const [mode, setMode] = useState<"preview" | "send" | "rename" | null>(null);
  const [leadId, setLeadId] = useState("");
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const [rename, setRename] = useState("");
  const [uploadName, setUploadName] = useState("");
  const [uploadData, setUploadData] = useState("");

  const lead = leads.find((item) => item.id === leadId);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return templates.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!needle) return true;
      return `${item.name} ${item.title} ${item.body}`.toLowerCase().includes(needle);
    });
  }, [templates, query, category]);

  const savedCount = templates.filter((item) => item.kind !== "builtin").length;
  const systemCount = templates.filter((item) => item.kind === "builtin").length;
  const signedCount = sent.filter((item) => item.signature === "SIGNED").length;

  function open(item: CatalogTemplate, next: "preview" | "send" | "rename") {
    const filled = fillTemplate([item.title, item.intro, item.body, item.footer].filter(Boolean).join("\n\n"), valuesFor(lead));
    setActive(item);
    setMode(next);
    setDraft(filled);
    setRename(item.name);
    setResult("");
  }

  async function run(action: (data: FormData) => Promise<unknown>, data: FormData) {
    setPending(true);
    setResult("");
    try {
      await action(data);
      setMode(null);
      router.refresh();
    } catch (error) {
      setResult(error instanceof Error ? error.message : "הפעולה נכשלה");
    } finally {
      setPending(false);
    }
  }

  const previewText = active
    ? fillTemplate(draft || [active.intro, active.body, active.footer].filter(Boolean).join("\n\n"), valuesFor(lead))
    : "";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">{locale === "ar" ? "القوالب" : locale === "en" ? "Templates" : "תבניות"}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">{t.reason}</p>
          {!databaseReady && <p className="mt-1 text-sm text-amber-200">{t.db}</p>}
          {result && !mode && <p className="mt-1 text-sm text-muted">{result}</p>}
        </div>
        <Button type="button" onClick={() => setCreating((value) => !value)}>{t.new}</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t.saved} value={savedCount} />
        <Stat label={t.system} value={systemCount} />
        <Stat label={t.sent} value={sent.length} />
        <Stat label={t.signed} value={signedCount} />
      </div>

      {creating && (
        <Card className="space-y-3 p-4">
          <form
            className="grid gap-3 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              data.set("sourceFileName", uploadName);
              data.set("sourceDataUrl", uploadData);
              void run(createCatalogTemplateAction, data);
            }}
          >
            <Field label={t.name}><Input name="name" required /></Field>
            <Field label={locale === "en" ? "Category" : "קטגוריה"}>
              <select name="category" className="w-full rounded-xl border border-line bg-navy px-3 py-2 text-sm">
                {CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>{item[locale]}</option>
                ))}
              </select>
            </Field>
            <div className="md:col-span-2">
              <Field label={t.content}><Textarea name="body" rows={6} required /></Field>
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-1">
              {TEMPLATE_VARIABLES.map((item) => (
                <span key={item.key} className="rounded-full border border-line px-2 py-1 text-xs text-muted">{item[locale]} {item.token}</span>
              ))}
            </div>
            <Field label={t.upload}>
              <Input
                type="file"
                accept=".txt,.md,.html,text/plain,application/pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.type === "application/pdf") {
                    if (file.size > 700_000) {
                      setResult("PDF גדול מ-700KB. אפשר לצרף כתובת https בשליחה.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      setUploadName(file.name);
                      setUploadData(String(reader.result || ""));
                    };
                    reader.readAsDataURL(file);
                    return;
                  }
                  void file.text().then((text) => {
                    const form = event.currentTarget.form;
                    const area = form?.elements.namedItem("body");
                    if (area instanceof HTMLTextAreaElement) area.value = text.slice(0, 20000);
                    setUploadName(file.name);
                  });
                }}
              />
            </Field>
            <div className="flex items-end"><Button type="submit" disabled={pending}>{t.new}</Button></div>
          </form>
        </Card>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} className="lg:max-w-sm" />
        <div className="flex flex-1 flex-wrap gap-1">
          <Filter active={category === "all"} onClick={() => setCategory("all")}>{t.all}</Filter>
          {CATEGORIES.map((item) => (
            <Filter key={item.id} active={category === item.id} onClick={() => setCategory(item.id)}>
              {item[locale]}
            </Filter>
          ))}
        </div>
        <div className="flex gap-1">
          <Filter active={view === "cards"} onClick={() => setView("cards")}>{t.cards}</Filter>
          <Filter active={view === "table"} onClick={() => setView("table")}>{t.table}</Filter>
        </div>
      </div>

      {visible.length === 0 ? (
        <Card className="p-6 text-sm text-muted">{t.empty}</Card>
      ) : view === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <Card key={item.id} className="flex h-full flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <Badge tone={item.kind === "builtin" ? "amber" : "cyan"}>{label(locale, item.category)}</Badge>
                {item.kind === "builtin" && <span className="text-xs text-muted">{t.system}</span>}
              </div>
              <h2 className="mt-3 font-medium">{item.name}</h2>
              <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted">{item.intro || item.body}</p>
              <Actions
                item={item}
                t={t}
                confirmId={confirmId}
                pending={pending}
                onOpen={open}
                onConfirm={setConfirmId}
                onRun={run}
                onEdit={() => {
                  if (item.kind === "document") {
                    router.push(`/office/templates/${item.id}`);
                    return;
                  }
                  if (item.kind === "builtin") {
                    const data = new FormData();
                    data.set("type", item.type);
                    setPending(true);
                    void installSystemTemplateAction(data)
                      .then((saved) => router.push(`/office/templates/${saved.id}`))
                      .catch((error) => setResult(error instanceof Error ? error.message : "השמירה נכשלה"))
                      .finally(() => setPending(false));
                    return;
                  }
                  open(item, "rename");
                }}
              />
            </Card>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[720px] text-start text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="p-3 font-medium">{t.name}</th>
                <th className="p-3 font-medium">{locale === "en" ? "Category" : "קטגוריה"}</th>
                <th className="p-3 font-medium">{t.content}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id} className="border-t border-line align-top">
                  <td className="p-3 font-medium">{item.name}</td>
                  <td className="p-3">{label(locale, item.category)}</td>
                  <td className="p-3">
                    <p className="line-clamp-2 text-muted">{item.body || item.intro}</p>
                    <Actions item={item} t={t} confirmId={confirmId} pending={pending} onOpen={open} onConfirm={setConfirmId} onRun={run} onEdit={() => item.kind === "document" ? router.push(`/office/templates/${item.id}`) : open(item, "preview")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">{t.history}</h2>
        {sent.length === 0 ? (
          <Card className="p-4 text-sm text-muted">{t.noHistory}</Card>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[860px] text-start text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  {[t.name, t.recipient, t.when, t.channel, t.delivery, t.signature, ""].map((heading) => (
                    <th key={heading || "actions"} className="p-3 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sent.map((item) => (
                  <tr key={item.id} className="border-t border-line">
                    <td className="p-3">{item.title}</td>
                    <td className="p-3">{item.recipient || "—"}</td>
                    <td className="p-3">{formatDateTime(item.at)}</td>
                    <td className="p-3">{item.channel || "—"}</td>
                    <td className="p-3">{item.delivery || "—"}</td>
                    <td className="p-3">{item.signature === "SIGNED" ? t.signed : item.signature || "—"}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {item.href && <Link href={item.href} className="text-cyan-2">{t.view}</Link>}
                        <button type="button" className="text-cyan-2" onClick={() => download(item.title, item.downloadText)}>{t.download}</button>
                        {item.canResend && (
                          <form action={resendDocumentAction}>
                            <input type="hidden" name="id" value={item.id} />
                            <input type="hidden" name="stay" value="templates" />
                            <button type="submit" className="text-cyan-2">{t.again}</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {active && mode && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy/80 p-3 sm:items-center">
          <Card className="max-h-[90vh] w-full max-w-3xl space-y-3 overflow-y-auto p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-medium">{active.name}</h2>
                <p className="text-xs text-muted">{label(locale, active.category)}</p>
              </div>
              <Button type="button" variant="ghost" onClick={() => setMode(null)}>{t.close}</Button>
            </div>
            <Field label={t.lead}>
              <select value={leadId} onChange={(event) => setLeadId(event.target.value)} className="w-full rounded-xl border border-line bg-navy px-3 py-2 text-sm">
                <option value="">{t.noLead}</option>
                {leads.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}{item.phone ? ` · ${item.phone}` : ""}</option>
                ))}
              </select>
            </Field>
            {mode === "rename" ? (
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData();
                  data.set("id", active.id);
                  data.set("kind", active.kind);
                  data.set("name", rename);
                  if (active.kind === "message") data.set("body", draft);
                  void run(renameCatalogTemplateAction, data);
                }}
              >
                <Field label={t.name}><Input value={rename} onChange={(event) => setRename(event.target.value)} required /></Field>
                {active.kind === "message" && (
                  <Field label={t.content}><Textarea name="body" rows={6} value={draft} onChange={(event) => setDraft(event.target.value)} /></Field>
                )}
                <Button type="submit" disabled={pending}>{active.kind === "message" ? t.edit : t.rename}</Button>
              </form>
            ) : (
              <>
                <Field label={mode === "send" ? t.content : t.preview}>
                  <Textarea rows={8} value={mode === "send" ? draft : previewText} readOnly={mode !== "send"} onChange={(event) => setDraft(event.target.value)} />
                </Field>
                <p className="text-xs text-muted">{t.manual}</p>
                {mode === "send" && (active.category === "whatsapp" || active.category === "reminder") && (
                  <form
                    className="grid gap-3 md:grid-cols-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (!greenActive) {
                        setResult("GREEN API לא מוגדר בשרת הזה");
                        return;
                      }
                      const data = new FormData(event.currentTarget);
                      data.set("body", draft);
                      data.set("templateKey", active.id);
                      data.set("clientRequestId", crypto.randomUUID());
                      setPending(true);
                      try {
                        const sentResult = await sendWhatsAppBatchAction(data);
                        setResult(sentResult.message);
                        router.refresh();
                      } catch (error) {
                        setResult(error instanceof Error ? error.message : "השליחה נכשלה");
                      } finally {
                        setPending(false);
                      }
                    }}
                  >
                    <p className="md:col-span-2 text-xs text-cyan-2">{t.green}</p>
                    <Field label={locale === "en" ? "Recipients" : "נמענים"}>
                      <select name="mode" defaultValue="phone" className="w-full rounded-xl border border-line bg-navy px-3 py-2 text-sm">
                        <option value="phone">{t.phone}</option>
                        <option value="selected">{locale === "en" ? "Selected clients" : "לקוחות שנבחרו"}</option>
                        <option value="optin">{locale === "en" ? "Approved list" : "רשימת תפוצה מאושרת"}</option>
                      </select>
                    </Field>
                    <Field label={t.phone}><Input name="phone" placeholder="05XXXXXXXX" /></Field>
                    <div className="md:col-span-2 max-h-28 space-y-1 overflow-y-auto text-xs">
                      {leads.filter((item) => item.phone).map((item) => (
                        <label key={item.id} className="flex items-center gap-2">
                          <input type="checkbox" name="leadId" value={item.id} />
                          <span>{item.name || item.phone}{item.optIn ? " · opt-in" : ""}</span>
                        </label>
                      ))}
                    </div>
                    <Field label={t.file}><Input name="fileUrl" type="url" placeholder="https://…/file.pdf" /></Field>
                    <Field label={locale === "en" ? "File name" : "שם הקובץ"}><Input name="fileName" /></Field>
                    <div className="md:col-span-2"><Button type="submit" disabled={pending}>{t.send}</Button></div>
                  </form>
                )}
                {mode === "send" && (active.category === "agreement" || active.category === "quote" || active.category === "general") && (
                  <form action={sendTemplateDirectAction} className="grid gap-3 md:grid-cols-2">
                    <input type="hidden" name="templateId" value={active.id} />
                    <input type="hidden" name="body" value={draft} />
                    <input type="hidden" name="title" value={active.title} />
                    <Field label={t.recipient}><Input name="fullName" required defaultValue={lead?.name || ""} /></Field>
                    <Field label={t.phone}><Input name="phone" required defaultValue={lead?.phone || ""} /></Field>
                    <input type="hidden" name="locale" value={locale} />
                    <div className="md:col-span-2"><Button type="submit">{t.send}</Button></div>
                  </form>
                )}
                {mode === "send" && active.category === "email" && (
                  <a
                    className="inline-flex rounded-xl bg-cyan px-4 py-2 text-sm font-medium text-navy"
                    href={`mailto:${lead?.email || ""}?subject=${encodeURIComponent(active.name)}&body=${encodeURIComponent(previewText)}`}
                  >
                    {t.mail}
                  </a>
                )}
              </>
            )}
            {result && <p className="text-sm text-muted">{result}</p>}
          </Card>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-4">
      <div className="text-2xl font-bold text-cyan-2">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </Card>
  );
}

function Filter({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-full px-3 py-1 text-xs ${active ? "bg-cyan text-navy" : "bg-navy-3 text-muted"}`}>
      {children}
    </button>
  );
}

function Actions({
  item,
  t,
  confirmId,
  pending,
  onOpen,
  onConfirm,
  onRun,
  onEdit,
}: {
  item: CatalogTemplate;
  t: (typeof TEXT)[Locale];
  confirmId: string;
  pending: boolean;
  onOpen: (item: CatalogTemplate, mode: "preview" | "send" | "rename") => void;
  onConfirm: (id: string) => void;
  onRun: (action: (data: FormData) => Promise<unknown>, data: FormData) => Promise<void>;
  onEdit: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2 text-xs">
      <button type="button" className="text-cyan-2" onClick={() => onOpen(item, "preview")}>{t.preview}</button>
      <button type="button" className="text-cyan-2" onClick={onEdit}>{t.edit}</button>
      <button
        type="button"
        className="text-cyan-2"
        onClick={() => {
          const data = new FormData();
          data.set("id", item.id);
          data.set("kind", item.kind);
          data.set("type", item.type);
          void onRun(duplicateCatalogTemplateAction, data);
        }}
      >
        {t.copy}
      </button>
      {item.kind !== "builtin" && <button type="button" className="text-cyan-2" onClick={() => onOpen(item, "rename")}>{t.rename}</button>}
      <button
        type="button"
        className="text-cyan-2"
        onClick={() => download(item.sourceFileName || item.name, [item.title, item.intro, item.body, item.footer].filter(Boolean).join("\n\n"), item.sourceDataUrl || undefined)}
      >
        {t.download}
      </button>
      <button type="button" className="text-cyan-2" onClick={() => onOpen(item, "send")}>{t.send}</button>
      {item.kind !== "builtin" && confirmId !== item.id && (
        <button type="button" className="text-rose-200" onClick={() => onConfirm(item.id)}>{t.remove}</button>
      )}
      {confirmId === item.id && (
        <button
          type="button"
          className="text-rose-200"
          disabled={pending}
          onClick={() => {
            const data = new FormData();
            data.set("id", item.id);
            data.set("kind", item.kind);
            void onRun(deleteCatalogTemplateAction, data);
            onConfirm("");
          }}
        >
          {t.confirm}
        </button>
      )}
      {confirmId === item.id && <button type="button" className="text-muted" onClick={() => onConfirm("")}>{t.cancel}</button>}
    </div>
  );
}
