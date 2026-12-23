import test from "node:test";
import assert from "node:assert/strict";
import { kitsuAnimeCatalog, resolveAnimeEpisodeStream } from "../src/modules/kitsu-anime-catalog.js";

const originalFetch = globalThis.fetch;
const response = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => ({ data }) });
test.afterEach(() => { globalThis.fetch = originalFetch; });

test("search uses AniPM live catalogue and normalises title cards", async () => {
  let url;
  globalThis.fetch = async (input) => { url = String(input); return response([{ anilistId: 123, title: "Orbit", poster: "https://ani.pm/poster.jpg", adult: false }]); };
  const items = await kitsuAnimeCatalog.search("orbit");
  assert.match(url, /^https:\/\/ani\.pm\/api\/partner\/v1\/titles\?/);
  assert.equal(items[0].id, "123");
  assert.equal(items[0].attributes.canonicalTitle, "Orbit");
  assert.equal(items[0].attributes.posterImage.medium, "https://ani.pm/poster.jpg");
});

test("adult and malformed titles are filtered", async () => {
  globalThis.fetch = async () => response([{ anilistId: 1, title: "Safe" }, { anilistId: 2, title: "Adult", adult: true }, { title: "No id" }]);
  const items = await kitsuAnimeCatalog.search("safe");
  assert.deepEqual(items.map((x) => x.id), ["1"]);
});

test("series details and episodes expose validated Sub and Dub embeds", async () => {
  globalThis.fetch = async () => response({
    anilistId: 123, title: "Orbit", poster: "https://ani.pm/poster.jpg",
    episodeList: [{ number: 1, title: "First", available: { sub: true, dub: true }, embed: {
      sub: "https://ani.pm/embed/ani/123/1/sub", dub: "https://ani.pm/embed/ani/123/1/dub",
      bad: "https://evil.example/embed/ani/123/1/sub"
    }}]
  });
  const details = await kitsuAnimeCatalog.details("123");
  const episodes = await kitsuAnimeCatalog.episodes("123");
  assert.equal(details.anime.attributes.canonicalTitle, "Orbit");
  assert.equal(episodes.items[0].attributes.embed.sub, "https://ani.pm/embed/ani/123/1/sub");
  assert.equal(episodes.items[0].attributes.embed.dub, "https://ani.pm/embed/ani/123/1/dub");
});

test("player resolver only accepts official AniPM embed URLs", () => {
  assert.equal(resolveAnimeEpisodeStream("https://ani.pm/embed/ani/123/1/sub").streamType, "embed");
  assert.throws(() => resolveAnimeEpisodeStream("https://evil.example/video.mp4"), /official AniPM/i);
  assert.throws(() => resolveAnimeEpisodeStream("http://ani.pm/embed/ani/123/1/sub"), /official AniPM/i);
});

test("API errors surface a readable message", async () => {
  globalThis.fetch = async () => response({ code: "unavailable", message: "Try again" }, 503);
  await assert.rejects(() => kitsuAnimeCatalog.search("orbit"), /503/);
});
