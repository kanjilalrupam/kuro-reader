// Run with node --test tests/sources.test.cjs from mobile/. No network required.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const params = { mode: "popular", format: "all", page: 1 };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function load(file, imports) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, id => imports[id]);
  return exports;
}

function fixture(disk = new Map()) {
  const calls = { details: 0, browse: 0, pages: 0, metadata: 0 };
  const imports = {
    "@react-native-async-storage/async-storage": {
      getItem: async key => disk.get(key),
      setItem: async (key, value) => { disk.set(key, value); },
    },
    "./requests": load("src/sources/requests.ts", {}),
    "./anilist": {
      applyCachedAniList: items => items.slice(),
      async enrichWithAniList(items) { calls.metadata++; await wait(60); return items; },
      async fetchAniListInfo() {
        calls.metadata++;
        await wait(40);
        return { title: "Series", romajiTitle: "Other", altTitles: ["Third"] };
      },
    },
  };
  for (const name of ["Asura", "ThunderScans", "WeebCentral", "Webtoons", "MangaDex"]) {
    const source = name === "Asura" ? "asurascans" : name.toLowerCase();
    imports["./" + source] = {
      async ["browse" + name]({ sourceId = source, query }) {
        calls.browse++;
        await wait(name === "Webtoons" ? 15 : 65);
        const title = query === "Series" && name === "Asura" ? query : sourceId;
        return { items: [{ sourceId, id: title, title }], page: 1, hasNextPage: false };
      },
      async ["get" + name + "Details"](id) {
        calls.details++;
        await wait(25);
        if (id === "missing") throw Error("Missing");
        return { id, sourceId: source, title: "Series", chapters: [{ id: source }] };
      },
      async ["get" + name + "Pages"]() {
        calls.pages++;
        await wait(10);
        return [{ url: "example" }];
      },
    };
  }
  return { api: load("src/sources/unified.ts", imports), calls };
}

test("cold start reuses public feed only, pull to refresh bypasses disk", async () => {
  const disk = new Map();
  const first = fixture(disk);
  await first.api.browseUnified(params);
  const second = fixture(disk);
  assert.equal((await second.api.browseUnified(params)).items.length, 8);
  assert.equal(second.calls.browse, 0);
  await second.api.browseUnified(params, undefined, true);
  assert.equal(second.calls.browse, 8);
  await second.api.browseUnified({ ...params, mode: "search", query: "Private search" });
  assert.equal(disk.size, 1);
  assert.ok(!JSON.stringify([...disk]).includes("Private search"));
});

test("share one primary load, refresh explicitly, discover editions on demand", async () => {
  const { api, calls } = fixture();
  const details = () => api.getMangaDetails("webtoons", "1");
  await Promise.all([details(), details()]);
  await details();
  assert.deepEqual(calls, { details: 1, browse: 0, pages: 0, metadata: 0 });
  await api.getMangaDetails("webtoons", "1", undefined, { refresh: true });
  assert.equal(calls.details, 2);
  const result = await api.getMangaDetails("webtoons", "1", undefined, { alternatives: true });
  assert.equal(result.sources.length, 2);
  assert.equal((await details()).sources.length, 1);
});

test("failed primary can fall back to another edition", async () => {
  const { api } = fixture();
  const result = await api.getMangaDetails("webtoons", "missing", "Series");
  assert.equal(result.sources[0].sourceId, "asurascans");
});

test("both Browse subscribers see early results and the full stable list", async () => {
  const { api, calls } = fixture();
  const a = [], b = [];
  const results = await Promise.all([api.browseUnified(params, items => a.push(items)),
    api.browseUnified(params, items => b.push(items))]);
  assert.equal(calls.browse, 8);
  assert.equal(a[0].length, 1);
  assert.deepEqual(a, b);
  assert.equal(results[0].items.length, 8);
  assert.deepEqual(results[0].items.slice(0, 1), a[0]);
  assert.equal(calls.metadata, 0);
});

test("chapter manifests share requests and bypass cache on retry", async () => {
  const { api, calls } = fixture();
  const pages = () => api.getChapterPages("webtoons", "1");
  await Promise.all([pages(), pages()]);
  await pages();
  assert.equal(calls.pages, 1);
  await api.getChapterPages("webtoons", "1", true);
  assert.equal(calls.pages, 2);
});

test("empty results and errors are retryable, TTL and capacity are enforced", async () => {
  const { requestCache } = load("src/sources/requests.ts", {});
  const get = requestCache(1, 20, Boolean);
  await assert.rejects(get("a", async () => { throw Error("offline"); }));
  assert.equal(await get("a", async () => 0), 0);
  assert.equal(await get("a", async () => 1), 1);
  await get("b", async () => 2);
  assert.equal(await get("a", async () => 3), 3);
  await wait(25);
  assert.equal(await get("a", async () => 4), 4);
});

const { chapterImageScript, renderedPages } = load("src/sources/renderedChapter.ts", {});

for (const [source, selector] of [
  ["asurascans", "img[data-page-index]"],
  ["thunderscans", "#readerarea img"],
  ["weebcentral", "#chapter-images img"],
]) {
  test(source + " waits for chapter pages and keeps lazy URLs in order", () => {
    const expected = "https://reader.example/chapter/1";
    const messages = [];
    const window = { ReactNativeWebView: { postMessage: value => messages.push(value) } };
    const images = [{ alt: "logo", naturalWidth: 300 }];
    const document = {
      baseURI: expected,
      querySelectorAll(query) {
        assert.ok(query.includes(selector));
        return images;
      },
    };
    const read = new Function("window", "document", "location", chapterImageScript(source));
    const check = () => read(window, document, new URL(expected));
    check();
    assert.equal(messages.length, 0);
    const first = { naturalWidth: 800, currentSrc: "/1.webp", getAttribute: () => null };
    const lazy = { naturalWidth: 0, currentSrc: "data:image/gif,", getAttribute: () => null };
    images.push(first, lazy);
    check();
    assert.equal(messages.length, 0);
    lazy.getAttribute = name => name === "data-src" ? "/2.jpg?size=large" : null;
    images.push(first);
    check();
    assert.deepEqual(renderedPages(expected, "https://reader.example/", messages[0]), [
      { index: 0, url: "https://reader.example/1.webp" },
      { index: 1, url: "https://reader.example/2.jpg?size=large" },
    ]);
  });
}

test("ignore malformed messages, unrelated chapters, other origins and non-HTTPS images", () => {
  const expected = "https://reader.example/chapter/1";
  const send = (path, url) => JSON.stringify({ type: "chapterImages", path, urls: [url] });
  const good = send("/chapter/1", "https://images.example/1.jpg");
  assert.deepEqual(renderedPages(expected, expected, "bad"), []);
  assert.deepEqual(renderedPages(expected, "https://other.example/", good), []);
  assert.deepEqual(renderedPages(expected, expected + "2", good), []);
  assert.deepEqual(renderedPages(expected, expected, send("/chapter/2", expected)), []);
  assert.deepEqual(renderedPages(expected, expected, send("/chapter/1", "file:///1.jpg")), []);
});
