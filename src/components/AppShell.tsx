"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  BookMarked,
  Clock,
  Compass,
  Layers,
  Moon,
  Search,
  Sun,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth, useTheme } from "@/lib/storage";

const NAV_ITEMS = [
  { href: "/", label: "Library", icon: BookMarked },
  { href: "/updates", label: "Updates", icon: Sparkles },
  { href: "/history", label: "History", icon: Clock },
  { href: "/browse", label: "Browse", icon: Compass },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [quickQuery, setQuickQuery] = useState("");
  const { user, username } = useAuth();
  const { theme, toggleTheme } = useTheme();

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    router.push(`/browse?q=${encodeURIComponent(q)}`);
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-zinc-950 text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-zinc-800/80 bg-zinc-950/95 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-zinc-800/80">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-bold tracking-tight text-base text-white">
              KuroReader
            </span>
            <span className="block text-[10px] uppercase tracking-widest text-zinc-500">
              Multi-Source
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/25"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800/80 text-xs text-zinc-500">
          One-stop Manga &amp; Manhwa reader. Local library &amp; custom sources
          saved in browser.
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-60 flex flex-col min-h-screen pb-16 md:pb-0">
        <header className="sticky top-0 z-20 h-16 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 md:hidden">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
              <Layers className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="font-bold text-sm">KuroReader</span>
          </div>

          <form
            onSubmit={handleQuickSearch}
            className="flex-1 max-w-xl relative"
          >
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Global search across all enabled sources..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-zinc-900/90 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 transition"
            />
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-300 transition"
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>
            <Link
              href="/browse"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
            >
              <Compass className="w-3.5 h-3.5" />
              Explore
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition"
            >
              <User className="w-3.5 h-3.5 text-indigo-400" />
              <span className="max-w-[110px] truncate">
                {user ? `@${username || user.email?.split("@")[0]}` : "Sign In"}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 md:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur-md grid grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? "text-indigo-400" : "text-zinc-500"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}