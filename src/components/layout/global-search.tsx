"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Hit = { href: string; label: string; detail: string };
type Group = { type: string; items: Hit[] };

export function GlobalSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [fetched, setFetched] = useState<Group[]>([]);
  const [open, setOpen] = useState(false);
  const groups = query.trim().length < 2 ? [] : fetched;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        box.current?.querySelector("input")?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) return;
    const timer = window.setTimeout(async () => {
      const response = await fetch(`/api/office/search?q=${encodeURIComponent(needle)}`);
      if (!response.ok) return;
      const data = (await response.json()) as { groups?: Group[] };
      setFetched(data.groups ?? []);
      setOpen(true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => groups.length > 0 && setOpen(true)}
        placeholder="חיפוש לקוח, טלפון, מסמך…  Ctrl+K"
        className="w-full rounded-xl border border-line bg-navy-3 px-3 py-2 text-sm outline-none focus:border-cyan"
      />
      {open && groups.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-line bg-navy-2 p-2 shadow-none">
          {groups.map((group) => (
            <div key={group.type} className="mb-2">
              <div className="px-2 py-1 text-[10px] text-muted">{group.type}</div>
              {group.items.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  className="block w-full rounded-lg px-2 py-1.5 text-start text-sm hover:bg-navy-3"
                  onClick={() => {
                    setOpen(false);
                    setQuery("");
                    router.push(item.href);
                  }}
                >
                  <div>{item.label}</div>
                  <div className="text-xs text-muted">{item.detail}</div>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
