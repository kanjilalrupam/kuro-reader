"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BookMarked, Compass, Search, Sparkles, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { MangaCard } from "@/components/MangaCard";
import { useLibrary } from "@/lib/storage";
import type { LibraryCategory } from "@/lib/types";

const CATEGORIES: Array<"All" | LibraryCategory> = [
  "All",
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped",
];

export default function LibraryPage() {
  const { list, hydrated, removeManga } = useLibrary();
  const [category, setCategory] = useState<"All" | LibraryCategory>("All");
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    return list.filter((entry) => {
      if (category !== "All" && entry.category !== category) return false;
      if (
        filter.trim() &&
        !entry.manga.title.toLowerCase().includes(filter.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [list, category, filter]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <BookMarked className="w-6 h-6 text-indigo-400" />
              Your Library
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              {list.length} {list.length === 1 ? "series" : "series"} saved across
              your sources
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter library..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                category === cat
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {!hydrated ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[3/4] rounded-xl bg-zinc-900 animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center max-w-xl mx-auto my-8">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center mx-auto mb-4">
              <Sparkles className="w-6 h-6 text-indigo-400" />
            </div>
            <h2 className="text-lg font-semibold text-white">
              {list.length === 0
                ? "Your library is empty"
                : "No matches in this category"}
            </h2>
            <p className="text-sm text-zinc-400 mt-1.5">
              Browse MangaDex, Manhwa, or Kuro Showcase and add your favorite
              series to track chapters and reading progress.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/browse"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition"
              >
                <Compass className="w-4 h-4" />
                Browse Sources
              </Link>
              <Link
                href="/sources"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm font-medium text-zinc-200 transition"
              >
                Manage Extensions
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filtered.map((entry) => (
              <div key={`${entry.manga.sourceId}:${entry.manga.id}`} className="relative group">
                <MangaCard
                  manga={entry.manga}
                  badge={entry.category}
                  subtitle={
                    entry.lastReadChapterTitle
                      ? `Last: ${entry.lastReadChapterTitle}`
                      : `${entry.readChapterIds.length} read`
                  }
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removeManga(entry.manga.sourceId, entry.manga.id);
                  }}
                  title="Remove from Library"
                  className="absolute top-2 right-2 z-10 p-1.5 rounded-lg bg-zinc-950/85 hover:bg-red-600 border border-zinc-700/80 text-zinc-300 hover:text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}