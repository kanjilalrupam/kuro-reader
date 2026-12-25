"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Clock, Play, Search, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  fetchAniListUserMangaList,
  type AniListListEntry,
} from "@/lib/anilist";
import { useAniListAuth, useHistory } from "@/lib/storage";
import type { HistoryEntry } from "@/lib/types";

type MergedItem =
  | { kind: "local"; entry: HistoryEntry; aniList?: AniListListEntry }
  | { kind: "anilist"; aniList: AniListListEntry };

function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export default function HistoryPage() {
  const { items, hydrated, clearHistory, removeHistoryItem } = useHistory();
  const { aniListSession } = useAniListAuth();
  const [aniListItems, setAniListItems] = useState<AniListListEntry[]>([]);

  useEffect(() => {
    if (!aniListSession?.token) return;
    let active = true;
    void fetchAniListUserMangaList(aniListSession.token).then((list) => {
      if (active) setAniListItems(list);
    });
    return () => {
      active = false;
    };
  }, [aniListSession?.token]);

  const merged = useMemo<MergedItem[]>(() => {
    const activeAniList = aniListSession?.token ? aniListItems : [];
    const aniByTitle = new Map<string, AniListListEntry>();
    for (const a of activeAniList) aniByTitle.set(normTitle(a.title), a);

    const used = new Set<number>();
    const out: MergedItem[] = items.map((entry) => {
      const match = aniByTitle.get(normTitle(entry.mangaTitle));
      if (match) used.add(match.mediaId);
      return { kind: "local", entry, aniList: match };
    });

    for (const a of activeAniList) {
      if (used.has(a.mediaId)) continue;
      out.push({ kind: "anilist", aniList: a });
    }
    return out;
  }, [items, aniListItems, aniListSession?.token]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Clock className="w-6 h-6 text-indigo-400" />
              Reading History
              {aniListSession && aniListItems.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[11px] font-semibold text-sky-400">
                  AniList Synced ({aniListItems.length})
                </span>
              )}
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Resume where you left off across any source &amp; AniList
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

        {!hydrated ? null : merged.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
            No reading history yet. Open any chapter or connect AniList to sync!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {merged.map((m) => {
              if (m.kind === "local") {
                const item = m.entry;
                const pct =
                  item.totalPages > 0
                    ? Math.round((item.page / item.totalPages) * 100)
                    : 0;
                return (
                  <div
                    key={`local:${item.id}`}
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
                        {m.aniList ? ` • AniList Ch. ${m.aniList.progress}` : ""}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Page {item.page} / {item.totalPages} ({pct}%) •{" "}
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
                        title="Continue Reading"
                      >
                        <Play className="w-4 h-4 fill-current" />
                      </Link>
                      <button
                        onClick={() => removeHistoryItem(item.id)}
                        className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-red-300 transition"
                        title="Remove"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              }

              const a = m.aniList;
              return (
                <div
                  key={`anilist:${a.mediaId}`}
                  className="flex items-center gap-4 p-3.5 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 hover:border-zinc-700 transition"
                >
                  <Link
                    href={`/browse?q=${encodeURIComponent(a.title)}`}
                    className="w-14 h-20 rounded-lg overflow-hidden bg-zinc-800 shrink-0"
                  >
                    {a.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={a.coverUrl}
                        alt={a.title}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/browse?q=${encodeURIComponent(a.title)}`}
                      className="text-sm font-semibold text-white hover:text-indigo-300 truncate block"
                    >
                      {a.title}
                    </Link>
                    <p className="text-xs text-sky-400 truncate mt-0.5">
                      AniList • {a.status}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Ch. {a.progress}
                      {a.totalChapters ? ` / ${a.totalChapters}` : ""}
                      {a.updatedAt > 0
                        ? ` • ${new Date(a.updatedAt).toLocaleString()}`
                        : ""}
                    </p>
                  </div>

                  <Link
                    href={`/browse?q=${encodeURIComponent(a.title)}`}
                    className="p-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white transition shrink-0"
                    title="Find & Read"
                  >
                    <Search className="w-4 h-4" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}