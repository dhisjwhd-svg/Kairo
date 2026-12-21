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


## Synthetiq AniPM #84 catalogue bridge

After importing `kas021/Synthetiq-Modules`, open **Sources** and enable the **AniPM** catalogue bridge (module identity #84). Open **Discover** and search for an anime title. Kairo uses the public Kitsu JSON:API to show title metadata, age-rating labels and paginated episode names; if Kitsu lists official streaming-service links for a title, those links are shown as external destinations.

This is a catalogue bridge, not execution of the AniPM ZIP package. The repository README describes the published modules as binary-only Synthetiq Player packages and does not publish editable module source. Kairo therefore does not run AniPM's private resolver or claim to stream those episodes in its own player. Episode entries are metadata; external watch links appear only when supplied by Kitsu. Mature-rated entries are filtered from this browse view. See the [Kitsu API documentation](https://hummingbird-me.github.io/api-docs/) for the public catalogue interface.
