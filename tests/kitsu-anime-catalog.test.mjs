import test from "node:test";
import assert from "node:assert/strict";
import { kitsuAnimeCatalog } from "../src/modules/kitsu-anime-catalog.js";

const originalFetch = globalThis.fetch;
const jsonResponse = (payload, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => payload
});

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("search returns safe, non-mature catalogue entries", async () => {
  let requested;
  globalThis.fetch = async (url, options) => {
    requested = { url: String(url), options };
    return jsonResponse({ data: [
      { id: "safe-1", attributes: { canonicalTitle: "Orbit", ageRating: "PG", posterImage: { small: "https://media.kitsu.io/poster.jpg" } } },
      { id: "adult-1", attributes: { canonicalTitle: "Adult", ageRating: "R18" } },
      { id: "nsfw-1", attributes: { canonicalTitle: "NSFW", nsfw: true } },
      { id: "bad-art", attributes: { canonicalTitle: "Bad art", posterImage: { small: "http://media.kitsu.io/poster.jpg" } } }
    ] });
  };
  const items = await kitsuAnimeCatalog.search("  orbit  ");
  assert.equal(items.length, 2);
  assert.equal(items[0].id, "safe-1");
  assert.equal(items[0].attributes.posterImage.small, "https://media.kitsu.io/poster.jpg");
  assert.equal(items[1].attributes.posterImage.small, "");
  assert.match(requested.url, /^https:\/\/kitsu\.io\/api\/edge\/anime\?/);
  assert.equal(requested.options.mode, "cors");
  assert.equal(requested.options.cache, "no-store");
});

test("browse loads popular anime pages with safe artwork and pagination", async () => {
  let requested;
  globalThis.fetch = async (url) => {
    requested = String(url);
    return jsonResponse({
      data: [{ id: "popular-1", attributes: { canonicalTitle: "Popular", ageRating: "PG", posterImage: { small: "https://media.kitsu.io/popular.jpg" } } }],
      links: { next: "https://kitsu.io/api/edge/anime?page[offset]=18" }
    });
  };
  const result = await kitsuAnimeCatalog.browse({ offset: 18 });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, "popular-1");
  assert.equal(result.nextOffset, 19);
  assert.equal(result.hasMore, true);
  assert.match(requested, /page%5Boffset%5D=18/);
  assert.match(requested, /sort=-userCount/);
});

test("details exposes only HTTPS provider links", async () => {
  globalThis.fetch = async () => jsonResponse({
    data: { id: "anime-7", attributes: { canonicalTitle: "Seven", posterImage: {} } },
    included: [
      { type: "streamingLinks", attributes: { siteName: "Official", url: "https://watch.example/title" } },
      { type: "streamingLinks", attributes: { siteName: "Unsafe", url: "javascript:alert(1)" } },
      { type: "streamingLinks", attributes: { siteName: "Insecure", url: "http://watch.example/title" } }
    ]
  });
  const result = await kitsuAnimeCatalog.details("anime-7");
  assert.equal(result.anime.id, "anime-7");
  assert.equal(result.watchLinks.length, 1);
  assert.equal(result.watchLinks[0].attributes.url, "https://watch.example/title");
});

test("episodes reports a bounded page and correct next offset", async () => {
  let requested;
  globalThis.fetch = async (url) => {
    requested = String(url);
    return jsonResponse({ data: [{ id: "ep-1" }, { id: "ep-2" }], links: { next: "https://kitsu.io/next" } });
  };
  const result = await kitsuAnimeCatalog.episodes("anime-7", { offset: 20 });
  assert.equal(result.items.length, 2);
  assert.equal(result.nextOffset, 22);
  assert.equal(result.hasMore, true);
  assert.match(requested, /page%5Boffset%5D=20/);
  assert.match(requested, /page%5Blimit%5D=20/);
});

test("rejects malformed anime identities before making a request", async () => {
  globalThis.fetch = async () => {
    throw new Error("fetch should not be called");
  };
  await assert.rejects(() => kitsuAnimeCatalog.details("../private"), /invalid/i);
});

test("surfaces rate limiting as a bounded retry message", async () => {
  globalThis.fetch = async () => jsonResponse({}, 429);
  await assert.rejects(() => kitsuAnimeCatalog.search("orbit"), /rate-limiting/i);
});
