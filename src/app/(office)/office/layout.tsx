import { OfficeShell } from "@/components/layout/office-shell";
import { requireStaff } from "@/lib/auth";
import { getT } from "@/lib/locale";

export default async function OfficeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireStaff();
  const { locale } = await getT();
  return (
    <OfficeShell
      user={user}
      locale={locale}
    >
      {children}
    </OfficeShell>
  );
}
