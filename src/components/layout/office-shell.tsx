"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  FileSignature,
  FolderKanban,
  LayoutDashboard,
  Menu,
  MessageCircle,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  SunMedium,
  Moon,
  Users,
  Wallet,
  ListTodo,
  BarChart3,
} from "lucide-react";
import { BrandMark } from "@/components/shared/brand";
import { LogoutButton } from "@/components/shared/logout-button";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { GlobalSearch } from "@/components/layout/global-search";
import { QuickCreate } from "@/components/layout/quick-create";
import type { SessionUser } from "@/lib/session";
import type { Locale } from "@/lib/i18n";

const LINKS = [
  { href: "/office", label: "ראשי", icon: LayoutDashboard },
  { href: "/office/leads", label: "לקוחות ולידים", icon: Users },
  { href: "/office/inbox", label: "מרכז הודעות", icon: MessageCircle },
  { href: "/office/tasks", label: "משימות", icon: ListTodo },
  { href: "/office/tasks?view=calendar", label: "יומן", icon: CalendarDays },
  { href: "/office/documents", label: "מסמכים והסכמים", icon: FileSignature },
  { href: "/office/payments", label: "תשלומים", icon: Wallet },
  { href: "/office/projects", label: "הקמות", icon: FolderKanban },
  { href: "/office/reports", label: "דוחות", icon: BarChart3 },
  { href: "/office/settings", label: "הגדרות", icon: Settings },
];

function titleFor(pathname: string) {
  const match = [...LINKS].reverse().find((link) => pathname === link.href.split("?")[0] || pathname.startsWith(`${link.href.split("?")[0]}/`));
  if (pathname === "/office") return "ראשי";
  return match?.label ?? "IBDA";
}

export function OfficeShell({
  user,
  locale,
  children,
}: {
  user: SessionUser;
  locale: Locale;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && localStorage.getItem("ibda_nav") === "compact");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() =>
    typeof window !== "undefined" && localStorage.getItem("ibda_theme") === "light" ? "light" : "dark",
  );

  function toggleNav() {
    const next = !compact;
    setCompact(next);
    localStorage.setItem("ibda_nav", next ? "compact" : "full");
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("ibda_theme", next);
  }

  const nav = (
    <nav className="flex h-full flex-col gap-1 p-2">
      <div className={`mb-3 flex items-center gap-2 px-1 ${compact ? "justify-center" : ""}`}>
        <BrandMark size={36} />
        {!compact && <span className="text-sm font-semibold">IBDA</span>}
      </div>
      {LINKS.map((link) => {
        const href = link.href.split("?")[0];
        const active = href === "/office" ? pathname === "/office" : pathname === href || pathname.startsWith(`${href}/`);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            title={link.label}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${
              active ? "bg-cyan text-navy" : "text-muted hover:bg-navy-3 hover:text-ink"
            } ${compact ? "justify-center px-2" : ""}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!compact && <span className="truncate">{link.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className={`sticky top-0 hidden h-screen shrink-0 border-e border-line bg-navy-2 lg:block ${compact ? "w-16" : "w-60"}`}>
        {nav}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} aria-label="סגור תפריט" />
          <aside className="absolute inset-y-0 start-0 w-64 border-e border-line bg-navy-2">{nav}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-navy/90 px-3 py-2 backdrop-blur">
          <button type="button" className="rounded-lg p-2 text-muted hover:bg-navy-3 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="תפריט">
            <Menu className="h-4 w-4" />
          </button>
          <button type="button" className="hidden rounded-lg p-2 text-muted hover:bg-navy-3 lg:inline-flex" onClick={toggleNav} aria-label="כווץ תפריט">
            {compact ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
          </button>
          <h1 className="hidden text-sm font-medium sm:block">{titleFor(pathname)}</h1>
          <GlobalSearch />
          <QuickCreate />
          <button type="button" className="rounded-lg p-2 text-muted hover:bg-navy-3" onClick={toggleTheme} aria-label="מצב תצוגה">
            {theme === "dark" ? <SunMedium className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <LanguageSwitcher locale={locale} />
          <span className="hidden max-w-32 truncate text-xs text-muted md:inline">{user.name}</span>
          <LogoutButton />
        </header>
        <main className="min-w-0 flex-1 px-4 py-4">{children}</main>
      </div>
    </div>
  );
}
