"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { getCustomSourceHeaders, useLibrary } from "@/lib/storage";
import type { Chapter, MangaDetails } from "@/lib/types";

interface UpdateItem {
  mangaTitle: string;
  coverUrl: string;
  sourceId: string;
  mangaId: string;
  chapter: Chapter;
}

export default function UpdatesPage() {
  const { list, hydrated } = useLibrary();
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [loading, setLoading] = useState(false);

  const checkUpdates = useCallback(async () => {
    if (list.length === 0) {
      setUpdates([]);
      return;
    }
    setLoading(true);
    try {
      const sample = list.slice(0, 12);
      const results = await Promise.all(
        sample.map(async (entry) => {
          try {
            const res = await fetch(
              `/api/sources/${encodeURIComponent(
                entry.manga.sourceId
              )}/manga/${encodeURIComponent(entry.manga.id)}?lang=en`,
              { headers: getCustomSourceHeaders(entry.manga.sourceId) }
            );
            if (!res.ok) return [];
            const details = (await res.json()) as MangaDetails;
            return (details.chapters ?? []).slice(0, 3).map((chapter) => ({
              mangaTitle: details.title,
              coverUrl: details.coverUrl,
              sourceId: details.sourceId,
              mangaId: details.id,
              chapter,
            }));
          } catch {
            return [];
          }
        })
      );

      const flat = results.flat().sort((a, b) => {
        const ta = a.chapter.publishedAt
          ? new Date(a.chapter.publishedAt).getTime()
          : 0;
        const tb = b.chapter.publishedAt
          ? new Date(b.chapter.publishedAt).getTime()
          : 0;
        return tb - ta;
      });
      setUpdates(flat);
    } finally {
      setLoading(false);
    }
  }, [list]);

  useEffect(() => {
    if (!hydrated || list.length === 0) return;
    const timer = setTimeout(() => {
      void checkUpdates();
    }, 0);
    return () => clearTimeout(timer);
  }, [hydrated, list.length, checkUpdates]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-indigo-400" />
              Updates
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Latest chapters from series in your library
            </p>
          </div>

          <button
            onClick={checkUpdates}
            disabled={loading || list.length === 0}
            className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 disabled:opacity-50 flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Checking for new chapters...
          </div>
        ) : updates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
            Add series to your Library to track chapter updates here.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/70 rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
            {updates.map((item) => (
              <Link
                key={`${item.sourceId}:${item.chapter.id}`}
                href={`/read/${encodeURIComponent(
                  item.sourceId
                )}/${encodeURIComponent(item.mangaId)}/${encodeURIComponent(
                  item.chapter.id
                )}`}
                className="flex items-center gap-4 p-3.5 hover:bg-zinc-900 transition"
              >
                <div className="w-12 h-16 rounded-lg overflow-hidden bg-zinc-800 shrink-0">
                  {item.coverUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverUrl}
                      alt={item.mangaTitle}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-white truncate">
                    {item.mangaTitle}
                  </h3>
                  <p className="text-xs text-indigo-300 truncate mt-0.5">
                    {item.chapter.title}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {item.sourceId}
                    {item.chapter.publishedAt
                      ? ` • ${new Date(
                          item.chapter.publishedAt
                        ).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}