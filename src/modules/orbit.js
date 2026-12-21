const SAMPLE_VIDEO = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const series = [
  {
    id: "orbit-main",
    title: "Orbit",
    subtitle: "A small story from Studio Lab",
    description: "A fictional QA series used to test Kairo's catalogue, episode identity, library and playback flow. This is sample data, not a real anime listing.",
    year: "2026",
    status: "Demo series",
    poster: "violet",
    episodes: [
      { id: "orbit-main-ep-01", number: "01", title: "A Quiet Beginning", type: "episode", editions: ["Original", "Alternate"], subAvailable: true },
      { id: "orbit-main-ep-02", number: "02", title: "Signals in the Dark", type: "episode", editions: ["Original"], subAvailable: false },
      { id: "orbit-main-special-01", number: "SP", title: "The Little Detour", type: "special", editions: ["Original"], subAvailable: true }
    ]
  },
  {
    id: "orbit-return",
    title: "Orbit: Return",
    subtitle: "A separate identity test",
    description: "A second fictional work with its own identity. It deliberately has an episode numbered 01 to verify that Kairo never merges shows by title or episode number.",
    year: "2026",
    status: "Demo series",
    poster: "blue",
    episodes: [
      { id: "orbit-return-ep-01", number: "01", title: "Another First Step", type: "episode", editions: ["Original"], subAvailable: true }
    ]
  }
];

const manifest = Object.freeze({
  id: "studio-lab",
  name: "Studio Lab",
  version: "1.0.0",
  description: "Fictional QA catalogue for exercising Kairo's source and playback flow.",
  contentTypes: ["video"],
  capabilities: ["search", "details", "episodes", "resolve"],
  kind: "built-in"
});

export const orbitModule = {
  manifest,

  search(query = "") {
    const needle = String(query).trim().toLowerCase();
    return series
      .filter((item) => !needle || (item.title + " " + item.subtitle).toLowerCase().includes(needle))
      .map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        year: item.year,
        status: item.status,
        poster: item.poster,
        sourceId: manifest.id
      }));
  },

  details(seriesId) {
    const item = series.find((entry) => entry.id === seriesId);
    if (!item) throw new Error("This series is no longer available in the selected source.");
    const { episodes, ...details } = item;
    return { ...details, sourceId: manifest.id };
  },

  episodes(seriesId) {
    const item = series.find((entry) => entry.id === seriesId);
    if (!item) throw new Error("This series is no longer available in the selected source.");
    return item.episodes.map((episode) => ({ ...episode, sourceId: manifest.id }));
  },

  resolve(episodeId, edition = "Original") {
    const episode = series.flatMap((item) => item.episodes).find((entry) => entry.id === episodeId);
    if (!episode) throw new Error("The selected episode could not be found.");
    if (!episode.editions.includes(edition)) throw new Error("That edition is not offered for this episode.");
    return {
      url: SAMPLE_VIDEO,
      streamType: "mp4",
      edition,
      subtitles: episode.subAvailable ? [{ language: "en", label: "English (test captions)", src: "./assets/orbit-en.vtt" }] : [],
      mediaNote: "Public CC0 sample clip used only to verify the player pipeline."
    };
  }
};