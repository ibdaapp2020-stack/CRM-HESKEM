import Link from "next/link";
import { Card } from "@/components/ui";
import { listLeads, listReceipts } from "@/services/firestore/crm";
import { formatDateTime, formatMoney } from "@/lib/utils";

export default async function PaymentsPage() {
  const [receipts, leads] = await Promise.all([listReceipts(), listLeads()]);
  const names = new Map(leads.map((lead) => [String(lead.id), String(lead.fullName || "")]));
  const waiting = leads.filter((lead) => lead.stage === "PAYMENT");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">תשלומים</h1>
        <p className="text-sm text-muted">רק תקבולים שנשמרו, ולידים שנמצאים בשלב תשלום.</p>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-3 py-2 text-start font-normal">לקוח</th>
              <th className="px-3 py-2 text-start font-normal">סכום</th>
              <th className="px-3 py-2 text-start font-normal">אמצעי</th>
              <th className="px-3 py-2 text-start font-normal">תאריך</th>
            </tr>
          </thead>
          <tbody>
            {receipts.map((receipt) => (
              <tr key={String(receipt.id)} className="border-b border-line/50">
                <td className="px-3 py-2">
                  {receipt.leadId ? (
                    <Link href={`/office/leads/${receipt.leadId}`} className="text-cyan-2">{names.get(String(receipt.leadId)) || "לקוח"}</Link>
                  ) : "—"}
                </td>
                <td className="px-3 py-2">{formatMoney(Number(receipt.amount || 0))}</td>
                <td className="px-3 py-2">{String(receipt.method || "—")}</td>
                <td className="px-3 py-2">{formatDateTime(receipt.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {receipts.length === 0 && <p className="p-4 text-sm text-muted">אין תקבולים שמורים.</p>}
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-medium">ממתינים בשלב תשלום</h2>
        <div className="space-y-1 text-sm">
          {waiting.map((lead) => (
            <Link key={String(lead.id)} href={`/office/leads/${lead.id}`} className="block text-cyan-2">{String(lead.fullName)}</Link>
          ))}
          {waiting.length === 0 && <p className="text-muted">אין לידים בשלב תשלום.</p>}
        </div>
      </Card>
    </div>
  );
}
