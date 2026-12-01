export const TEMPLATE_VARIABLES = [
  { key: "clientName", token: "{{clientName}}", he: "שם לקוח", ar: "اسم العميل", en: "Client name" },
  { key: "businessName", token: "{{businessName}}", he: "שם העסק", ar: "اسم النشاط", en: "Business name" },
  { key: "phone", token: "{{phone}}", he: "טלפון", ar: "الهاتف", en: "Phone" },
  { key: "email", token: "{{email}}", he: "מייל", ar: "البريد", en: "Email" },
  { key: "date", token: "{{date}}", he: "תאריך", ar: "التاريخ", en: "Date" },
  { key: "amount", token: "{{amount}}", he: "סכום לתשלום", ar: "المبلغ", en: "Amount due" },
  { key: "documentNumber", token: "{{documentNumber}}", he: "מספר מסמך", ar: "رقم المستند", en: "Document number" },
  { key: "signLink", token: "{{signLink}}", he: "קישור לחתימה", ar: "رابط التوقيع", en: "Signature link" },
  { key: "payLink", token: "{{payLink}}", he: "קישור לתשלום", ar: "رابط الدفع", en: "Payment link" },
] as const;

export type TemplateValues = Partial<Record<(typeof TEMPLATE_VARIABLES)[number]["key"], string>>;

export function fillTemplate(text: string, values: TemplateValues) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (token, key: string) => {
    const value = values[key as keyof TemplateValues];
    return value ? value : token;
  });
}
