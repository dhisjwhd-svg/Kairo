# Kairo

**A considered home for your modules.**

Kairo is a lightweight, browser-based module catalogue interface. It imports signed repository metadata, verifies the publisher signature against a pinned public key, and lets you save module entries to a local library.

## Current integration

Kairo is preconfigured to read the public [Synthetiq Modules](https://github.com/kas021/Synthetiq-Modules) repository.

- Reads `repository.json` directly from the repository's raw GitHub endpoint.
- Verifies the repository signature using the pinned P-256 publisher key.
- Verifies each module's signed metadata before showing the catalogue as trusted.
- Displays module name, category, language, version, purpose, and release notes.
- Supports search, category filters, and a browser-local saved library.
- Includes responsive layouts for desktop and mobile.

## Important compatibility detail

Synthetiq Modules publishes signed binary packages intended for **Synthetiq Player**. Those packages are not browser JavaScript extensions and cannot be executed by a static website.

Kairo currently imports and organizes the verified catalogue metadata. Saving an entry adds it to Kairo's local library; it does not install, run, or modify the binary package. A compatible native runtime and its own secure installation process are required to execute those packages.

## Run locally

Open `index.html` in a modern browser, or serve the repository with any static web server. The Web Crypto API requires a secure context (HTTPS or localhost) for signature verification.

## Project structure

```
Kairo/
├── index.html
└── README.md
```

## Source

- Catalogue: [kas021/Synthetiq-Modules](https://github.com/kas021/Synthetiq-Modules)
- Metadata endpoint: `https://raw.githubusercontent.com/kas021/Synthetiq-Modules/main/repository.json`

## Status

Early implementation. The catalogue reader and metadata verification are implemented; native package installation and playback are intentionally outside the scope of this browser-only build.
