import { NextRequest, NextResponse } from "next/server";

const REDIRECT_URI = "https://kuro-reader.vercel.app/api/anilist/callback";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state") ?? "web";
  const errParam = searchParams.get("error");

  const isMobile = state === "mobile";

  if (errParam || !code) {
    const msg = encodeURIComponent(errParam || "Missing AniList authorization code");
    return NextResponse.redirect(
      isMobile
        ? `kuroreader://anilist-callback?error=${msg}`
        : `${req.nextUrl.origin}/login?anilist_error=${msg}`
    );
  }

  const clientId = process.env.ANILIST_CLIENT_ID;
  const clientSecret = process.env.ANILIST_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    const msg = encodeURIComponent("AniList OAuth is not configured on the server");
    return NextResponse.redirect(
      isMobile
        ? `kuroreader://anilist-callback?error=${msg}`
        : `${req.nextUrl.origin}/login?anilist_error=${msg}`
    );
  }

  try {
    const tokenRes = await fetch("https://anilist.co/api/v2/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: Number(clientId),
        client_secret: clientSecret,
        redirect_uri: REDIRECT_URI,
        code,
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
      message?: string;
    };

    if (!tokenRes.ok || !tokenData.access_token) {
      const msg = encodeURIComponent(
        tokenData.message || tokenData.error || "Failed to exchange AniList code"
      );
      return NextResponse.redirect(
        isMobile
          ? `kuroreader://anilist-callback?error=${msg}`
          : `${req.nextUrl.origin}/login?anilist_error=${msg}`
      );
    }

    const token = tokenData.access_token;
    let viewerName = "AniList User";
    let viewerAvatar = "";

    try {
      const viewerRes = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          query: "{ Viewer { id name avatar { medium } } }",
        }),
      });
      if (viewerRes.ok) {
        const vJson = (await viewerRes.json()) as {
          data?: { Viewer?: { name?: string; avatar?: { medium?: string } } };
        };
        viewerName = vJson.data?.Viewer?.name || viewerName;
        viewerAvatar = vJson.data?.Viewer?.avatar?.medium || "";
      }
    } catch {
      // Viewer fetch optional
    }

    if (isMobile) {
      const qs = new URLSearchParams({
        token,
        name: viewerName,
        avatar: viewerAvatar,
      });
      return NextResponse.redirect(`kuroreader://anilist-callback?${qs.toString()}`);
    }

    const hash = new URLSearchParams({
      anilist_token: token,
      anilist_name: viewerName,
      anilist_avatar: viewerAvatar,
    });
    return NextResponse.redirect(`${req.nextUrl.origin}/login#${hash.toString()}`);
  } catch (err) {
    const msg = encodeURIComponent(
      err instanceof Error ? err.message : "AniList callback failed"
    );
    return NextResponse.redirect(
      isMobile
        ? `kuroreader://anilist-callback?error=${msg}`
        : `${req.nextUrl.origin}/login?anilist_error=${msg}`
    );
  }
}