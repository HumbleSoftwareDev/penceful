# Penceful — Specification

Status: first manual monthly budgeting slice implemented and cursory local testing reported by the user. Detailed device checks and publication are pending.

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
- Publishing must respect the existing staging/commit/push permission boundary. User reports the phone setup/testing worked after the GitHub Pages instructions; deployment has not been independently inspected and the agent has not pushed.

## Requirements and preferences

- iPhone and iPad are primary targets; Mac is desirable but secondary. Develop in VS Code on Mac; user can run physical-device tests.
- Native Apple visual style: system fonts, accessible controls, responsive layouts, text scaling, light/dark appearance and adequate touch targets. Avoid UI libraries.
- Personal-tool interface: compact, functional layout with no marketing copy, hero, promotional footer or decorative empty state. Current spending status takes priority on the loaded screen; file actions and period settings are disclosed on demand. Keep routine help terse; retain actionable errors, unsaved-state warnings and saved-copy confirmation.
- A home-screen Shortcut and one-off setup are acceptable; minimise everyday friction.
- Assume one editing device at a time. Each tab is an independent working copy; users must choose and transfer the latest saved file themselves.
- Use ordinary, portable, human-readable JSON. Keep real financial files outside the repository. Use synthetic data in tests, logs and examples.
- Treat imported content as untrusted: validate it, render text safely, never execute it, and never discard invalid content silently.
- Keep solutions small, readable and maintainable. Use Node's built-in test runner for deterministic logic; no dependency installation without approval. Browser/OS behaviour requires actual manual checks, not mocks.
- Work offline after application files have been cached and local data is available. Offline support is implemented but not yet verified on devices.
- Never stage, commit or push without specific explicit permission. See AGENTS.md.

## Current implementation

A manual monthly budget screen with period navigation, current-period default, balance, period dates, regular expenditure/paid flags, weekly spending budgets with calculated reserves, savings, borrowing from savings and available total/daily/weekly amounts. One JSON document contains all months. Rows can be added, edited and removed. A missing month is created only on request, initially empty; no automatic recurring-entry carry-forward or account-balance adjustment.

New budget files use format `penceful`, version 3, GBP, and a months array. Version 1 files gain empty weekly arrays; version 2 weekly rows gain blank nextPaymentDate fields in memory. Existing entries and totals are preserved. The first edit upgrades older files to version 3; opening/saving without editing retains original source text. Older application releases cannot open version 3 files, so keep an original backup until verifying the new copy. Money is stored as integer pennies. Unknown schema versions/fields, duplicate JSON keys, invalid dates, overlapping periods and unsafe amounts are rejected before loading. Existing generic JSON remains editable via View or edit JSON; it is not silently converted to a budget. The original file is never written back automatically. Manual share/download, user-confirmed saved copies and unsaved-change guards remain in place. No bank parser is implemented.

User reported Mac/phone foundation testing worked and cursory local testing of the new budgeting controls completed. Detailed physical-device acceptance remains pending. Desktop logic/DOM-shim tests do not establish layout, native picker/share behaviour or offline installation. The application-shell cache version was bumped for the new code. See README.md for acceptance steps.

## Agreed budgeting rules

