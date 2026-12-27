# Penceful — Specification

Status: GitHub Pages foundation prepared locally. Budgeting workflow discovery and publication remain outstanding.

## Goal

Build a small personal budgeting utility that imports bank exports and answers how much money remains available to spend. Replace the existing spreadsheet workflow only once its requirements are understood. Prioritise ownership, privacy, simplicity and longevity over features.

## Architecture decision — 2026-12-27

The user chose a static GitHub Pages site with **local JSON files and manual open/save**, explicitly preferring that over browser data storage. The earlier technical investigation has ended; its disposable files, tests, fixtures and results were removed at the user's request.

- Use vanilla HTML/CSS/JavaScript with no framework, build step or runtime dependencies. The site is in `docs/`.
- All file processing happens on-device in the browser tab. No backend, analytics, telemetry, external fonts/scripts, bank APIs or financial uploads. GitHub receives normal requests for application code/assets; code hosting is a trust/update dependency.
- Keep document contents in memory until the user saves. No browser database or automatic document persistence. A service worker caches application files only for offline reopening after an online visit; it never caches user JSON. Device verification is pending.
- User manages file copies, backups and transfers through Files/iCloud Drive. No automatic cross-device sync, conflict detection or collaborative editing. iCloud is not local-only or conflict-free.
- Warn before replacing unsaved edits, validate before saving and preserve original JSON text. Save a copy; never claim a share/download request proves that a file was saved. Ask the user to inspect the saved copy before marking changes saved.
- No subscriptions, developer signing or periodic reinstall workflow. No installable PWA/manifest currently included.
- Publishing must respect the existing staging/commit/push permission boundary. Nothing has been deployed.

## Requirements and preferences

- iPhone and iPad are primary targets; Mac is desirable but secondary. Develop in VS Code on Mac; user can run physical-device tests.
- Native Apple visual style: system fonts, accessible controls, responsive layouts, text scaling, light/dark appearance and adequate touch targets. Avoid UI libraries.
- A home-screen Shortcut and one-off setup are acceptable; minimise everyday friction.
- Assume one editing device at a time. Each tab is an independent working copy; users must choose and transfer the latest saved file themselves.
- Use ordinary, portable, human-readable JSON. Keep real financial files outside the repository. Use synthetic data in tests, logs and examples.
- Treat imported content as untrusted: validate it, render text safely, never execute it, and never discard invalid content silently.
- Keep solutions small, readable and maintainable. Use Node's built-in test runner for deterministic logic; no dependency installation without approval. Browser/OS behaviour requires actual manual checks, not mocks.
- Work offline after application files have been cached and local data is available. Offline support is implemented but not yet verified on devices.
- Never stage, commit or push without specific explicit permission. See AGENTS.md.

## Current implementation

The initial file workspace opens, validates and edits JSON; creates an empty document; shares/downloads an exact-text copy; and warns before replacing unsaved edits. It accepts JSON up to 1 MiB on import. Cancelling or rejecting an open/save leaves the current document intact. A saved-copy confirmation distinguishes user verification from a browser handoff. Tab-close warnings are browser-dependent, especially on iOS; manual saving remains essential.

No budgeting schema, bank parser or financial calculation has been selected or implemented. No automatic backups or writes to the original file. Browser/device checks and live GitHub Pages publication remain pending. See README.md for preview, deployment and acceptance steps.

## Product discovery — next

Ask about spreadsheet headings and formulas without private values, synthetic bank export format, budgeting period, commitments, transfers, savings and the definition of available-to-spend. Establish acceptance examples before implementing calculations.

## MVP — provisional

Likely capabilities: import bank CSV, validate and deduplicate transactions, categorise as needed, calculate available-to-spend, show import status, manually save/open JSON and restore saved copies. Scope and order require user agreement. No speculative reporting or account integrations.

Data design candidates include integer minor currency units, explicit currency, stable transaction identity, schema version and deterministic calculations. Confirm requirements before fixing the schema.

## Living TODO list

- [x] Record GitHub Pages and manual local JSON open/save decision.
- [x] Prepare buildless `docs/` site with local file workspace and unsaved-edit safeguards.
- [x] Add six website tests for validation, filenames, cancelled/invalid replacement and explicit saved-copy confirmation; syntax and diff checks pass.
- [x] Add application-shell service worker that caches only application code/assets.
- [x] Remove disposable technical prototypes, their fixtures/tests/results and obsolete discovery instructions at the user's request.
- [ ] Verify browser/iPhone/iPad opening, cancellation, invalid files, unsaved warnings, share/download and saved-copy round trip.
- [ ] Verify offline reopening after initial online setup on target devices.
- [x] Obtain specific approval to stage and commit the GitHub Pages workspace and project-note cleanup (2026-12-27). Push is not authorised.
- [ ] Obtain push approval, configure GitHub Pages for `/docs` and verify the live result.
- [ ] Discover spreadsheet workflow and synthetic bank format; agree available-to-spend examples and MVP scope.
- [ ] Define data format and calculation acceptance tests.
- [ ] Implement agreed budgeting features in small coherent increments.
- [ ] Document file recovery, updates and known limitations as the app develops.

## Open decisions

Budgeting semantics and bank formats; production JSON schema; save/copy naming and backup guidance; whether an installable home-screen app is wanted later. Preserve the chosen manual local-file workflow unless the user changes it.
