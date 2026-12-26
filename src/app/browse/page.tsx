"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Compass, Flame, Loader2, Search, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { MangaCard } from "@/components/MangaCard";
import { getCustomSourceHeaders, useSourceConfig } from "@/lib/storage";
import type { BrowseResult, MangaItem, SourceInfo } from "@/lib/types";

type FormatFilter = "all" | "manhwa" | "manga" | "manhua";

function BrowseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const { enabledIds, hydrated } = useSourceConfig();
  const [mode, setMode] = useState<"popular" | "latest" | "search">(
    initialQuery ? "search" : "popular"
  );
  const [format, setFormat] = useState<FormatFilter>("all");
  const [selectedSource, setSelectedSource] = useState<string>("all");
  const [availableSources, setAvailableSources] = useState<SourceInfo[]>([]);

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.sources)) setAvailableSources(d.sources);
      })
      .catch(() => {});
  }, []);
  const [queryInput, setQueryInput] = useState(initialQuery);

  const [items, setItems] = useState<MangaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchUnifiedPage = useCallback(
    async (
      targetMode: "popular" | "latest" | "search",
      targetFormat: FormatFilter,
      targetPage: number,
      q?: string
    ) => {
      if (!hydrated) return;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          mode: targetMode,
          type: targetFormat,
          page: String(targetPage),
          sources: selectedSource === "all" ? enabledIds.join(",") : selectedSource,
        });
        if (q?.trim()) params.set("q", q.trim());

        const res = await fetch(`/api/unified/browse?${params.toString()}`, {
          headers: getCustomSourceHeaders(),
        });
        const data = (await res.json()) as BrowseResult & { error?: string };
        if (!res.ok) throw new Error(data.error || "Failed to load catalog");

        setItems((prev) =>
          targetPage === 1 ? data.items : [...prev, ...data.items]
        );
        setHasNextPage(data.hasNextPage);
        setPage(data.page);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load catalog");
      } finally {
        setLoading(false);
      }
    },
    [enabledIds, hydrated, selectedSource]
  );

  useEffect(() => {
    if (!hydrated) return;
    const q = searchParams.get("q") ?? "";
    const timer = setTimeout(() => {
      if (q.trim()) {
        setQueryInput(q);
        setMode("search");
        void fetchUnifiedPage("search", format, 1, q);
      } else {
        void fetchUnifiedPage(mode === "search" ? "popular" : mode, format, 1);
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, searchParams, format]);

  function handleModeSwitch(nextMode: "popular" | "latest") {
    setMode(nextMode);
    setQueryInput("");
    if (searchParams.get("q")) {
      router.replace("/browse");
    }
    void fetchUnifiedPage(nextMode, format, 1);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = queryInput.trim();
    if (!q) {
      setMode("popular");
      router.replace("/browse");
      void fetchUnifiedPage("popular", format, 1);
      return;
    }
    setMode("search");
    void fetchUnifiedPage("search", format, 1, q);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Compass className="w-6 h-6 text-indigo-400" />
            Browse All Manga &amp; Manhwa
          </h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            Unified catalog across all enabled sources &amp; scanlation groups
          </p>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex items-center gap-2 w-full md:w-auto"
        >
          <div className="relative flex-1 md:w-80">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search any title across all sources..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
          >
            Search
          </button>
        </form>
      </div>

      {/* Format Filter + Popular/Latest Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              ["all", "All"],
              ["manhwa", "Manhwa / Webtoon"],
              ["manga", "Manga"],
              ["manhua", "Manhua"],
            ] as Array<[FormatFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFormat(key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                format === key
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
              }`}
            >
              {label}
            </button>
          ))}

          <select
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            aria-label="Filter by source or scanlation group"
            className="h-8 px-3 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-indigo-500/60"
          >
            <option value="all">All Sources &amp; Groups</option>
            {availableSources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
          <button
            onClick={() => handleModeSwitch("popular")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
              mode === "popular"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            Popular
          </button>
          <button
            onClick={() => handleModeSwitch("latest")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
              mode === "latest"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            Latest
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] rounded-xl bg-zinc-900 animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 text-zinc-500 text-sm">
          No titles found. Try another query or filter.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {items.map((manga) => (
            <MangaCard key={`${manga.sourceId}:${manga.id}`} manga={manga} />
          ))}
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center pt-4">
          <button
            disabled={loading}
            onClick={() =>
              void fetchUnifiedPage(
                mode,
                format,
                page + 1,
                mode === "search" ? queryInput : undefined
              )
            }
            className="px-6 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm font-medium text-zinc-200 disabled:opacity-50 flex items-center gap-2 transition"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Load More
          </button>
        </div>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-20 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Loading catalog...
          </div>
        }
      >
        <BrowseContent />
      </Suspense>
    </AppShell>
  );
}