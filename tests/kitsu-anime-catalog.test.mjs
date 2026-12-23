import test from "node:test";
import assert from "node:assert/strict";
import { kitsuAnimeCatalog, resolveAnimeEpisodeStream } from "../src/modules/kitsu-anime-catalog.js";
const originalFetch = globalThis.fetch;
const response = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
test.afterEach(() => { globalThis.fetch = originalFetch; });

test("browse reads recent AnikotoTV titles and caches pages", async () => {
  let calls = 0;
  globalThis.fetch = async (input) => { calls++; assert.match(String(input), /^https:\/\/anikotoapi\.site\/recent-anime\?/); return response({ ok: true, anime: [{ id: 12, title: "Orbit", poster: "https://cdn.example/orbit.jpg" }], pagination: { has_next: false } }); };
  const result = await kitsuAnimeCatalog.browse();
  assert.equal(result.items[0].id, "12");
  assert.equal(result.items[0].attributes.canonicalTitle, "Orbit");
  await kitsuAnimeCatalog.browse();
  assert.equal(calls, 1);
});
test("search filters recent Anikoto titles locally", async () => {
  globalThis.fetch = async () => response({ ok: true, anime: [{ id: 2, title: "Space Orbit" }, { id: 3, title: "Other Show" }] });
  const results = await kitsuAnimeCatalog.search("space orbit");
  assert.equal(results.length, 1);
  assert.equal(results[0].id, "2");
});
test("series maps Anikoto episode embed URLs to Sub and Dub", async () => {
  globalThis.fetch = async () => response({ ok: true, anime: { id: 12, title: "Orbit" }, episodes: [
    { number: 1, title: "First", episode_embed_id: "136197", embed_url: { sub: "https://megaplay.buzz/stream/s-2/136197/sub", dub: "https://megaplay.buzz/stream/s-2/136197/dub" } },
    { number: 2, title: "Second", episode_embed_id: "136198", embed_url: { sub: "https://evil.example/stream/s-2/136198/sub" } }
  ] });
  const details = await kitsuAnimeCatalog.details("12");
  const episodes = await kitsuAnimeCatalog.episodes("12");
  assert.equal(details.anime.attributes.canonicalTitle, "Orbit");
  assert.equal(episodes.items[0].attributes.embed.sub, "https://megaplay.buzz/stream/s-2/136197/sub");
  assert.equal(episodes.items[0].attributes.available.dub, true);
  assert.equal(episodes.items[1].attributes.available.sub, false);
});
test("player resolver only accepts official MegaPlay embeds", () => {
  assert.equal(resolveAnimeEpisodeStream("https://megaplay.buzz/stream/s-2/136197/sub").streamType, "embed");
  assert.throws(() => resolveAnimeEpisodeStream("https://evil.example/stream/s-2/1/sub"), /official MegaPlay/i);
  assert.throws(() => resolveAnimeEpisodeStream("http://megaplay.buzz/stream/s-2/1/sub"), /official MegaPlay/i);
});
test("Anikoto API rate limit is explained clearly", async () => {
  globalThis.fetch = async () => response({ ok: false }, 429);
  await assert.rejects(() => kitsuAnimeCatalog.browse({ offset: 60 }), /rate-limiting/i);
});
