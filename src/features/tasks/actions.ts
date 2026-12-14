"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAppointment, updateAppointment } from "@/services/firestore/crm";

export async function createOfficeAppointmentAction(formData: FormData) {
  await requireStaff();
  const leadId = String(formData.get("leadId") || "");
  const title = String(formData.get("title") || "").trim();
  const scheduledAt = String(formData.get("scheduledAt") || "");
  if (!leadId || !title || !scheduledAt) throw new Error("חסרים לקוח, כותרת או מועד");
  const when = new Date(scheduledAt);
  if (Number.isNaN(when.getTime())) throw new Error("המועד לא תקין");
  await createAppointment({ leadId, title, scheduledAt: when, completed: false, notes: String(formData.get("notes") || "") });
  revalidatePath("/office/tasks");
}

export async function completeAppointmentAction(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") || "");
  if (!id) throw new Error("חסר מזהה");
  await updateAppointment(id, { completed: true });
  revalidatePath("/office/tasks");
}
