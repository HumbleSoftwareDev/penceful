# Penceful — Specification

Status: discovery / technical prototype. No production architecture selected.

## Goal

Build a small personal budgeting utility that imports bank exports and answers how much money remains available to spend. Replace the existing spreadsheet workflow only once its requirements are understood. Prioritise ownership, privacy, simplicity and longevity over features.

## Constraints

- iPhone and iPad are primary targets; Mac is desirable but secondary.
- All application processing must occur on-device, including imports and calculations. No backend, analytics, telemetry, external fonts, remote dependencies, bank APIs or financial data uploads.
- No recurring developer signing, subscriptions or periodic reinstall requirements.
- Work offline once required files are present locally. iCloud Drive is acceptable as optional user-controlled synchronisation, not as a prerequisite for calculations. iCloud is not strictly local storage; document its privacy and availability implications.
- Prefer ordinary, human-readable, portable files. JSON is the initial candidate, not a mandated schema.
- Use synthetic fixtures exclusively. Never request real statements or financial values.
- Prefer a self-contained HTML file with embedded CSS and vanilla JavaScript. No build tooling or runtime dependencies unless evidence justifies them.

## Confirmed preferences

- Project name: Penceful (working name).
- Launch: an Apple Shortcut on the home screen is acceptable. A slightly fiddly one-off setup per device is acceptable; routine use should be seamless.
- Usage: assume only one device actively edits at a time. Still detect stale revisions and avoid silent overwrites; iCloud sync is asynchronous.
- Storage: one authoritative `budget.json` with automatic timestamped backups. Validate before replacing data, preserve the last known good version, and test recovery. Agree backup retention before implementation.

- Development: Codex in VS Code on Mac; physical iPhone and iPad available for user-run tests.
- Persistence: strongly prefer automatic saves to an authoritative JSON file in iCloud Drive. Manual import/export is a diagnostic fallback, not an accepted daily workflow. Ask before relaxing this preference.
- Runtime: prefer built-in Apple functionality; third-party wrappers require explicit approval.
- Distribution: prefer application code and data in iCloud Drive; no external hosting unless explicitly approved.
- Interface: native Apple look and feel, using system fonts, familiar controls, responsive layouts, Dynamic Type/browser text scaling, light/dark appearance and accessible touch targets. No need to mimic native controls at the expense of simplicity.
- Testing: no prescribed framework; prefer Node's built-in test runner for deterministic JavaScript if Node is available. Ask before adding dependencies.
- Git: individual commit approval and staging/pushing restrictions confirmed; see AGENTS.md.

## Phase 0 — Technical discovery (current scope)

The first deliverable is a disposable, self-contained `prototype.html`, not a budgeting app. Its interface should report observable results and errors, rather than assume capabilities based on browser detection. Include brief instructions and synthetic CSV/JSON fixtures. Do not implement financial features yet.

### Experiments

| ID | Experiment | Evidence / acceptance criterion |
|---|---|---|
| P01 | Open HTML directly from iCloud Drive in Files | Record actual viewer, OS version, whether interface renders and JavaScript button/counter runs. |
| P02 | Launch alternatives using built-in iOS facilities | Test feasible Files/Shortcuts launch paths, including a home-screen Shortcut; record steps, friction and whether JavaScript works. Do not assume Safari can open file URLs. |
| P03 | Import files | Select synthetic CSV and JSON through a file picker; display parsed values and useful errors. Test cancellation and malformed files. |
| P04 | Export JSON | Save generated JSON to Files/iCloud Drive; reopen it and verify round-trip equality. Record whether overwrite is possible or requires manual replacement. |
| P05 | Browser persistence | Test localStorage or other available storage across close/reopen, restart and a changed launch path. Record failures; do not treat browser storage as durable financial storage. |
| P06 | Adjacent files | Test relative fetch of a neighbouring JSON fixture and supported file APIs, recording actual restrictions. No permission bypasses. |
| P07 | Offline | With required files downloaded, repeat launch, import, calculation and export in aeroplane mode (Wi-Fi off). Test missing local files separately. |
| P08 | Cross-device | Test automatic save and reopen on each device if supported; allow iCloud to sync, verify the same revision on the other device, and reverse direction. Manual export/import is a separate fallback experiment. Record sync delays and manual steps. |
| P11 | Automatic persistence | After initial setup, change synthetic data, save automatically without a picker or share sheet, close/reopen and verify the saved JSON in Files. Repeat offline and after restart. Record whether permission survives relaunch, whether the same file is updated, and whether failures are visible. Test built-in Shortcuts file actions separately if needed. |
| P09 | Data safety | Test cancelled/failed writes, stale copies, backup recovery and accidental overlapping edits where applicable. Assume sequential editing in normal use; do not build collaborative editing. No silent data loss or overwrite of newer data. |
| P10 | Privacy | Inspect code for network calls and external resources; where practical inspect network activity. Offline success alone does not prove absence of telemetry. |

