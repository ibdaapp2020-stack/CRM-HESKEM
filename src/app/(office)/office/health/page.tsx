import { HealthPanel } from "@/features/health/health-panel";

export default function HealthPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">מרכז בדיקת תקינות</h1>
        <p className="text-sm text-muted">
          תוצאות חיות של Firebase, Firestore, Vercel, GREEN API ו-WhatsApp. המסך אינו מציג אסימונים או מפתחות.
        </p>
      </div>
      <HealthPanel />
    </div>
  );
}