- Payday is the last working day; budget payday-to-payday with a separate entry per month and navigation between months.
- Regular expenditure has due date (optional), description, amount and Paid. Only unpaid rows are reserved: spreadsheet helper `IF(Paid=FALSE, Amount, 0)` confirmed by user.
- Money Saved stays inside the current account balance and is reserved.
- Money Owed means borrowing from the user's own savings, reducing the savings reserve.
- **Savings reserve = total saved − total borrowed from savings.**
- **Blank next-payment date: weekly reserve = weekly amount × ceil(remaining calendar days / 7).** The existing whole-week rule remains the default: 10 days reserves 2 weeks, 7 days reserves 1. **Dated entries: reserve the weekly amount for each payment every seven calendar days from nextPaymentDate, including that date and excluding payday.** Overdue unpaid payments remain reserved until the date is advanced; the clock never marks them paid. For a date before the period start, skip scheduled occurrences before the start while retaining the weekday cadence. Future periods use their full schedule; ended periods reserve zero in both modes. A date on/after payday reserves zero. No Paid flag or automatic balance adjustment. After paying one or more weeks, advance the date by that many weeks and update the bank balance manually. User accepted next-payment dates (2026-12-28); overdue handling disclosed as the conservative default.
- **Available = current account balance − unpaid regular expenditure − weekly reserves − savings reserve.** Overdraft explicitly excluded at the user's request.
- Weekly rows have a description, nonnegative weeklyAmount in pennies and nextPaymentDate (blank or a valid calendar date). Computed reserves are derived, not saved separately. Do not enter the same commitment in regular and weekly sections; no automatic removal/matching of existing entries.
- Weekly reserves and day-based summaries refresh on edits, navigation, focus/visibility return and a once-per-minute clock check. Calendar refresh does not change saved document values or mark the budget dirty.
- Use actual calendar days rather than the spreadsheet's DAYS360 convention, as confirmed by the user. The implementation includes today and excludes next payday; future periods use their full length. Ended periods display no daily/weekly rate rather than divide by zero.
- Daily amount = available / remaining days; weekly rate = available × 7 / remaining days. Round each display independently to nearest penny; preserve negative totals, show warnings for negative available/reserve. Weekly rate is an extrapolation, not an additional pot.
- Users update the bank balance manually. Ticking Paid removes the outgoing reserve; it does not alter the bank balance. Once the balance falls by the bill amount and it is marked paid, available stays unchanged.

