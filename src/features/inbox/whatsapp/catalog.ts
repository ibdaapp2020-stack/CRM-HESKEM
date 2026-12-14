export const STARTER_TEMPLATES = [
  { key: "welcome", title: "ברוכים הבאים", body: "שלום {{clientName}}, כאן {{businessName}}. נשמח לעזור." },
  { key: "send-agreement", title: "שליחת הסכם", body: "שלום {{clientName}}, ההסכם {{documentNumber}} מוכן לחתימה: {{signLink}}" },
  { key: "sign-reminder", title: "תזכורת לחתימה", body: "תזכורת לחתימה על הסכם {{documentNumber}} עד {{date}}: {{signLink}}" },
  { key: "sign-confirmed", title: "אישור חתימה", body: "החתימה על הסכם {{documentNumber}} התקבלה. תודה {{clientName}}." },
  { key: "payment-reminder", title: "תזכורת לתשלום", body: "יתרה לתשלום עבור הסכם {{documentNumber}}: {{amount}}. {{payLink}}" },
  { key: "payment-confirmed", title: "אישור תשלום", body: "התשלום עבור הסכם {{documentNumber}} התקבל. תודה." },
  { key: "follow-up", title: "הודעת מעקב", body: "שלום {{clientName}}, זו הודעת מעקב מ{{agentName}}." },
  { key: "service-update", title: "עדכון שירות", body: "עדכון לגבי השירות מול {{businessName}}. נציג: {{agentName}}." },
  { key: "general", title: "הודעה כללית", body: "שלום {{clientName}}, {{businessName}} יוצר קשר." },
] as const;

export const AUTOMATIONS = [
  { id: "new-client", title: "לקוח חדש", detail: "הודעת ברוכים הבאים אחרי יצירת לקוח" },
  { id: "new-agreement", title: "הסכם חדש", detail: "הודעה כשנוצר הסכם" },
  { id: "agreement-sent", title: "הסכם נשלח לחתימה", detail: "כבר נשלח ידנית ממסך המסמך" },
  { id: "agreement-unsigned", title: "הסכם שטרם נחתם", detail: "תזכורת רק אם האוטומציה הופעלה" },
  { id: "agreement-signed", title: "הסכם שנחתם", detail: "אישור חתימה" },
  { id: "payment-due", title: "תשלום צפוי", detail: "תזכורת לפני מועד" },
  { id: "payment-late", title: "תשלום באיחור", detail: "תזכורת אחרי המועד" },
  { id: "payment-received", title: "תשלום שהתקבל", detail: "אישור תשלום" },
  { id: "meeting", title: "תזכורת לפגישה", detail: "לפי מועד שנשמר" },
  { id: "follow-up", title: "הודעת מעקב", detail: "מעקב ידני שהופעל" },
  { id: "repeat", title: "הודעה חוזרת", detail: "חזרה במועד שמור" },
] as const;

export function automationKey(id: string) {
  return `whatsapp_automation_${id}`;
}
