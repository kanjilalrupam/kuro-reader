"use client";

import Link from "next/link";
import { Clock, Play, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useHistory } from "@/lib/storage";

export default function HistoryPage() {
  const { items, hydrated, clearHistory, removeHistoryItem } = useHistory();

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Clock className="w-6 h-6 text-indigo-400" />
              Reading History
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Resume where you left off across any source
            </p>
          </div>

          {items.length > 0 && (
            <button
              onClick={clearHistory}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-red-500/15 border border-zinc-800 hover:border-red-500/30 text-xs font-medium text-zinc-300 hover:text-red-300 flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
        </div>

        {!hydrated ? null : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
            No reading history yet. Open any chapter to start tracking!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-4 p-3.5 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 hover:border-zinc-700 transition"
              >
                <Link
                  href={`/manga/${encodeURIComponent(
                    item.sourceId
                  )}/${encodeURIComponent(item.mangaId)}`}
                  className="w-14 h-20 rounded-lg overflow-hidden bg-zinc-800 shrink-0"
                >
                  {item.coverUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverUrl}
                      alt={item.mangaTitle}
                      className="w-full h-full object-cover"
                    />
                  )}
                </Link>

                <div className="flex-1 min-w-0">
                  <Link
                    href={`/manga/${encodeURIComponent(
                      item.sourceId
                    )}/${encodeURIComponent(item.mangaId)}`}
                    className="text-sm font-semibold text-white hover:text-indigo-300 truncate block"
                  >
                    {item.mangaTitle}
                  </Link>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    {item.chapterTitle}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Page {item.page} / {item.totalPages} •{" "}
                    {new Date(item.updatedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={`/read/${encodeURIComponent(
                      item.sourceId
                    )}/${encodeURIComponent(
                      item.mangaId
                    )}/${encodeURIComponent(item.chapterId)}`}
                    className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition"
                    title="Resume Chapter"
                  >
                    <Play className="w-4 h-4" />
                  </Link>
                  <button
                    onClick={() => removeHistoryItem(item.id)}
                    className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-500 hover:text-red-300 transition"
                    title="Remove from history"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}