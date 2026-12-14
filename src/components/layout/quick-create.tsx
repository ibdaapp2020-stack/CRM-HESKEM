"use client";

import Link from "next/link";
import { useState } from "react";

const ITEMS = [
  { href: "/office/leads/new", label: "ליד חדש" },
  { href: "/office/inbox", label: "הודעת WhatsApp" },
  { href: "/office/documents/new", label: "הצעת מחיר / הסכם" },
  { href: "/office/tasks", label: "משימה או פגישה" },
  { href: "/office/projects", label: "הקמה" },
];

export function QuickCreate() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" className="rounded-xl bg-cyan px-3 py-2 text-sm font-medium text-navy" onClick={() => setOpen((value) => !value)}>
        חדש
      </button>
      {open && (
        <div className="absolute end-0 z-30 mt-1 w-48 rounded-xl border border-line bg-navy-2 p-1">
          {ITEMS.map((item) => (
            <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-navy-3" onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
