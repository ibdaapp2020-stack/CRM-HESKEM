import { Card } from "@/components/ui";
import { STAGE_META, type Stage } from "@/features/leads/pipeline";
import { countLeadsByStage, listDocuments } from "@/services/firestore/crm";

export default async function ReportsPage() {
  const [counts, documents] = await Promise.all([countLeadsByStage(), listDocuments()]);
  const signed = documents.filter((document) => document.status === "SIGNED").length;
  const openDocs = documents.length - signed;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">דוחות</h1>
        <p className="text-sm text-muted">ספירה מתוך הנתונים השמורים.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="p-4"><div className="text-xs text-muted">מסמכים</div><div className="text-2xl font-bold">{documents.length}</div></Card>
        <Card className="p-4"><div className="text-xs text-muted">נחתמו</div><div className="text-2xl font-bold">{signed}</div></Card>
        <Card className="p-4"><div className="text-xs text-muted">עדיין פתוחים</div><div className="text-2xl font-bold">{openDocs}</div></Card>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-3 py-2 text-start font-normal">שלב</th>
              <th className="px-3 py-2 text-start font-normal">כמות</th>
            </tr>
          </thead>
          <tbody>
            {counts.map((row) => (
              <tr key={row.stage} className="border-b border-line/50">
                <td className="px-3 py-2">{STAGE_META[row.stage as Stage]?.label ?? row.stage}</td>
                <td className="px-3 py-2">{row._count._all}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
