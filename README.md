# Kairo

Kairo is an original, browser-first media library built around a modular source system. It keeps source discovery, the personal library and playback as separate parts so one source can be changed without losing watch history.

## Current foundation

- Single-page interface with Home, Discover, Library, Sources and Settings.
- A small built-in **Studio Lab** demo source with fictional catalogue entries.
- A source-adapter contract for search, details, episode lists and stream resolution.
- Local favourites and watch progress, saved in the browser.
- Native HTML video playback, captions, playback speed and local video-file playback.
- Manifest intake that validates metadata but never executes remote JavaScript.
- Responsive layout, keyboard-accessible controls and a GitHub Pages deployment workflow.

The demo source uses a public sample video to exercise the playback pipeline. It is not an anime catalogue and does not imply access to any third-party service.

## Run locally

Because Kairo uses JavaScript modules, serve this folder over HTTP rather than opening index.html as a file.

    python3 -m http.server 8000

Then open http://localhost:8000.

## Source adapter contract

A reviewed adapter is registered in src/core/registry.js and exposes:

- **manifest**: stable id, display name, version and declared capabilities.
- **search(query)**: returns series cards with stable source-scoped IDs.
- **details(seriesId)**: returns metadata for one series.
- **episodes(seriesId)**: returns ordered episodes and available editions.
- **resolve(episodeId, edition)**: resolves the selected episode just before playback.

Kairo stores stable content identities and progress, not temporary stream URLs or request credentials. External manifests can be inspected and saved as metadata, but imported remote code is never executed. A new source needs a reviewed adapter and an explicit permissions/compatibility check before it can become active.

## Project structure

- index.html — application shell.
- styles.css — responsive interface and player styling.
- src/app.js — navigation and screen interactions.
- src/core/registry.js — adapter registry and contract checks.
- src/core/storage.js — versioned local library storage.
- src/modules/orbit.js — fictional QA source and sample playback path.
- assets/ — app mark and demo captions.

## Current limitations

This is the first browser prototype, not a released native app. Source support depends on each provider's documented interface, permission to access its catalogue and media, browser CORS behaviour, supported codecs and caption delivery. Kairo does not bypass logins, access controls, paywalls, regional restrictions or provider protections. Downloads, accounts, cloud sync and remote executable modules are not implemented.

## Privacy

The prototype starts as a guest. Favourites, progress, source metadata and settings remain in the browser's local storage. No Kairo account or server-side user profile is used.

## Deployment

The main branch is published through GitHub Pages by .github/workflows/pages.yml. The workflow runs JavaScript syntax checks before deployment.

## Import a GitHub module catalogue

Open **Sources → Import a GitHub module repository** and paste a public repository URL that publishes a `repository.json` catalogue. Kairo reads the catalogue, validates its basic structure, and lists package names, versions, categories and package links. Re-importing the same repository refreshes its catalogue.

### Synthetiq compatibility

The public `kas021/Synthetiq-Modules` repository publishes signed packages for the **Synthetiq Player** module runtime. Kairo can import and display its catalogue entries, but those packaged modules are not Kairo adapters and cannot be run by Kairo's browser runtime. The package links open the upstream GitHub release; importing the catalogue does not install or execute package code and does not enable playback. Real playback integration requires a browser-compatible adapter and a documented, authorized interface.


## Kitsu Anime Catalogue module

Open **Sources → Kairo catalogue modules** and enable **Kitsu Anime Catalogue**. Then open **Discover** and search for an anime title. The module is implemented in `src/modules/kitsu-anime-catalog.js`, with its Kairo manifest in `modules/kitsu-anime/module.json`.

The module follows the source-separation and safe-import guidance in the Synthetiq Community Anime Kit: it has a stable ID and version, explicit capabilities and allowed origins, bounded requests, a timeout, cancellation, validated HTTPS artwork and provider links, and paginated episode metadata. It is a **catalogue-only** module: it intentionally has no stream resolver and never treats an episode page or third-party package as playable media.

The separately imported Synthetiq AniPM #84 package remains metadata about a native Synthetiq Player module. Kairo does not execute that ZIP, reuse its private resolver or claim native package compatibility. Kitsu episode entries are metadata; external watch destinations are shown only when Kitsu supplies them. Mature-rated and NSFW catalogue entries are filtered from this browse view. See the [Kitsu API documentation](https://hummingbird-me.github.io/api-docs/) for the public catalogue interface.
