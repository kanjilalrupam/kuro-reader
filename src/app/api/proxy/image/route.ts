import { NextRequest, NextResponse } from "next/server";
import { getSuwayomiHeaders } from "@/lib/sources/suwayomi";

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower.endsWith(".local")
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower)) return true;
  return false;
}

export async function GET(req: NextRequest) {
  const targetUrl = req.nextUrl.searchParams.get("url");
  const referer = req.nextUrl.searchParams.get("referer");

  if (!targetUrl) {
    return NextResponse.json({ error: "Missing url" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return NextResponse.json({ error: "Unsupported protocol" }, { status: 400 });
  }

  const suwayomiUrl = new URL(
    process.env.SUWAYOMI_URL || "http://127.0.0.1:4567"
  );
  const isSuwayomiAsset =
    parsed.port === suwayomiUrl.port &&
    (parsed.hostname === suwayomiUrl.hostname ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1");

  if (!isSuwayomiAsset && isDisallowedHost(parsed.hostname)) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  try {
    const headers: Record<string, string> = {
      "User-Agent": "KuroReader/1.0 (+https://github.com/kuro-reader)",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    };
    if (referer) {
      headers.Referer = referer;
    }
    if (isSuwayomiAsset) {
      Object.assign(headers, getSuwayomiHeaders());
    }

    let upstream = await fetch(parsed.toString(), { headers });
    if (upstream.status === 403 && referer) {
      const retryHeaders = { ...headers };
      delete retryHeaders.Referer;
      upstream = await fetch(parsed.toString(), { headers: retryHeaders });
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream image error (${upstream.status})` },
        { status: upstream.status }
      );
    }

    const contentType =
      upstream.headers.get("content-type") || "image/jpeg";
    const buffer = await upstream.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Proxy fetch failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}