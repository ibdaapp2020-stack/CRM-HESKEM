import { receiveGreenWebhook } from "@/features/inbox/whatsapp/green-receive";

export function POST(request: Request) {
  return receiveGreenWebhook(request);
}