Implementation conventions disclosed for review: month labels use the **ending payday** (January spans the previous payday through the day before January's payday). Open the saved period containing today's local date; if absent, show the suggested current period and offer creation. Suggested payday dates are the last weekday, **not a bank-holiday calendar**; dates are editable and README.md explains checking holidays/employer dates. Adjacent existing period boundaries are reused when creating a month. These conventions can be adjusted without changing the manual local-file architecture.

Only spreadsheet structure and user-supplied formulas were used. Personal descriptions and financial values from the screenshot are not stored in the repository or fixtures.

Fictional acceptance example used in tests: balance £1,500; saved £1,000; borrowed £200; unpaid bills £300 → reserve £800, available £400. Paying the bill and reducing balance by £300 leaves available £400. All fixture descriptions and amounts are invented.

## Product discovery still needed

Synthetic bank CSV headings and transaction identity/deduplication rules; whether/how regular bills and reserves carry forward into new months; employer holiday calendar if automatic payday suggestions beyond weekdays are wanted; handling/interpretation of historical account balances and transaction imports. Confirm before adding those capabilities.

## MVP — provisional

Likely capabilities: import bank CSV, validate and deduplicate transactions, categorise as needed, calculate available-to-spend, show import status, manually save/open JSON and restore saved copies. Scope and order require user agreement. No speculative reporting or account integrations.

Data design candidates include integer minor currency units, explicit currency, stable transaction identity, schema version and deterministic calculations. Confirm requirements before fixing the schema.

## Living TODO list

- [x] Weekly next-payment dates (2026-12-28): add optional date controls and count unpaid weekly occurrences before payday; keep overdue payments reserved until explicitly advanced, exclude dates before the period and retain zero reserves for ended periods. Blank dates preserve the original rounded-up-weeks calculation. Version 3 migrates v1/v2 in memory, upgrades on edit, preserves unedited original text and rejects malformed dates/fields. Responsive date column/card labels retained, compatibility help and cache version updated. Full suite 36 tests passes, site JavaScript syntax/diff checks pass. User reports all working and authorises this commit; specific devices/checks were not supplied.
- [ ] Detailed weekly-date device acceptance remains pending despite user-reported success: on Mac/iPhone/iPad using fictional £70 entries, move next-payment date forward one/two weeks, update balance after payments, check reserves/available, clear date for original calculation, save/reopen and inspect upgraded copy before confirming. Check date picker/layout on phone/tablet; keep the original older file for recovery.

- [x] Fix test source paths (2026-12-28): user reports all tests fail in VS Code Test Explorer but pass in terminal. Reproduced all-suite ENOENT failures when launched from tests/ because source reads depended on the working directory. Resolve docs/ sources relative to each test file using __dirname instead; no application changes. All 30 tests pass both from repository root and tests/ under Node v24.18.0; diff check passes.
- [x] User confirms VS Code Test Explorer passes after the source-path fix (2026-12-28).

- [x] Status-first layout (2026-12-28), following user feedback that file controls and period selection occupy too much of mobile: show month and available/daily/weekly figures before tabs on every platform. Keep daily/weekly side by side on phones. Collapse open/new/filename/save under File and navigation/payday dates under Period; keep balance editable on Overview, unsaved badge/errors visible and reveal saved-copy confirmation after save. File controls close after successful open/new. Manual JSON opening remains required on fresh sessions; no persistence change. Cache version bumped. Full suite 30 tests passes; JavaScript syntax/diff checks pass. No browser/device rendering verified.
- [ ] Check status-first screen on iPhone portrait, iPad and Mac with synthetic data: figures visible without scrolling after opening, File open/save/confirmation usable, Period navigation/date edits accessible, warnings visible and enlarged text without overflow. Ask user for physical-device results.

- [x] Tabbed budget layout (2026-12-28): Overview opens first with available/daily/weekly spending, balance, period dates and reserve totals. Entries contains four native expandable category sections, initially collapsed with entry counts. Tabs and expanded categories survive ordinary redraws; opening/new document resets the view. Warnings and file/save feedback remain visible outside panels. Applies at all widths for consistent navigation; no schema/storage/calculation changes. Cache version bumped. Full suite 28 tests passes, JavaScript syntax and diff checks pass; DOM shims do not verify rendering.
- [ ] Verify tabs on iPhone/iPad: Overview initially shown; switch to Entries, expand each category, edit/add/remove synthetic entries, then return to Overview and check updated totals. Confirm no horizontal scrolling, practical page length, enlarged-text layout and VoiceOver/tab keyboard navigation.

- [x] Record GitHub Pages and manual local JSON open/save decision.
- [x] Prepare buildless `docs/` site with local file workspace and unsaved-edit safeguards.
- [x] Add six website tests for validation, filenames, cancelled/invalid replacement and explicit saved-copy confirmation; syntax and diff checks pass.
- [x] Add application-shell service worker that caches only application code/assets.
- [x] Remove disposable technical prototypes, their fixtures/tests/results and obsolete discovery instructions at the user's request.
- [x] Record user-reported successful Mac testing and phone setup/testing following GitHub Pages instructions (2026-12-27); detailed results not supplied.
- [ ] Verify browser/iPhone/iPad opening, cancellation, invalid files, unsaved warnings, share/download and saved-copy round trip.
- [ ] Verify offline reopening after initial online setup on target devices.
- [x] Obtain specific approval to stage and commit the GitHub Pages workspace and project-note cleanup (2026-12-27). Push is not authorised.
- [ ] Independently verify the user-reported GitHub Pages setup/live result when needed. Any future agent push still requires explicit approval.
- [ ] Discover spreadsheet workflow and synthetic bank format; agree available-to-spend examples and MVP scope.
- [x] Capture payday-to-payday monthly entries/navigation/current-month default and spreadsheet table/summary structure, without personal entries or values.
- [x] Confirm last-working-day payday, savings held inside account and Money Owed as borrowing from own savings; record supplied formulas without personal values.
- [x] Confirm helper-cell/paid-state rules and use actual calendar days; cover the fictional remaining-money example in tests.
- [x] Confirm no overdraft, unpaid helper rule and actual calendar days; implement the fictional remaining-money example as tests.
- [x] Implement manual monthly budget schema, controls and calculations, preserving local JSON open/save. New months are empty; no bank import/carry-forward.
- [x] Run full suite: 16 tests pass, all site JavaScript syntax and diff checks pass.
- [x] Stop local previews registering an offline worker; unregister only the current preview scope and document using 127.0.0.1 to bypass an old localhost cache. Added loopback detection test; full suite 17 tests passes. Production offline caching retained.
- [x] User reports cursory local budgeting tests completed and authorises committing this slice for publication/testing. Full physical-device acceptance remains pending; recurring monthly carry-forward explicitly deferred.
- [x] Amount-entry improvement (2026-12-28): zero balance/row amounts clear on focus; leaving an auto-cleared field empty restores 0.00 without changing data. Nonzero amounts stay visible. Regression tests cover balance, expenditure, savings and borrowing; full suite 19 tests passes.
- [ ] Verify zero-amount focus/typing/empty-blur behaviour on Mac/iPhone/iPad; broader device tests are deferred at the user's request.
- [x] Responsive layout fix (2026-12-28): user reported overlapping phone/tablet fields. Replace squeezed tables with labelled row cards at widths up to 960px, stack phone fields, constrain intrinsic date/month widths and let navigation/summary wrap. Retain wide desktop tables, field associations and table roles. Cache version bumped; 19 tests and syntax/diff checks pass. No browser renderer/dependencies available for visual verification.
- [ ] Check responsive fix with synthetic entries on iPhone portrait/landscape, iPad full/split screen and enlarged text. Confirm no overlap/horizontal page scrolling and that date, amount, Paid and Remove remain usable; physical layout acceptance is pending.
- [x] Add Weekly budgets with description, weekly amount, reserved-until-payday and total reserve. Whole weeks round up per user confirmation (2026-12-28); deduct from available, no Paid flag. Responsive labelled cards retained; zero-focus works for weekly amounts.
- [x] Test whole-week boundaries, combined reserves, unsafe amounts, version-1 migration/round-trip, weekly row add/edit/remove and clock refresh without changing inputs. Full suite 26 tests passes; site JavaScript syntax and diff checks pass.
- [ ] Verify weekly section/labels on phone/tablet, older-file edits/save/reopen and date/week transitions with synthetic data. Avoid duplicate regular entries; no automatic move between sections.
- [x] Remove promotional copy/hero/footer/decorative empty state and unused styles at user's request (2026-12-28). Compact full-width layout, top-level file/save controls, shorter routine copy and collapsed JSON validation. Retain errors/unsaved state/save confirmation and 44px touch targets. Full suite 26 tests passes; JavaScript syntax/diff and static HTML control-ID checks pass.
- [ ] Visually check compact layout on Mac/iPhone/iPad, especially top file/save controls and responsive rows; renderer/device verification still pending.
- [x] Weekly-budget compatibility groundwork: version 2 schema adds per-month weekly rows (description/weeklyAmount in pennies); version 1 files validate and gain empty lists in memory while retaining existing entries. Editing uses the validated/migrated copy; opening/saving an unedited file preserves its original text. Initial compatibility tests passed; full feature is now implemented with the confirmed whole-week rule.
- [ ] Verify new budget controls on Mac/iPhone/iPad: fictional example, month navigation, payday edits, saved-file round trip and negative/ended-period displays.
- [ ] Confirm ending-payday labels and manual bank-holiday date adjustments suit the workflow.
- [x] Define initial versioned monthly JSON and calculation acceptance tests; future schema changes require validation/migration.
- [ ] Implement agreed budgeting features in small coherent increments.
- [ ] Document file recovery, updates and known limitations as the app develops.

## Open decisions

Bank export/transaction semantics; monthly carry-forward; automatic holiday calendar if wanted; save/copy naming and backup guidance; whether an installable home-screen app is wanted later. Preserve the chosen manual local-file workflow unless the user changes it.