Record each result in `PROTOTYPE_RESULTS.md`: experiment ID, device/OS, launch method, steps, expected and actual results, pass/fail/blocked, limitations and next action. Desktop tests are not evidence of iOS behaviour. Codex must ask the user to run physical-device tests it cannot perform. Never mark an unrun test as passed.

### Architecture decision gate

Evaluate in this order, stopping when a satisfactory solution is demonstrated:

1. Single HTML file opened directly from iCloud Drive; explicit JSON import/export is acceptable for evaluation, not yet approved for daily use.
2. The same HTML with a minimal built-in Shortcuts launcher or file-handling workflow, if feasible.
3. The same HTML in a minimal Scriptable wrapper providing native file access. Assess third-party trust, offline behaviour and ongoing availability; obtain approval before adopting it.
4. An offline-capable PWA with initial HTTPS hosting and explicit file import/export, only if the user accepts hosting and storage trade-offs.

Native signed applications are out of scope unless the user revisits the signing constraint. Do not build all alternatives in parallel. Record the chosen approach, evidence, rejected options, remaining risks and user approval. A working interface alone does not pass the gate. Automatic persistence to the intended iCloud file is a preferred acceptance criterion; browser-only persistence is not equivalent. If built-in approaches cannot achieve it, present evidence and ask the user to choose between manual saves, a third-party wrapper, or another compromise. Do not silently select one.

## Phase 1 — Product discovery (deferred)

After the architecture gate, ask about spreadsheet structure (headings and formulas, no private values), bank export format (synthetic example), budgeting period, commitments, transfers, savings and definition of available-to-spend. Establish acceptance examples before implementing calculations.

## Phase 2 — MVP (provisional)

Likely capabilities: import bank CSV, validate and deduplicate transactions, categorise as needed, calculate available-to-spend, show import status, persist/export data and restore backups. Scope and order require user approval. No speculative reporting, account integrations or complex frameworks.

Data design candidates: integer minor currency units, explicit currency, stable transaction identity, schema version, deterministic calculations, validation before replacing data, recoverable backups and conflict detection. Confirm requirements before locking down schema. Use one authoritative `budget.json` with automatic timestamped backups. Never silently discard or overwrite data.

## Living TODO list

Update this list in the same working change as progress. Add discovered tasks and blockers; check items only when evidence supports completion. Keep deferred items visible and distinguish implemented from device-verified.

### Discovery
- [x] Confirm development environment, iCloud preference, automatic persistence preference, built-in runtime preference, UI style, Git workflow and test tooling preference.
- [ ] Record actual target OS versions and document one-off setup and everyday launch friction.
- [x] Confirm home-screen Shortcut, one-off setup, single-editor usage and authoritative JSON with timestamped backups.
- [ ] Inspect repository and existing instructions; establish minimal test approach.
- [ ] Create self-contained technical prototype and synthetic fixtures.
- [ ] Add automated tests for pure parsing/round-trip logic and relevant error cases.
- [ ] Run available desktop tests and record results.
- [ ] P01–P02: verify direct iOS launch and JavaScript; investigate built-in launch alternatives if needed.
- [ ] P03–P04: verify file import/export on target devices.
- [ ] P05–P06: verify persistence and adjacent file access.
- [ ] P11: verify automatic persistence and durable file permissions.
- [ ] P07: verify offline behaviour.
- [ ] P08: verify cross-device workflow.
- [ ] P09–P10: verify data safety and privacy limitations.
- [ ] Evaluate next architecture candidate only if necessary.
- [ ] Record architecture decision and obtain user approval.

### Deferred
- [ ] Discover budgeting workflow and agree MVP scope.
- [ ] Define data format and calculation acceptance examples.
- [ ] Implement approved MVP in small end-to-end increments where useful.
- [ ] Verify backup/restore, offline operation and target-device usability.
- [ ] Document installation, updates, recovery and known limitations.

## Open decisions

Target OS versions; backup retention and recovery details; whether any manual-save compromise is acceptable if automatic persistence proves impossible; whether to approve a third-party runtime or hosting if built-in approaches fail; stale-copy detection and recovery mechanism; budgeting semantics and bank export formats. None should be silently assumed.
