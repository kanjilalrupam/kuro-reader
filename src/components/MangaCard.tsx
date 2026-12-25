"use client";

import { memo } from "react";
import Link from "next/link";
import type { MangaItem } from "@/lib/types";

interface MangaCardProps {
  manga: MangaItem;
  badge?: string;
  subtitle?: string;
}

function MangaCardInner({ manga, badge, subtitle }: MangaCardProps) {
  const href = `/manga/${encodeURIComponent(manga.sourceId)}/${encodeURIComponent(
    manga.id
  )}`;

  return (
    <Link
      href={href}
      className="group flex flex-col rounded-xl overflow-hidden bg-zinc-900/60 border border-zinc-800/70 hover:border-indigo-500/50 transition-all hover:-translate-y-0.5"
    >
      <div className="relative aspect-[3/4] w-full bg-zinc-900 overflow-hidden">
        {manga.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={manga.coverUrl}
            alt={manga.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-zinc-600 p-4 text-center">
            No Cover
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {manga.isWebtoon && (
            <span className="px-1.5 py-0.5 rounded bg-violet-600/90 text-[10px] font-bold uppercase tracking-wide text-white shadow">
              Webtoon
            </span>
          )}
          {badge && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-600/95 text-[10px] font-bold text-white shadow">
              {badge}
            </span>
          )}
        </div>


      </div>

      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
        <h3 className="text-xs sm:text-sm font-semibold text-zinc-100 line-clamp-2 leading-snug group-hover:text-indigo-300 transition-colors">
          {manga.title}
        </h3>
        {(subtitle || manga.author) && (
          <p className="text-[11px] text-zinc-500 truncate">
            {subtitle ?? manga.author}
          </p>
        )}
      </div>
    </Link>
  );
}
export const MangaCard = memo(MangaCardInner);
