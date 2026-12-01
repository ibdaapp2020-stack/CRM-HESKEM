"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { DEFAULT_DOCUMENT_TEMPLATES } from "@/features/documents/defaults";
import {
  createDocumentTemplate,
  deleteDocumentTemplate,
  deleteMessageTemplate,
  getDocumentTemplate,
  getMessageTemplateByKey,
  listDocumentTemplates,
  saveMessageTemplate,
  updateDocumentTemplate,
} from "@/services/firestore/crm";

const DOCUMENT_TYPE: Record<string, string> = {
  agreement: "CONTRACT",
  quote: "QUOTE",
  general: "TERMS",
};

function refresh() {
  revalidatePath("/office/templates");
}

export async function createCatalogTemplateAction(formData: FormData) {
  await requireStaff();
  const category = String(formData.get("category") || "general");
  const name = String(formData.get("name") || "").trim();
  const title = String(formData.get("title") || name).trim();
  const body = String(formData.get("body") || "");
  const intro = String(formData.get("intro") || "");
  const footer = String(formData.get("footer") || "");
  const sourceFileName = String(formData.get("sourceFileName") || "").trim() || null;
  const sourceDataUrl = String(formData.get("sourceDataUrl") || "").trim() || null;
  if (!name) throw new Error("חסר שם לתבנית");
  if (sourceDataUrl && !sourceDataUrl.startsWith("data:application/pdf")) {
    throw new Error("אפשר לשמור רק קובץ PDF שהועלה מהמחשב");
  }

  if (category === "whatsapp" || category === "email" || category === "reminder") {
    const saved = await saveMessageTemplate({
      category,
      title: name,
      body: body || intro,
      sourceFileName,
      sourceDataUrl,
    });
    refresh();
    return { id: String(saved.id) };
  }

  const saved = await createDocumentTemplate({
    type: DOCUMENT_TYPE[category] || "TERMS",
    category,
    name,
    title: title || name,
    intro,
    body,
    footer,
    sourceFileName,
    sourceDataUrl,
    isDefault: false,
  });
  refresh();
  return { id: String(saved.id) };
}

export async function installSystemTemplateAction(formData: FormData) {
  await requireStaff();
  const type = String(formData.get("type") || "");
  const source = DEFAULT_DOCUMENT_TEMPLATES.find((item) => item.type === type);
  if (!source) throw new Error("תבנית מערכת לא נמצאה");
  const existing = await listDocumentTemplates();
  const savedAlready = existing.find((item) => item.name === source.name);
  if (savedAlready) return { id: String(savedAlready.id) };
  const saved = await createDocumentTemplate({
    type: source.type,
    name: source.name,
    title: source.title,
    intro: source.intro,
    body: source.body,
    footer: source.footer,
    isDefault: true,
    lineItemsJson: "[]",
  });
  refresh();
  return { id: String(saved.id) };
}

export async function duplicateCatalogTemplateAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  const kind = String(formData.get("kind") || "");
  if (kind === "message") {
    const current = await getMessageTemplateByKey(id);
    if (!current) throw new Error("תבנית לא נמצאה");
    const saved = await saveMessageTemplate({
      category: current.category || "whatsapp",
      title: `${current.title} — עותק`,
      body: current.body,
      sourceFileName: current.sourceFileName,
      sourceDataUrl: current.sourceDataUrl,
    });
    refresh();
    return { id: String(saved.id) };
  }
  if (kind === "builtin") return installSystemTemplateAction(formData);
  const current = await getDocumentTemplate(id);
  if (!current) throw new Error("תבנית לא נמצאה");
  const fields = { ...current };
  delete fields.id;
  const saved = await createDocumentTemplate({
    ...fields,
    name: `${current.name} — עותק`,
    isDefault: false,
  });
  refresh();
  return { id: String(saved.id) };
}

export async function renameCatalogTemplateAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  const kind = String(formData.get("kind") || "");
  const name = String(formData.get("name") || "").trim();
  if (!name) throw new Error("חסר שם");
  if (kind === "message") {
    const body = formData.get("body");
    await saveMessageTemplate({ key: id, title: name, ...(body == null ? {} : { body: String(body) }) });
  }
  else await updateDocumentTemplate(id, { name, title: name });
  refresh();
  return { ok: true };
}

export async function deleteCatalogTemplateAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  const kind = String(formData.get("kind") || "");
  if (kind === "builtin") throw new Error("תבנית מערכת נשארת בקוד");
  if (kind === "message") await deleteMessageTemplate(id);
  else await deleteDocumentTemplate(id);
  refresh();
  return { ok: true };
}
