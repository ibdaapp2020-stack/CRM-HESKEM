import { runDueWhatsApp } from "@/features/inbox/whatsapp/desk-actions";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim() || "";
  const header = request.headers.get("authorization") || "";
  if (!secret || header !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  const result = await runDueWhatsApp();
  return Response.json(result);
}
