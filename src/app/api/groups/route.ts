import { NextRequest, NextResponse } from "next/server";
import { proxyImageUrl } from "@/lib/sources/base";

const MANGADEX_API = "https://api.mangadex.org";
const HEADERS = {
  "User-Agent": "KuroReader/1.0 (+https://github.com/kuro-reader)",
  Accept: "application/json",
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const q = searchParams.get("q")?.trim();
    const groupId = searchParams.get("groupId")?.trim();

    if (groupId) {
      const chUrl = new URL(`${MANGADEX_API}/chapter`);
      chUrl.searchParams.set("limit", "48");
      chUrl.searchParams.append("groups[]", groupId);
      chUrl.searchParams.set("order[readableAt]", "desc");
      chUrl.searchParams.append("contentRating[]", "safe");
      chUrl.searchParams.append("contentRating[]", "suggestive");
      chUrl.searchParams.append("translatedLanguage[]", "en");

      const chRes = await fetch(chUrl.toString(), {
        headers: HEADERS,
        next: { revalidate: 120 },
      });
      if (!chRes.ok) {
        return NextResponse.json(
          { error: `Group feed failed (${chRes.status})` },
          { status: chRes.status }
        );
      }

      const chData = (await chRes.json()) as {
        total?: number;
        data: Array<{
          id: string;
          attributes: {
            chapter?: string | null;
            title?: string | null;
            translatedLanguage: string;
            readableAt?: string;
            pages?: number;
          };
          relationships: Array<{ id: string; type: string }>;
        }>;
      };

      const rawChapters = (chData.data ?? []).filter(
        (c) => (c.attributes.pages ?? 0) > 0
      );

      const mangaIds = Array.from(
        new Set(
          rawChapters
            .map((c) => c.relationships.find((r) => r.type === "manga")?.id)
            .filter((id): id is string => Boolean(id))
        )
      ).slice(0, 24);

      if (mangaIds.length === 0) {
        return NextResponse.json({
          items: [],
          chapters: [],
          totalChapters: chData.total ?? 0,
        });
      }

      const mUrl = new URL(`${MANGADEX_API}/manga`);
      mUrl.searchParams.set("limit", "24");
      mUrl.searchParams.append("includes[]", "cover_art");
      mUrl.searchParams.append("includes[]", "author");
      for (const id of mangaIds) {
        mUrl.searchParams.append("ids[]", id);
      }

      const mRes = await fetch(mUrl.toString(), {
        headers: HEADERS,
        next: { revalidate: 120 },
      });
      if (!mRes.ok) {
        return NextResponse.json({
          items: [],
          chapters: [],
          totalChapters: chData.total ?? 0,
        });
      }

      const mData = (await mRes.json()) as {
        data: Array<{
          id: string;
          attributes: {
            title: Record<string, string>;
            originalLanguage?: string;
            status?: string;
          };
          relationships: Array<{
            id: string;
            type: string;
            attributes?: Record<string, unknown>;
          }>;
        }>;
      };

      const mangaMap = new Map<
        string,
        {
          id: string;
          sourceId: string;
          title: string;
          coverUrl: string;
          author?: string;
          isWebtoon: boolean;
        }
      >();

      for (const m of mData.data ?? []) {
        const coverRel = m.relationships.find((r) => r.type === "cover_art");
        const fileName = coverRel?.attributes?.fileName as string | undefined;
        const authorRel = m.relationships.find((r) => r.type === "author");
        const title =
          m.attributes.title.en ||
          m.attributes.title["ja-ro"] ||
          Object.values(m.attributes.title)[0] ||
          "Untitled";
        mangaMap.set(m.id, {
          id: m.id,
          sourceId: "mangadex",
          title,
          coverUrl: fileName
            ? proxyImageUrl(
                `https://uploads.mangadex.org/covers/${m.id}/${fileName}.512.jpg`
              )
            : "",
          author: authorRel?.attributes?.name as string | undefined,
          isWebtoon:
            m.attributes.originalLanguage === "ko" ||
            m.attributes.originalLanguage === "zh",
        });
      }

      const chapters = rawChapters
        .map((c) => {
          const mId = c.relationships.find((r) => r.type === "manga")?.id;
          const m = mId ? mangaMap.get(mId) : undefined;
          if (!m) return null;
          const chLabel = c.attributes.chapter
            ? `Ch. ${c.attributes.chapter}`
            : "Oneshot";
          return {
            id: c.id,
            mangaId: m.id,
            mangaTitle: m.title,
            coverUrl: m.coverUrl,
            sourceId: "mangadex",
            title: c.attributes.title
              ? `${chLabel} - ${c.attributes.title}`
              : chLabel,
            lang: c.attributes.translatedLanguage,
            publishedAt: c.attributes.readableAt,
          };
        })
        .filter(Boolean);

      return NextResponse.json({
        items: Array.from(mangaMap.values()),
        chapters,
        totalChapters: chData.total ?? chapters.length,
      });
    }

    const gUrl = new URL(`${MANGADEX_API}/group`);
    gUrl.searchParams.set("limit", "24");
    if (q) {
      gUrl.searchParams.set("name", q);
    }

    const res = await fetch(gUrl.toString(), {
      headers: HEADERS,
      next: { revalidate: 300 },
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Group search failed (${res.status})` },
        { status: res.status }
      );
    }

    const data = (await res.json()) as {
      data: Array<{
        id: string;
        attributes: {
          name: string;
          description?: string | null;
          website?: string | null;
          focusedLanguages?: string[];
          official?: boolean;
          verified?: boolean;
        };
      }>;
    };

    const groups = (data.data ?? []).map((g) => ({
      id: g.id,
      name: g.attributes.name,
      description: g.attributes.description ?? "",
      website: g.attributes.website ?? "",
      languages: g.attributes.focusedLanguages ?? [],
      official: Boolean(g.attributes.official),
      verified: Boolean(g.attributes.verified),
    }));

    return NextResponse.json({ groups });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Groups request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}