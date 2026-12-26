import { Directory, File, Paths } from "expo-file-system";
import type { PageItem } from "../types";

function safeName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

function guessExt(url: string): string {
  const m = url.split("?")[0].match(/\.(webp|jpg|jpeg|png|gif)$/i);
  return m ? m[1].toLowerCase() : "jpg";
}

function chapterDir(chapterKey: string): Directory {
  return new Directory(Paths.document, "kuro_downloads", safeName(chapterKey));
}

/**
 * Downloads chapter page images to local app storage in batches of 4.
 * Falls back to remote URLs if the native FileSystem module is unavailable.
 */
export async function downloadPagesToDisk(
  chapterKey: string,
  pages: PageItem[]
): Promise<{ pages: PageItem[]; sizeBytes: number }> {
  if (pages.length === 0) return { pages: [], sizeBytes: 0 };

  let dir: Directory;
  try {
    dir = chapterDir(chapterKey);
    dir.create({ intermediates: true, idempotent: true });
  } catch {
    return { pages, sizeBytes: pages.length * 320 * 1024 };
  }

  const out: PageItem[] = new Array(pages.length);
  let totalBytes = 0;
  const concurrency = 4;

  for (let i = 0; i < pages.length; i += concurrency) {
    const batch = pages.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (page, offset) => {
        const idx = i + offset;
        const ext = guessExt(page.url);
        const target = new File(dir, `page_${String(idx).padStart(4, "0")}.${ext}`);
        try {
          const saved = await File.downloadFileAsync(page.url, target, {
            headers: page.headers,
            idempotent: true,
          });
          const bytes = saved.size && saved.size > 0 ? saved.size : 320 * 1024;
          totalBytes += bytes;
          out[idx] = { index: page.index, url: saved.uri };
        } catch {
          totalBytes += 320 * 1024;
          out[idx] = page;
        }
      })
    );
  }

  return { pages: out, sizeBytes: totalBytes };
}

export async function deleteChapterFiles(chapterKey: string): Promise<void> {
  try {
    const dir = chapterDir(chapterKey);
    if (dir.exists) dir.delete();
  } catch {
    // ignore if native module unavailable or already deleted
  }
}

/** Older builds also saved remote page lists when native storage was unavailable. */
export function hasLocalPages(chapter?: { pages: { url: string }[] }) {
  return Boolean(chapter?.pages.length && chapter.pages.every(page => page.url.startsWith("file:")));
}
