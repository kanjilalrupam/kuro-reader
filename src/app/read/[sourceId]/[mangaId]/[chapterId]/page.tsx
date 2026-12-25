"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Settings,
  X,
} from "lucide-react";
import { fetchAniListInfo, parseChapterProgress, updateAniListProgress } from "@/lib/anilist";
import {
  getCustomSourceHeaders,
  useAniListAuth,
  useHistory,
  useLibrary,
  useReaderSettings,
  useSourceConfig,
} from "@/lib/storage";
import type {
  ChapterVariant,
  FitMode,
  PageItem,
  ReadingMode,
  UnifiedMangaResponse,
} from "@/lib/types";

function ReaderContent() {
  const params = useParams<{
    sourceId: string;
    mangaId: string;
    chapterId: string;
  }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const sourceId = decodeURIComponent(params.sourceId);
  const mangaId = decodeURIComponent(params.mangaId);
  const chapterId = decodeURIComponent(params.chapterId);

  const primarySource = searchParams.get("primarySource") ?? sourceId;
  const primaryManga = searchParams.get("primaryManga") ?? mangaId;

  const { settings, updateSettings } = useReaderSettings();
  const { items: historyItems, recordProgress } = useHistory();
  const { markChapterRead } = useLibrary();
  const { aniListSession } = useAniListAuth();
  const { enabledIds, hydrated } = useSourceConfig();

  const [unified, setUnified] = useState<UnifiedMangaResponse | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resumeToast, setResumeToast] = useState<string | null>(null);
  const historyRef = useRef(historyItems);
  const latestPageRef = useRef(0);
  useEffect(() => {
    historyRef.current = historyItems;
  }, [historyItems]);
  useEffect(() => {
    latestPageRef.current = currentPage;
  }, [currentPage]);

  const sourcesQuery = hydrated ? enabledIds.join(",") : "";
  const currentKey = `${sourceId}:${mangaId}:${chapterId}:${primarySource}:${primaryManga}:${sourcesQuery}`;
  const loading = loadedKey !== currentKey;
  const webtoonRefs = useRef<Array<HTMLImageElement | null>>([]);

  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    const headers = getCustomSourceHeaders(sourceId);
    const unifiedQs = new URLSearchParams({
      sourceId: primarySource,
      mangaId: primaryManga,
      lang: "en",
      sources: sourcesQuery,
    });

    Promise.all([
      fetch(`/api/unified/manga?${unifiedQs.toString()}`, { headers }).then(
        (r) => (r.ok ? (r.json() as Promise<UnifiedMangaResponse>) : null)
      ),
      fetch(
        `/api/sources/${encodeURIComponent(
          sourceId
        )}/chapter/${encodeURIComponent(chapterId)}`,
        { headers }
      ).then(async (r) => {
        const data = (await r.json()) as { pages?: PageItem[]; error?: string };
        if (!r.ok) throw new Error(data.error || "Failed to load chapter");
        return data.pages ?? [];
      }),
    ])
      .then(([unifiedData, pageList]) => {
        if (!active) return;
        setError(null);
        if (unifiedData) setUnified(unifiedData);
        setPages(pageList);
        const saved = historyRef.current.find(
          (h) => h.chapterId === chapterId && h.mangaId === primaryManga
        );
        if (saved && saved.page > 1 && pageList.length > 1) {
          const resumeIdx =
            saved.page < pageList.length ? saved.page : pageList.length - 1;
          setCurrentPage(resumeIdx);
          latestPageRef.current = resumeIdx;
          const pct = Math.round(((resumeIdx + 1) / pageList.length) * 100);
          setResumeToast(`Resumed at ${pct}% • Page ${resumeIdx + 1}/${pageList.length}`);
          setTimeout(() => {
            if (active) {
              webtoonRefs.current[resumeIdx]?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
            }
          }, 120);
        } else {
          setCurrentPage(0);
          latestPageRef.current = 0;
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load chapter");
        }
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });

    return () => {
      active = false;
    };
  }, [
    sourceId,
    mangaId,
    chapterId,
    primarySource,
    primaryManga,
    sourcesQuery,
    hydrated,
    currentKey,
  ]);

  const details = unified?.primary ?? null;

  const orderedGroups = useMemo(() => {
    if (!unified) return [];
    return [...unified.groups].sort(
      (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
    );
  }, [unified]);

  const currentGroupIndex = useMemo(
    () =>
      orderedGroups.findIndex((g) =>
        g.variants.some((v) => v.sourceId === sourceId && v.id === chapterId)
      ),
    [orderedGroups, sourceId, chapterId]
  );

  const currentGroup =
    currentGroupIndex >= 0 ? orderedGroups[currentGroupIndex] : null;
  const currentVariant =
    currentGroup?.variants.find(
      (v) => v.sourceId === sourceId && v.id === chapterId
    ) ?? null;

  const prevGroup =
    currentGroupIndex > 0 ? orderedGroups[currentGroupIndex - 1] : null;
  const nextGroup =
    currentGroupIndex >= 0 && currentGroupIndex < orderedGroups.length - 1
      ? orderedGroups[currentGroupIndex + 1]
      : null;

  const navigateToVariant = useCallback(
    (variant: ChapterVariant) => {
      const qs = new URLSearchParams({
        primarySource,
        primaryManga,
      });
      router.push(
        `/read/${encodeURIComponent(variant.sourceId)}/${encodeURIComponent(
          variant.mangaId
        )}/${encodeURIComponent(variant.id)}?${qs.toString()}`
      );
    },
    [router, primarySource, primaryManga]
  );

  const pickPreferredVariant = useCallback(
    (variants: ChapterVariant[]) => {
      return variants.find((v) => v.sourceId === sourceId) ?? variants[0];
    },
    [sourceId]
  );

  useEffect(() => {
    if (!details || pages.length === 0) return;
    const chTitle = currentVariant?.title ?? "Chapter";
    markChapterRead(primarySource, primaryManga, chapterId, true, chTitle);
  }, [
    details,
    pages.length,
    primarySource,
    primaryManga,
    chapterId,
    currentVariant?.title,
    markChapterRead,
  ]);

  useEffect(() => {
    if (!details || pages.length === 0 || !aniListSession?.token) return;
    const chTitle = currentVariant?.title ?? "Chapter";
    const chNum = parseChapterProgress(currentGroup?.chapterNumber ?? null, chTitle);
    if (!chNum) return;
    void fetchAniListInfo(details.title).then((info) => {
      if (info?.id) {
        void updateAniListProgress({
          token: aniListSession.token,
          mediaId: info.id,
          progress: chNum,
          status: "CURRENT",
        });
      }
    });
  }, [details, pages.length, currentGroup?.chapterNumber, currentVariant?.title, aniListSession?.token]);

  const flushProgress = useCallback(() => {
    if (!details || pages.length === 0) return;
    const chTitle = currentVariant?.title ?? "Chapter";
    recordProgress({
      sourceId: primarySource,
      mangaId: primaryManga,
      mangaTitle: details.title,
      coverUrl: details.coverUrl,
      chapterId,
      chapterTitle: chTitle,
      page: latestPageRef.current + 1,
      totalPages: pages.length,
    });
  }, [details, pages.length, primarySource, primaryManga, chapterId, currentVariant?.title, recordProgress]);

  useEffect(() => {
    if (!details || pages.length === 0) return;
    const timer = setTimeout(flushProgress, 500);
    return () => clearTimeout(timer);
  }, [details, pages.length, currentPage, flushProgress]);

  useEffect(() => {
    const onHide = () => flushProgress();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flushProgress();
    };
  }, [flushProgress]);

  useEffect(() => {
    if (!resumeToast) return;
    const t = setTimeout(() => setResumeToast(null), 2800);
    return () => clearTimeout(t);
  }, [resumeToast]);

  useEffect(() => {
    if (pages.length === 0) return;
    for (let i = 1; i <= settings.preloadCount; i++) {
      const target = pages[currentPage + i];
      if (target?.url) {
        const img = new window.Image();
        img.src = target.url;
      }
    }
  }, [currentPage, pages, settings.preloadCount]);

  const stepAmount = settings.readingMode === "double" ? 2 : 1;

  const goNextPage = useCallback(() => {
    if (currentPage + stepAmount < pages.length) {
      setCurrentPage((p) => Math.min(pages.length - 1, p + stepAmount));
      window.scrollTo({ top: 0 });
    } else if (nextGroup) {
      navigateToVariant(pickPreferredVariant(nextGroup.variants));
    }
  }, [
    currentPage,
    stepAmount,
    pages.length,
    nextGroup,
    navigateToVariant,
    pickPreferredVariant,
  ]);

  const goPrevPage = useCallback(() => {
    if (currentPage > 0) {
      setCurrentPage((p) => Math.max(0, p - stepAmount));
      window.scrollTo({ top: 0 });
    } else if (prevGroup) {
      navigateToVariant(pickPreferredVariant(prevGroup.variants));
    }
  }, [
    currentPage,
    stepAmount,
    prevGroup,
    navigateToVariant,
    pickPreferredVariant,
  ]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "m" || e.key === "M") {
        setHudVisible((v) => !v);
        return;
      }
      if (settings.readingMode === "webtoon") return;

      const isRtl = settings.readingMode === "single-rtl";
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        if (isRtl) goPrevPage();
        else goNextPage();
      } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        if (isRtl) goNextPage();
        else goPrevPage();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settings.readingMode, goNextPage, goPrevPage]);

  useEffect(() => {
    if (settings.readingMode !== "webtoon" || pages.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-page-index"));
            if (!Number.isNaN(idx)) setCurrentPage(idx);
          }
        }
      },
      { threshold: 0.4 }
    );
    webtoonRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [settings.readingMode, pages]);

  const fitClass = useMemo(() => {
    switch (settings.fitMode) {
      case "height":
        return "max-h-[94vh] w-auto object-contain";
      case "original":
        return "max-w-none w-auto";
      case "width":
      default:
        return "w-full h-auto object-contain";
    }
  }, [settings.fitMode]);

  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    if (settings.readingMode === "webtoon") {
      setHudVisible((v) => !v);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const isRtl = settings.readingMode === "single-rtl";

    if (xRatio < 0.33) {
      if (isRtl) goNextPage();
      else goPrevPage();
    } else if (xRatio > 0.67) {
      if (isRtl) goPrevPage();
      else goNextPage();
    } else {
      setHudVisible((v) => !v);
    }
  }

  return (
    <div className="min-h-screen bg-black text-zinc-100 relative select-none">
      {/* Top HUD */}
      <header
        className={`fixed top-0 inset-x-0 z-40 h-14 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/80 px-4 flex items-center justify-between gap-3 transition-transform duration-200 ${
          hudVisible ? "translate-y-0" : "-translate-y-full"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/manga/${encodeURIComponent(
              primarySource
            )}/${encodeURIComponent(primaryManga)}`}
            className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-300 transition shrink-0"
            title="Back to Series"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-white truncate">
              {details?.title ?? "Loading..."}
            </h1>
            <p className="text-xs text-zinc-400 truncate">
              {currentVariant?.title ?? chapterId}
              {currentVariant ? ` • ${currentVariant.sourceName}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {currentGroup && currentGroup.variants.length > 1 && (
            <div className="hidden md:flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <select
                value={`${sourceId}:${chapterId}`}
                onChange={(e) => {
                  const target = currentGroup.variants.find(
                    (v) => `${v.sourceId}:${v.id}` === e.target.value
                  );
                  if (target) navigateToVariant(target);
                }}
                className="h-9 max-w-[200px] px-2.5 rounded-lg bg-indigo-950/50 border border-indigo-500/40 text-xs text-indigo-200 focus:outline-none"
                title="Switch Source / Scanlator for this chapter"
              >
                {currentGroup.variants.map((v) => (
                  <option
                    key={`${v.sourceId}:${v.id}`}
                    value={`${v.sourceId}:${v.id}`}
                  >
                    {v.sourceName} — {v.scanlator || v.lang}
                  </option>
                ))}
              </select>
            </div>
          )}

          {orderedGroups.length > 0 && (
            <select
              value={currentGroup?.key ?? ""}
              onChange={(e) => {
                const targetGroup = orderedGroups.find(
                  (g) => g.key === e.target.value
                );
                if (targetGroup) {
                  navigateToVariant(pickPreferredVariant(targetGroup.variants));
                }
              }}
              className="hidden sm:block h-9 max-w-[180px] px-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 focus:outline-none"
            >
              {orderedGroups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => setSettingsOpen((v) => !v)}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition"
            title="Reader Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Settings Drawer */}
      {settingsOpen && (
        <div className="fixed top-16 right-4 z-50 w-80 rounded-2xl bg-zinc-900/95 backdrop-blur-xl border border-zinc-800 shadow-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Reader Settings
            </h2>
            <button
              onClick={() => setSettingsOpen(false)}
              className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {currentGroup && currentGroup.variants.length > 1 && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-indigo-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                Chapter Source ({currentGroup.variants.length} available)
              </label>
              <select
                value={`${sourceId}:${chapterId}`}
                onChange={(e) => {
                  const target = currentGroup.variants.find(
                    (v) => `${v.sourceId}:${v.id}` === e.target.value
                  );
                  if (target) navigateToVariant(target);
                }}
                className="w-full h-9 px-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none"
              >
                {currentGroup.variants.map((v) => (
                  <option
                    key={`${v.sourceId}:${v.id}`}
                    value={`${v.sourceId}:${v.id}`}
                  >
                    {v.sourceName} — {v.scanlator || v.lang}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-400">
              Reading Mode
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ["webtoon", "Webtoon Strip"],
                  ["single-rtl", "Manga (RTL)"],
                  ["single-ltr", "Single (LTR)"],
                  ["double", "Double Page"],
                ] as Array<[ReadingMode, string]>
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  onClick={() => updateSettings({ readingMode: modeKey })}
                  className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition ${
                    settings.readingMode === modeKey
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-400">
              Image Fit
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["width", "Fit Width"],
                  ["height", "Fit Height"],
                  ["original", "Original"],
                ] as Array<[FitMode, string]>
              ).map(([fitKey, label]) => (
                <button
                  key={fitKey}
                  onClick={() => updateSettings({ fitMode: fitKey })}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition ${
                    settings.fitMode === fitKey
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {settings.readingMode === "webtoon" && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Strip Width</span>
                <span>{settings.webtoonWidth}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={100}
                value={settings.webtoonWidth}
                onChange={(e) =>
                  updateSettings({ webtoonWidth: Number(e.target.value) })
                }
                className="w-full accent-indigo-500"
              />
            </div>
          )}

          <label className="flex items-center justify-between text-xs text-zinc-300 pt-1">
            <span>Show Page Indicator</span>
            <input
              type="checkbox"
              checked={settings.showPageNumber}
              onChange={(e) =>
                updateSettings({ showPageNumber: e.target.checked })
              }
              className="accent-indigo-500 w-4 h-4"
            />
          </label>
        </div>
      )}

      {/* Main Reader Canvas */}
      <main
        onClick={handleCanvasClick}
        className="min-h-screen flex flex-col items-center justify-center pt-14 pb-20 cursor-pointer"
      >
        {loading ? (
          <div className="flex items-center gap-2 text-zinc-400 py-32">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Loading chapter pages...
          </div>
        ) : error ? (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-6 text-sm text-red-300 max-w-md text-center space-y-3">
            <p>{error}</p>
            {currentGroup && currentGroup.variants.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const fallback = currentGroup.variants.find(
                    (v) => v.sourceId !== sourceId || v.id !== chapterId
                  );
                  if (fallback) navigateToVariant(fallback);
                }}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
              >
                Try Another Source
              </button>
            )}
          </div>
        ) : pages.length === 0 ? (
          <div className="text-zinc-500 text-sm py-32">
            No pages found for this chapter.
          </div>
        ) : settings.readingMode === "webtoon" ? (
          <div
            className="flex flex-col items-center w-full mx-auto"
            style={{ maxWidth: `${settings.webtoonWidth}vw` }}
          >
            {pages.map((page, idx) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={page.index}
                ref={(el) => {
                  webtoonRefs.current[idx] = el;
                }}
                data-page-index={idx}
                src={page.url}
                alt={`Page ${idx + 1}`}
                loading="lazy"
                className="w-full h-auto block"
              />
            ))}

            <div className="py-12 flex items-center gap-4">
              {prevGroup && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateToVariant(pickPreferredVariant(prevGroup.variants));
                  }}
                  className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm font-medium text-zinc-200"
                >
                  ← Previous Chapter
                </button>
              )}
              {nextGroup && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateToVariant(pickPreferredVariant(nextGroup.variants));
                  }}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white"
                >
                  Next Chapter →
                </button>
              )}
            </div>
          </div>
        ) : settings.readingMode === "double" ? (
          <div className="flex items-center justify-center gap-2 max-w-6xl mx-auto px-2">
            {[pages[currentPage], pages[currentPage + 1]]
              .filter(Boolean)
              .map((page) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={page.index}
                  src={page.url}
                  alt={`Page ${page.index + 1}`}
                  className="max-h-[86vh] w-auto object-contain"
                />
              ))}
          </div>
        ) : (
          <div className="flex items-center justify-center w-full max-w-4xl mx-auto px-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pages[currentPage]?.url}
              alt={`Page ${currentPage + 1}`}
              className={fitClass}
            />
          </div>
        )}
      </main>

      {settings.showPageNumber && pages.length > 0 && !hudVisible && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-zinc-950/80 border border-zinc-800 text-xs font-mono text-zinc-300 pointer-events-none">
          {currentPage + 1} / {pages.length}
        </div>
      )}

      {/* Bottom HUD */}
      <footer
        className={`fixed bottom-0 inset-x-0 z-40 h-16 bg-zinc-950/90 backdrop-blur-md border-t border-zinc-800/80 px-4 flex items-center justify-between gap-4 transition-transform duration-200 ${
          hudVisible ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <button
          disabled={!prevGroup}
          onClick={() =>
            prevGroup &&
            navigateToVariant(pickPreferredVariant(prevGroup.variants))
          }
          className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 disabled:opacity-35 flex items-center gap-1 shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Prev Ch</span>
        </button>

        <div className="flex-1 max-w-xl flex items-center gap-3">
          <span className="text-xs font-mono text-zinc-400 w-16 text-right shrink-0">
            {pages.length > 0 ? `${currentPage + 1} / ${pages.length}` : "0 / 0"}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, pages.length - 1)}
            value={currentPage}
            onChange={(e) => {
              const idx = Number(e.target.value);
              setCurrentPage(idx);
              if (settings.readingMode === "webtoon") {
                webtoonRefs.current[idx]?.scrollIntoView({ behavior: "smooth" });
              }
            }}
            className="flex-1 accent-indigo-500"
          />
        </div>

        <button
          disabled={!nextGroup}
          onClick={() =>
            nextGroup &&
            navigateToVariant(pickPreferredVariant(nextGroup.variants))
          }
          className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-35 flex items-center gap-1 shrink-0"
        >
          <span className="hidden sm:inline">Next Ch</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
}

export default function ReaderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-black flex items-center justify-center text-zinc-400">
          Loading reader...
        </div>
      }
    >
      <ReaderContent />
    </Suspense>
  );
}