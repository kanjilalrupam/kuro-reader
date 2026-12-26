import type { PageItem } from "../types";

// Read only chapter image elements on the displayed page. Site artwork and
// navigation icons often finish loading before the reader is mounted.
export function chapterImageScript(sourceId: string) {
  const selector = {
    asurascans: 'img[data-page-index], img[alt^="Page " i]',
    thunderscans: '#readerarea img, .rdminimal img, .reading-content .page-break img',
    weebcentral: '#chapter-images img, #chapter-reader img, img[alt^="Page " i], img[alt^="Chapter Page" i]',
  }[sourceId];
  if (!selector) return "true;";
  return `
    (function () {
      const images = Array.from(document.querySelectorAll(${JSON.stringify(selector)}))
        .filter(img => !/^(logo|avatar|icon|banner)$/i.test(img.alt || ""));
      if (!images.length || !images.some(img => img.naturalWidth >= 180)) return;
      const urls = images.map(img => {
        const src = img.getAttribute("data-src") || img.getAttribute("data-lazy-src") ||
          img.currentSrc || img.getAttribute("src");
        if (!src || /^(data:|blob:)|placeholder|loading[.]gif/i.test(src)) return null;
        try { return new URL(src, document.baseURI).href; } catch { return null; }
      });
      if (urls.every(Boolean)) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: "chapterImages", path: location.pathname, urls }));
      }
    })(); true;
  `;
}

export function renderedPages(expectedUrl: string, actualUrl: string, message: string): PageItem[] {
  try {
    const expected = new URL(expectedUrl);
    const actual = new URL(actualUrl);
    const path = (url: URL) => url.pathname.replace(/\/$/, "");
    // Android can report just the origin in onMessage for a client-routed page.
    if (expected.origin !== actual.origin || (actual.pathname !== "/" && path(actual) !== path(expected))) return [];
    const payload = JSON.parse(message);
    if (payload?.type !== "chapterImages" || !Array.isArray(payload.urls)) return [];
    if (typeof payload.path !== "string" || path(expected) !== payload.path.replace(/\/$/, "")) return [];
    const urls = new Set<string>();
    for (const value of payload.urls) {
      if (typeof value !== "string") return [];
      const image = new URL(value);
      if (image.protocol !== "https:" || image.username || image.password) return [];
      if (/\/(?:covers?|logos?|avatars?|icons?|static)\//i.test(image.pathname)) continue;
      urls.add(value);
    }
    return Array.from(urls, (url, index) => ({ index, url }));
  } catch {
    return [];
  }
}
