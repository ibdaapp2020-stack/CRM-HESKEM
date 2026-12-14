import Link from "next/link";
import { Badge, Button, Card } from "@/components/ui";
import { resendDocumentAction } from "@/features/documents/actions";
import { listDocuments } from "@/services/database";
import { formatDate, formatMoney } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = {
  QUOTE: "הצעת מחיר",
  CONTRACT: "הסכם",
  TERMS: "תקנון",
};

export default async function DocumentsPage() {
  const docs = await listDocuments();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">מסמכים לחתימה</h1>
          <p className="text-sm text-muted">
            תבנית קבועה של IBDA, עם התאמה לכל לקוח.
          </p>
        </div>
        <Link href="/office/leads">
          <Button>צור מכרטיס ליד</Button>
        </Link>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-3 py-2 text-start font-normal">לקוח</th>
              <th className="px-3 py-2 text-start font-normal">מסמך</th>
              <th className="px-3 py-2 text-start font-normal">סוג</th>
              <th className="px-3 py-2 text-start font-normal">תאריך</th>
              <th className="px-3 py-2 text-start font-normal">סכום</th>
              <th className="px-3 py-2 text-start font-normal">סטטוס</th>
              <th className="px-3 py-2 text-start font-normal">פעולה</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr key={doc.id} className="border-b border-line/50">
                <td className="px-3 py-2">{doc.lead?.fullName || "—"}</td>
                <td className="px-3 py-2">
                  <Link href={`/office/documents/${doc.id}`} className="text-cyan-2 hover:underline">{doc.title}</Link>
                </td>
                <td className="px-3 py-2">{TYPE_LABEL[doc.type] ?? doc.type}</td>
                <td className="px-3 py-2">{formatDate(doc.createdAt)}</td>
                <td className="px-3 py-2">{doc.total > 0 ? formatMoney(doc.total) : "—"}</td>
                <td className="px-3 py-2">
                  <Badge tone={doc.status === "SIGNED" ? "green" : "amber"}>{doc.status === "SIGNED" ? "נחתם" : doc.status}</Badge>
                </td>
                <td className="px-3 py-2">
                  {doc.status !== "DRAFT" && (
                    <form action={resendDocumentAction}>
                      <input type="hidden" name="id" value={doc.id} />
                      <Button type="submit" variant="outline">שלח שוב</Button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {docs.length === 0 && <p className="p-4 text-sm text-muted">אין מסמכים.</p>}
      </Card>
    </div>
  );
}
