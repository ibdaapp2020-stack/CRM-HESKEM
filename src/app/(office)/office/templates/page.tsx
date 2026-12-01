import { TemplatesScreen, type CatalogTemplate, type LeadOption, type SentRecord } from "@/features/documents/components/templates-screen";
import { DEFAULT_DOCUMENT_TEMPLATES } from "@/features/documents/defaults";
import { greenConfigured } from "@/features/inbox/whatsapp/green-api";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getT } from "@/lib/locale";
import { listDocuments, listLeads, listMessageTemplateRows, listTemplateDeliveryRows, listTemplates } from "@/services/database";

type Category = CatalogTemplate["category"];

function categoryOf(type: string, category?: string): Category {
  const value = (category || type).toLowerCase();
  if (value === "agreement" || value === "contract") return "agreement";
  if (value === "quote") return "quote";
  if (value === "whatsapp") return "whatsapp";
  if (value === "email") return "email";
  if (value === "reminder") return "reminder";
  return "general";
}

function textOf(value: unknown) {
  return value == null ? "" : String(value);
}

function iso(value: unknown) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export default async function TemplatesPage() {
  const { locale } = await getT();
  const [documentsTemplates, messageTemplates, documents, leads, deliveries] = await Promise.all([
    listTemplates(),
    listMessageTemplateRows(),
    listDocuments(),
    listLeads(),
    listTemplateDeliveryRows(),
  ]);

  const savedNames = new Set(documentsTemplates.map((item) => textOf(item.name)));
  const templates: CatalogTemplate[] = [
    ...documentsTemplates.map((item) => ({
      id: textOf(item.id),
      kind: "document" as const,
      category: categoryOf(textOf(item.type), textOf(item.category)),
      type: textOf(item.type),
      name: textOf(item.name || item.title),
      title: textOf(item.title || item.name),
      intro: textOf(item.intro),
      body: textOf(item.body),
      footer: textOf(item.footer),
      sourceFileName: textOf(item.sourceFileName),
      sourceDataUrl: textOf(item.sourceDataUrl),
    })),
    ...messageTemplates.map((item) => ({
      id: textOf(item.key || item.id),
      kind: "message" as const,
      category: categoryOf(textOf(item.category || "WHATSAPP")),
      type: textOf(item.category || "WHATSAPP"),
      name: textOf(item.title || item.key),
      title: textOf(item.title || item.key),
      intro: "",
      body: textOf(item.body),
      footer: "",
      sourceFileName: textOf(item.sourceFileName),
      sourceDataUrl: textOf(item.sourceDataUrl),
    })),
    ...DEFAULT_DOCUMENT_TEMPLATES.filter((item) => !savedNames.has(item.name)).map((item) => ({
      id: `builtin:${item.type}`,
      kind: "builtin" as const,
      category: categoryOf(item.type),
      type: item.type,
      name: item.name,
      title: item.title,
      intro: item.intro,
      body: item.body,
      footer: item.footer,
      sourceFileName: "",
      sourceDataUrl: "",
    })),
  ];

  const people: LeadOption[] = leads.map((lead) => ({
    id: textOf(lead.id),
    name: textOf(lead.fullName),
    company: textOf(lead.company),
    phone: textOf(lead.phone),
    email: textOf(lead.email),
    optIn: textOf(lead.tags).includes("whatsapp_opt_in"),
  }));
  const peopleById = new Map(people.map((lead) => [lead.id, lead]));

  const sent: SentRecord[] = [
    ...documents
      .filter((document) => textOf(document.status) && textOf(document.status) !== "DRAFT")
      .map((document) => {
        const lead = document.lead;
        return {
          id: textOf(document.id),
          title: textOf(document.title),
          recipient: textOf(lead?.fullName),
          at: iso(document.updatedAt || document.createdAt),
          channel: textOf(document.deliveryChannel),
          delivery: textOf(document.status),
          signature: textOf(document.status) === "SIGNED" || (Array.isArray(document.signatures) && document.signatures.length > 0) ? "SIGNED" : "",
          href: `/office/documents/${textOf(document.id)}`,
          canResend: true,
          downloadText: [document.title, document.intro, document.body, document.footer].map(textOf).filter(Boolean).join("\n\n"),
        };
      }),
    ...deliveries.map((message) => {
      const lead = peopleById.get(textOf(message.leadId));
      return {
        id: `message:${textOf(message.id)}`,
        title: textOf(message.templateKey),
        recipient: lead?.name || "",
        at: iso(message.createdAt),
        channel: textOf(message.channel || "whatsapp"),
        delivery: textOf(message.status),
        signature: "",
        href: message.conversationId ? `/office/inbox?c=${textOf(message.conversationId)}` : null,
        canResend: false,
        downloadText: textOf(message.body),
      };
    }),
  ];

  return (
    <TemplatesScreen
      locale={locale}
      templates={templates}
      leads={people}
      sent={sent}
      databaseReady={isAdminConfigured()}
      greenActive={greenConfigured()}
    />
  );
}
