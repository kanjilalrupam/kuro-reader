"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BadgeCheck,
  BookOpen,
  ExternalLink,
  Loader2,
  Search,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { MangaCard } from "@/components/MangaCard";
import type { MangaItem } from "@/lib/types";

interface GroupRecord {
  id: string;
  name: string;
  description?: string;
  website?: string;
  languages?: string[];
  official?: boolean;
  verified?: boolean;
}

interface GroupChapterItem {
  id: string;
  mangaId: string;
  mangaTitle: string;
  coverUrl: string;
  sourceId: string;
  title: string;
  lang: string;
  publishedAt?: string;
}

const POPULAR_GROUP_NAMES = [
  "Reset Scans",
  "Rizz Fables",
  "LHTranslation",
  "TCB Scans",
  "Reaper Scans",
  "MangaPlus",
  "VIZ Media",
  "K Manga",
  "Kodansha",
  "Yen Press",
  "Seven Seas",
  "Tapas",
];

export default function GroupsPage() {
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupRecord | null>(null);
  const [activeTab, setActiveTab] = useState<"titles" | "chapters">("titles");
  const [items, setItems] = useState<MangaItem[]>([]);
  const [chapters, setChapters] = useState<GroupChapterItem[]>([]);
  const [totalChapters, setTotalChapters] = useState(0);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function searchGroups(searchTerm: string) {
    if (!searchTerm.trim()) return;
    setLoadingGroups(true);
    setError(null);
    setSelectedGroup(null);
    setItems([]);
    setChapters([]);
    try {
      const res = await fetch(
        `/api/groups?q=${encodeURIComponent(searchTerm.trim())}`
      );
      const data = (await res.json()) as {
        groups?: GroupRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to search groups");
      setGroups(data.groups ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to search groups");
    } finally {
      setLoadingGroups(false);
    }
  }

  async function openGroupFeed(group: GroupRecord) {
    setSelectedGroup(group);
    setActiveTab("titles");
    setLoadingItems(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/groups?groupId=${encodeURIComponent(group.id)}`
      );
      const data = (await res.json()) as {
        items?: MangaItem[];
        chapters?: GroupChapterItem[];
        totalChapters?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load group feed");
      setItems(data.items ?? []);
      setChapters(data.chapters ?? []);
      setTotalChapters(data.totalChapters ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load group");
    } finally {
      setLoadingItems(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Users className="w-6 h-6 text-indigo-400" />
              Scanlation Groups &amp; Publishers
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Comix-style group directory — browse titles and latest chapter
              releases by scanlation group
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void searchGroups(query);
            }}
            className="flex items-center gap-2 w-full md:w-auto"
          >
            <div className="relative flex-1 md:w-72">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any group (e.g. Reset)..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
            >
              Find Group
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {POPULAR_GROUP_NAMES.map((name) => (
            <button
              key={name}
              onClick={() => {
                setQuery(name);
                void searchGroups(name);
              }}
              className="px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 transition"
            >
              {name}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {loadingGroups ? (
          <div className="flex items-center justify-center py-16 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            Searching scanlation groups...
          </div>
        ) : groups.length > 0 && !selectedGroup ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {groups.map((g) => (
              <button
                key={g.id}
                onClick={() => void openGroupFeed(g)}
                className="text-left p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 hover:border-indigo-500/50 transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {g.name}
                    </h3>
                    {(g.official || g.verified) && (
                      <BadgeCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                    )}
                  </div>
                  {g.languages && g.languages.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] uppercase text-zinc-400 shrink-0">
                      {g.languages.slice(0, 2).join(", ")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 line-clamp-2">
                  {g.description || "Click to browse titles & chapters"}
                </p>
              </button>
            ))}
          </div>
        ) : null}

        {selectedGroup && (
          <section className="space-y-5">
            {/* Group Header Card */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-white">
                    {selectedGroup.name}
                  </h2>
                  {selectedGroup.official && (
                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/30 text-[10px] font-semibold text-indigo-300 uppercase">
                      Official
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400">
                  {items.length} recent titles •{" "}
                  {totalChapters.toLocaleString()} total chapters indexed
                </p>
              </div>

              <div className="flex items-center gap-3">
                {selectedGroup.website && (
                  <a
                    href={selectedGroup.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 hover:text-white"
                  >
                    Website
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  onClick={() => setSelectedGroup(null)}
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                >
                  ← All group results
                </button>
              </div>
            </div>

            {/* Titles vs Latest Chapters Tabs */}
            <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
              <button
                onClick={() => setActiveTab("titles")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                  activeTab === "titles"
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                All Titles ({items.length})
              </button>
              <button
                onClick={() => setActiveTab("chapters")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                  activeTab === "chapters"
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Latest Chapters ({chapters.length})
              </button>
            </div>

            {loadingItems ? (
              <div className="flex items-center justify-center py-16 text-zinc-400 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                Loading releases from {selectedGroup.name}...
              </div>
            ) : activeTab === "titles" ? (
              items.length === 0 ? (
                <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">
                  No open MangaDex-hosted chapters found for this group.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {items.map((manga) => (
                    <MangaCard
                      key={`${manga.sourceId}:${manga.id}`}
                      manga={manga}
                    />
                  ))}
                </div>
              )
            ) : chapters.length === 0 ? (
              <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">
                No recent chapters found.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/70 rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
                {chapters.map((ch) => (
                  <Link
                    key={ch.id}
                    href={`/read/${encodeURIComponent(
                      ch.sourceId
                    )}/${encodeURIComponent(ch.mangaId)}/${encodeURIComponent(
                      ch.id
                    )}`}
                    className="flex items-center gap-4 p-3.5 hover:bg-zinc-900 transition"
                  >
                    <div className="w-11 h-16 rounded-lg overflow-hidden bg-zinc-800 shrink-0">
                      {ch.coverUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={ch.coverUrl}
                          alt={ch.mangaTitle}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-white truncate">
                        {ch.mangaTitle}
                      </h3>
                      <p className="text-xs text-indigo-300 truncate mt-0.5">
                        {ch.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 uppercase">
                        {ch.lang}
                        {ch.publishedAt
                          ? ` • ${new Date(ch.publishedAt).toLocaleDateString()}`
                          : ""}
                      </p>
                    </div>
                    <BookOpen className="w-4 h-4 text-zinc-500 shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}