export interface CsvTrackRow {
  title: string;
  chapter: number;
  category: "Reading" | "Plan to Read" | "Completed" | "On Hold" | "Dropped";
  aniStatus: "CURRENT" | "PLANNING" | "COMPLETED" | "PAUSED" | "DROPPED";
  aniListId: number | null;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function mapFolder(raw: string): {
  category: CsvTrackRow["category"];
  aniStatus: CsvTrackRow["aniStatus"];
} {
  const f = raw.trim().toLowerCase();
  if (f.includes("complet")) return { category: "Completed", aniStatus: "COMPLETED" };
  if (f.includes("plan")) return { category: "Plan to Read", aniStatus: "PLANNING" };
  if (f.includes("hold") || f.includes("paus")) return { category: "On Hold", aniStatus: "PAUSED" };
  if (f.includes("drop")) return { category: "Dropped", aniStatus: "DROPPED" };
  return { category: "Reading", aniStatus: "CURRENT" };
}

export function parseTrackingCsv(csvText: string): CsvTrackRow[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.includes("title") ||
    firstCols.includes("name") ||
    firstCols.includes("url_al");

  const titleIdx = hasHeader
    ? Math.max(0, firstCols.findIndex((c) => c === "title" || c === "name"))
    : 0;
  const chIdx = hasHeader
    ? firstCols.findIndex((c) => c === "chapter" || c === "progress")
    : 1;
  const folderIdx = hasHeader
    ? firstCols.findIndex((c) => c === "folder" || c === "status")
    : 2;
  const alIdx = hasHeader
    ? firstCols.findIndex((c) => c === "url_al" || c === "anilist")
    : 4;

  const startRow = hasHeader ? 1 : 0;
  const rows: CsvTrackRow[] = [];

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const title = cols[titleIdx]?.trim();
    if (!title) continue;

    const rawCh = chIdx >= 0 ? cols[chIdx] ?? "0" : "0";
    const chapter = Math.max(0, Math.floor(parseFloat(rawCh) || 0));
    const rawFolder = folderIdx >= 0 ? cols[folderIdx] ?? "Reading" : "Reading";
    const { category, aniStatus } = mapFolder(rawFolder);

    const rawAl = alIdx >= 0 ? cols[alIdx] ?? "" : "";
    const alMatch = rawAl.match(/anilist\.co\/manga\/(\d+)/i);
    const aniListId = alMatch ? parseInt(alMatch[1], 10) : null;

    rows.push({ title, chapter, category, aniStatus, aniListId });
  }

  return rows;
}

export async function fetchAniListCoversByIds(
  ids: number[]
): Promise<Map<number, { title: string; coverUrl: string; siteUrl: string }>> {
  const map = new Map<number, { title: string; coverUrl: string; siteUrl: string }>();
  const unique = Array.from(new Set(ids.filter((id) => id > 0)));
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          query: `query ($ids: [Int]) {
            Page(page: 1, perPage: 50) {
              media(id_in: $ids, type: MANGA) {
                id
                title { english romaji }
                coverImage { extraLarge large }
                siteUrl
              }
            }
          }`,
          variables: { ids: chunk },
        }),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: {
          Page?: {
            media?: Array<{
              id: number;
              title?: { english?: string; romaji?: string };
              coverImage?: { extraLarge?: string; large?: string };
              siteUrl?: string;
            }>;
          };
        };
      };
      for (const m of json.data?.Page?.media ?? []) {
        map.set(m.id, {
          title: m.title?.english || m.title?.romaji || "Untitled",
          coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || "",
          siteUrl: m.siteUrl || `https://anilist.co/manga/${m.id}`,
        });
      }
    } catch {
      // ignore chunk failure
    }
  }
  return map;
}