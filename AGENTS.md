# Agent instructions — Penceful

## Start here

Read `SPEC.md`, its living TODO list, and `PROTOTYPE_RESULTS.md` if present. Inspect existing repository instructions and working tree before changing anything. The current phase is technical discovery. Do not start production budgeting functionality or select a fallback architecture without the agreed decision gate.

## Confirmed environment and preferences

- Develop on Mac using Codex in VS Code. The user can run manual tests on physical iPhone and iPad; provide concise reproducible steps and request results.
- Prefer built-in Apple capabilities, iCloud Drive distribution/storage and automatic JSON persistence. Do not treat manual export or browser-only storage as an approved substitute. Obtain approval for any compromise.
- Prefer a native Apple visual style with system fonts, accessible controls and responsive layouts; avoid UI libraries unless justified.
- No preferred test framework: use Node's built-in test runner if available and suitable; do not install dependencies without approval.

- A home-screen Apple Shortcut and one-off setup per device are acceptable; minimise everyday friction.
- Assume one active editing device at a time. Use one authoritative `budget.json` with automatic timestamped backups; guard against stale copies and failed writes. Do not build collaborative editing.
- No additional coding conventions are prescribed.

## Working style

- Keep solutions boring, small, readable and maintainable. Prefer standard platform capabilities and vanilla HTML/CSS/JavaScript. Avoid frameworks, dependencies, build pipelines and abstractions without demonstrated need.
- Work in small coherent increments. Vertical slices are preferred for real user features when useful; isolated technical spikes are appropriate for discovery. Do not force vertical slicing onto capability experiments.
- Ask focused questions when requirements, privacy, data safety, architecture or workflow trade-offs are unclear. Explain options and recommend a default. Make reversible low-risk implementation choices independently and disclose material assumptions.
- Do not expand scope or build speculative features. Preserve existing user changes; do not rewrite unrelated code.

## Pragmatic TDD

- For deterministic behaviour (parsing, validation, deduplication, calculations, serialisation), prefer red → green → refactor: write a meaningful failing test, implement the smallest change, then simplify while keeping tests green.
- Use lightweight tooling, preferably built-in test facilities where available. Do not add a test framework solely to satisfy a process rule. Test behaviour, not implementation details.
- For browser/OS capability spikes, an executable experiment and documented manual acceptance test are appropriate; do not pretend mocks establish iOS behaviour. Add regression tests for reusable logic once behaviour is understood.
- Use fictional fixtures, including malformed inputs and boundary cases. Run relevant tests after changes and the available full suite before proposing a commit. Report commands, results and anything not run. Never weaken tests to hide defects.

## Git — strict permission boundary

- NEVER commit without explicit user permission for the specific proposed commit. General permission to implement, test or continue is not permission to commit. Permission does not carry forward to later commits.
- Keep changes suitable for small, atomic commits, each with one clear purpose and relevant tests/documentation. Avoid mixing refactors, experiments and unrelated features.
- Before requesting approval, inspect status and diff, summarise the intended commit, identify files, report test results and propose a concise commit message. Wait for approval; re-confirm if scope materially changes.
- Do not stage files unless requested or approved as part of the specific commit. Never stage unrelated user changes. Do not push, amend, rebase, reset, force-push, switch branches or discard changes without explicit permission. Never bypass hooks or safeguards.
- If a working tree already contains changes, preserve them and ask before touching overlapping work.

## Privacy and data safety

- All runtime processing must be on-device. No backend, telemetry, analytics, remote scripts/fonts, bank APIs or financial uploads. No real financial data in tests, logs, screenshots, prompts or Git.
- Do not read personal financial files unless explicitly authorised. Use synthetic data. Keep actual budget files outside the repository; ignore runtime data and backups as appropriate without excluding synthetic fixtures.
- Treat imports as untrusted data: validate inputs, render descriptions as text, never execute imported content. No eval-based parsing.
- Do not silently overwrite newer data or discard invalid data. Design recoverable saves and backups once storage is chosen. Do not claim iCloud is local-only or conflict-free.

## Prototype discipline

- First test the simplest single-file HTML approach on actual target devices. Record results against experiment IDs in `SPEC.md`.
- Keep prototype code disposable; do not turn a spike into production code by default. Reuse proven logic where appropriate.
- Clearly distinguish observed results, hypotheses, desktop results and unverified iOS assumptions. If physical devices are unavailable, provide exact manual steps and ask the user for results.
- Do not add Scriptable, hosting, native signing or other dependencies without discussing the evidence and obtaining approval.

## Maintain project state

- Update the TODO list in `SPEC.md` as work progresses, including newly discovered work, blockers and next steps. Keep it accurate even when no commit is made.
- Maintain `PROTOTYPE_RESULTS.md` during discovery. Record decisions and their rationale in `SPEC.md`; do not silently change agreed requirements.
- At the end of each increment, report what changed, why, tests run/results, device verification still needed, limitations, assumptions and next recommended action. State whether anything was committed. If proposing a commit, request explicit permission and stop before committing.
