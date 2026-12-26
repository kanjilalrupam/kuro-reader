"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  ExternalLink,
  Loader2,
  Trash2,
  Tv,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { fetchAniListInfo, type AniListMangaInfo } from "@/lib/anilist";

import {
  getCustomSourceHeaders,
  mangaKey,
  useLibrary,
} from "@/lib/storage";
import type {
  ChapterVariant,
  LibraryCategory,
  UnifiedChapterGroup,
  UnifiedMangaResponse,
} from "@/lib/types";

const CATEGORIES: LibraryCategory[] = [
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped",
];

function MangaDetailContent() {
  const params = useParams<{ sourceId: string; mangaId: string }>();
  const sourceId = decodeURIComponent(params.sourceId);
  const mangaId = decodeURIComponent(params.mangaId);

  const { entries, addOrUpdateManga, removeManga, markChapterRead } =
    useLibrary();
  const libraryEntry = entries[mangaKey(sourceId, mangaId)];

  const [unified, setUnified] = useState<UnifiedMangaResponse | null>(null);
  const lang = "en";
  const [sortDesc, setSortDesc] = useState(true);
  const [loadedKey, setLoadedKey] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [aniList, setAniList] = useState<AniListMangaInfo | null>(null);
  

  const currentKey = `${sourceId}:${mangaId}:${lang}`;
  const loading = loadedKey !== currentKey;

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      sourceId,
      mangaId,
      lang,
      sources: "mangadex,weebcentral,webtoons,suwayomi,kuro-showcase",
    });

    fetch(`/api/unified/manga?${qs.toString()}`, {
      headers: getCustomSourceHeaders(sourceId),
    })
      .then(async (res) => {
        const data = (await res.json()) as UnifiedMangaResponse & {
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load manga");
        if (active) {
          setError(null);
          setUnified(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load");
        }
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });

    return () => {
      active = false;
    };
  }, [sourceId, mangaId, lang, currentKey]);

  const details = unified?.primary ?? null;

  useEffect(() => {
    const title = details?.title;
    if (!title) return;
    let active = true;
    void fetchAniListInfo(title).then((info) => {
      if (active) setAniList(info);
    });
    return () => {
      active = false;
    };
  }, [details?.title]);



  const sortedGroups = useMemo<UnifiedChapterGroup[]>(() => {
    if (!unified) return [];
    const mapped = [...unified.groups];
    mapped.sort((a, b) => {
      const na = a.chapterNumber ?? -1;
      const nb = b.chapterNumber ?? -1;
      return sortDesc ? nb - na : na - nb;
    });
    return mapped;
  }, [unified, sortDesc]);

  const readSet = useMemo(
    () => new Set(libraryEntry?.readChapterIds ?? []),
    [libraryEntry]
  );

  function buildReaderHref(variant: ChapterVariant): string {
    const qs = new URLSearchParams({
      primarySource: sourceId,
      primaryManga: mangaId,
    });
    return `/read/${encodeURIComponent(variant.sourceId)}/${encodeURIComponent(
      variant.mangaId
    )}/${encodeURIComponent(variant.id)}?${qs.toString()}`;
  }

  const resumeVariant = useMemo(() => {
    if (sortedGroups.length === 0) return null;
    if (libraryEntry?.lastReadChapterId) {
      for (const g of sortedGroups) {
        const found = g.variants.find(
          (v) => v.id === libraryEntry.lastReadChapterId
        );
        if (found) return found;
      }
    }
    const ascending = [...sortedGroups].sort(
      (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
    );
    const firstUnread = ascending.find(
      (g) => !g.variants.some((v) => readSet.has(v.id))
    );
    return (firstUnread ?? ascending[0]).variants[0];
  }, [sortedGroups, libraryEntry, readSet]);

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          href="/browse"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Browse
        </Link>

        {loading ? (
          <div className="flex items-center justify-center py-24 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Loading series details...
          </div>
        ) : error || !details ? (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-6 text-sm text-red-300">
            {error || "Series not found"}
          </div>
        ) : (
          <>
            <div className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900/50">
              {(details.coverUrl || aniList?.coverUrl) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={aniList?.coverUrl || details.coverUrl || ""}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-110 pointer-events-none"
                />
              )}
              <div className="relative p-5 sm:p-8 flex flex-col sm:flex-row gap-6">
                <div className="w-36 sm:w-44 shrink-0 mx-auto sm:mx-0">
                  <div className="aspect-[3/4] rounded-xl overflow-hidden border border-zinc-700/60 bg-zinc-900 shadow-2xl">
                    {(details.coverUrl || aniList?.coverUrl) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={aniList?.coverUrl || details.coverUrl || ""}
                        alt={details.title}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </div>
                </div>

                <div className="flex-1 space-y-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {details.isWebtoon && (
                        <span className="px-2 py-0.5 rounded bg-violet-600/80 text-[11px] font-semibold text-white uppercase">
                          Webtoon
                        </span>
                      )}
                      {details.status && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300 capitalize">
                          {details.status}
                        </span>
                      )}
                      {aniList?.averageScore != null && (
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[11px] font-semibold text-sky-300">
                          AniList {aniList.averageScore}%
                        </span>
                      )}
                      {aniList?.averageScore != null && (
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[11px] font-semibold text-sky-300">
                          AniList {aniList.averageScore}%
                        </span>
                      )}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
                      {aniList?.title || details.title}
                    </h1>
                    {aniList && aniList.altTitles.length > 0 && (
                      <p className="text-xs text-zinc-400 mt-1 line-clamp-2">
                        Alternative names: {aniList.altTitles.slice(0, 5).join(" • ")}
                      </p>
                    )}
                    {(details.author || details.artist) && (
                      <p className="text-sm text-zinc-400 mt-1">
                        {details.author}
                        {details.artist && details.artist !== details.author
                          ? ` • Art: ${details.artist}`
                          : ""}
                      </p>
                    )}
                  </div>

                  {details.tags && details.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {details.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-0.5 rounded-full bg-zinc-950/70 border border-zinc-800 text-xs text-zinc-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl whitespace-pre-line line-clamp-4">
                    {details.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {resumeVariant && (
                      <Link
                        href={buildReaderHref(resumeVariant)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition"
                      >
                        <BookOpen className="w-4 h-4" />
                        {libraryEntry?.lastReadChapterId
                          ? `Continue (${resumeVariant.title})`
                          : "Start Reading"}
                      </Link>
                    )}

                    {libraryEntry ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={libraryEntry.category}
                          onChange={(e) =>
                            addOrUpdateManga(
                              details,
                              e.target.value as LibraryCategory
                            )
                          }
                          className="h-10 px-3 rounded-xl bg-zinc-900 border border-indigo-500/40 text-xs font-semibold text-indigo-300 focus:outline-none"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => removeManga(sourceId, mangaId)}
                          className="h-10 px-3 rounded-xl bg-zinc-900 hover:bg-red-500/15 border border-zinc-800 hover:border-red-500/40 text-zinc-400 hover:text-red-300 transition"
                          title="Remove from Library"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => addOrUpdateManga(details, "Reading")}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-sm font-semibold text-zinc-100 transition"
                      >
                        <Bookmark className="w-4 h-4 text-indigo-400" />
                        Add to Library
                      </button>
                    )}

                    {libraryEntry && (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                        <BookmarkCheck className="w-4 h-4" />
                        In Library
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {aniList?.animeAdaptation && (
              <a
                href={aniList.animeAdaptation.siteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-2xl border border-indigo-500/30 bg-zinc-900/70 hover:bg-zinc-900 p-3.5 transition"
              >
                {aniList.animeAdaptation.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={aniList.animeAdaptation.coverUrl}
                    alt={aniList.animeAdaptation.title}
                    className="w-12 h-16 rounded-lg object-cover bg-zinc-950 shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                    <Tv className="w-3.5 h-3.5" />
                    Anime Adaptation
                  </div>
                  <p className="text-sm font-bold text-white truncate mt-0.5">
                    {aniList.animeAdaptation.title}
                  </p>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    {[
                      aniList.animeAdaptation.episodes
                        ? `${aniList.animeAdaptation.episodes} Episodes`
                        : null,
                      aniList.animeAdaptation.status,
                      aniList.animeAdaptation.averageScore
                        ? `★ ${aniList.animeAdaptation.averageScore}%`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                </div>
                <ExternalLink className="w-4 h-4 text-indigo-400 shrink-0" />
              </a>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">
                  Chapters ({sortedGroups.length})
                </h2>

                <div className="flex flex-wrap items-center gap-2">


                  <button
                    onClick={() => setSortDesc((v) => !v)}
                    className="h-9 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    {sortDesc ? "Newest First" : "Oldest First"}
                  </button>
                </div>
              </div>

              {sortedGroups.length === 0 ? (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-500">
                  No chapters available in this language. Try switching to All
                  Languages.
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
                  {sortedGroups.map((group) => {
                    const active = group.variants[0];
                    const isRead = group.variants.some((v) => readSet.has(v.id));

                    return (
                      <div
                        key={group.key}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-900/90 transition"
                      >
                        <Link
                          href={buildReaderHref(active)}
                          className="flex-1 min-w-0"
                        >
                          <div
                            className={`text-sm font-medium truncate ${
                              isRead ? "text-zinc-500" : "text-zinc-100"
                            }`}
                          >
                            {active.title}
                          </div>
                          <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="uppercase">{active.lang}</span>
                            {active.scanlator && (
                              <span>• {active.scanlator}</span>
                            )}
                            {active.publishedAt && (
                              <span>
                                •{" "}
                                {new Date(
                                  active.publishedAt
                                ).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </Link>

                        {libraryEntry && (
                          <button
                            onClick={() =>
                              markChapterRead(
                                sourceId,
                                mangaId,
                                active.id,
                                !isRead,
                                active.title
                              )
                            }
                            className={`p-2 rounded-lg border text-xs transition shrink-0 ${
                              isRead
                                ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-300"
                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-200"
                            }`}
                            title={isRead ? "Mark as unread" : "Mark as read"}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function MangaDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-400">
          Loading series...
        </div>
      }
    >
      <MangaDetailContent />
    </Suspense>
  );
}