import { getSession } from "@/lib/auth";
import { listDocuments, listProjects, searchLeads } from "@/services/firestore/crm";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "STAFF") return Response.json({ groups: [] }, { status: 401 });
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) return Response.json({ groups: [] });
  const needle = query.toLowerCase();
  const [leads, documents, projects] = await Promise.all([searchLeads(undefined, query), listDocuments(), listProjects()]);
  const groups = [
    {
      type: "לקוחות",
      items: leads.slice(0, 8).map((lead) => ({
        href: `/office/leads/${lead.id}`,
        label: String(lead.fullName || "לקוח"),
        detail: String(lead.phone || lead.company || ""),
      })),
    },
    {
      type: "מסמכים",
      items: documents
        .filter((document) =>
          [document.title, document.lead?.fullName, document.type].some((value) => String(value ?? "").toLowerCase().includes(needle)),
        )
        .slice(0, 8)
        .map((document) => ({
          href: `/office/documents/${document.id}`,
          label: String(document.title || "מסמך"),
          detail: String(document.lead?.fullName || document.type || ""),
        })),
    },
    {
      type: "הקמות",
      items: projects
        .filter((project) => [project.name, project.lead?.fullName].some((value) => String(value ?? "").toLowerCase().includes(needle)))
        .slice(0, 8)
        .map((project) => ({
          href: `/office/projects/${project.id}`,
          label: String(project.name || "הקמה"),
          detail: String(project.lead?.fullName || project.status || ""),
        })),
    },
  ].filter((group) => group.items.length > 0);
  return Response.json({ groups });
}
