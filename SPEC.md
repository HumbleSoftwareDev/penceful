# Penceful — Specification

Status: manual monthly budgeting, weekly payment dates and status-first tabs are implemented. User reports the latest weekly-date slice works. The Overview regular-bill checklist is implemented against existing monthly rows. Yearly files, reusable bill definitions, weekly checklist actions and audit history remain planned; detailed workflow decisions and device acceptance remain pending.

## Goal

Build a small personal budgeting utility that shows current available spending and lets the user manually tick off payments. Bank CSV import is no longer wanted and is removed from scope (user decision, 2026-12-28). Support a useful history of changes for potential later analysis. Establish the everyday workflow before further visual design. Prioritise ownership, privacy, simplicity and longevity over features.

## Architecture decision — 2026-12-27

The user chose a static GitHub Pages site with **local JSON files and manual open/save**, explicitly preferring that over browser data storage. The earlier technical investigation has ended; its disposable files, tests, fixtures and results were removed at the user's request.

- Use vanilla HTML/CSS/JavaScript with no framework, build step or runtime dependencies. The site is in `docs/`.
- All file processing happens on-device in the browser tab. No backend, analytics, telemetry, external fonts/scripts, bank APIs or financial uploads. GitHub receives normal requests for application code/assets; code hosting is a trust/update dependency.
- Keep document contents in memory until the user saves. No browser database or automatic document persistence. A service worker caches application files only for offline reopening after an online visit; it never caches user JSON. Device verification is pending.
- User manages file copies, backups and transfers through Files/iCloud Drive. No automatic cross-device sync, conflict detection or collaborative editing. iCloud is not local-only or conflict-free.
- Warn before replacing unsaved edits, validate before saving and preserve original JSON text. Reuse the opened filename by default; no requirement to rename each save. The current implementation prepares a copy through share/download, with replacement or duplicate naming controlled by the browser/Files. Save a copy; never claim a share/download request proves that a file was saved. Ask the user to inspect the saved copy before marking changes saved.
- No subscriptions, developer signing or periodic reinstall workflow. No installable PWA/manifest currently included.
- Publishing must respect the existing staging/commit/push permission boundary. User reports the phone setup/testing worked after the GitHub Pages instructions; deployment has not been independently inspected and the agent has not pushed.

## Yearly file decision — 2026-12-28

The user reaffirmed portable offline JSON files over browser storage, accepting the manual opening/saving friction on iPhone. Use **one budget file per year**, containing that year's monthly periods; do not split into monthly files. This is the agreed target, not implemented behaviour: current version 3 files can contain multiple years.

- Keep manual open/save and reuse the loaded filename for routine saves. Suggested naming is `penceful-2027.json`, changing for a new year rather than each save; the exact naming convention remains an implementation detail.
- No browser database, document autosave, automatic folder scanning or assumption of write access to the opened file. A fresh session still requires choosing the file. User manages save location, replacement/duplicates, backups and transfers; retain unsaved-change warnings and saved-copy confirmation.
- Keep older yearly files available as archives that can be reopened and, if necessary, corrected explicitly. Do not automatically find/load/merge other years or assume an archive can never change. Cross-year analysis is a future possibility, not part of this increment.
- Proposed year boundary: assign a whole monthly period to the year of its existing ending-payday month label. Thus January 2027 belongs in the 2027 file even though it begins in December 2026. Confirm this rule before implementation; do not split a payday-to-payday period at 1 January.
- Define an explicit, user-reviewed new-year process before building it. Agree what happens to savings, borrowing, outstanding commitments, weekly next-payment dates and the manually entered balance. Do not automatically carry values/paid flags forward, change the balance or count commitments twice. Regular bill definitions must carry forward into new months and the next yearly file; their previous paid flags must not carry forward. Weekly budgets, reserves and opening-balance carry-forward remain undecided.
- Existing multi-year files require a recoverable migration/split, preserving all periods and leaving the source untouched. The user must inspect and save the resulting yearly files. Schema/version changes, year validation and cross-file links need tests before release.
- The audit storage recommendation remains to keep each year's budget and its audit in the same yearly file, pending agreement. A rollover should reference its source year/document and record opening state, without duplicating the entire prior audit or fabricating earlier events. Define how later corrections and outstanding prior-year commitments remain traceable.
- Yearly boundaries limit routine growth but do not guarantee files stay below the current application-defined 1 MiB limit. Measure realistic synthetic annual data plus audit, check both save and reopen limits, and agree an appropriate limit before implementation. Never silently discard history or automatically create monthly fragments to meet a limit.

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

## Workflow direction — 2026-12-28

Confirmed user requirements:

- Manual tracking replaces the earlier bank CSV/import plan. The user checks their bank independently and ticks payments themselves. No bank parser, transaction upload, deduplication or automatic matching is planned.
- The front page shows current spending status and payments that have not yet been ticked off, with a control to mark each paid. It must support this everyday task without visiting the entries editor.
- Payment descriptions, amounts and dates are read-only on the front page. Adding, editing and removing payment definitions belongs in Entries. This does not remove the existing separate ability to update the current account balance manually.
- Keep spending figures prominent and file/period controls compact. Agree and verify the workflow before making broader visual changes.
- Add audit metadata showing when the budget was last updated and what was added or changed. Preserve structured data useful for possible later analysis; analysis screens/reports are not part of this increment.
- Saving should reuse the filename; a new filename for every update is unnecessary. Undo may be useful, but is a possible later capability, not an agreed requirement for this increment.

Intended everyday flow: open the chosen yearly JSON file → see the current period's spending status and unpaid payments → tick payments already taken and update the bank balance manually → save using the existing filename and inspect the saved copy. Ticking a regular payment continues to release its reserve without changing the balance automatically. Editing payment definitions remains a separate task in Entries.

Checklist details to resolve before implementation:

- Regular unpaid expenditure is the initial clear source of checklist items. Decide how dated weekly payments appear and are ticked: an individual weekly occurrence should advance its next-payment date by seven days, without marking every future occurrence paid. This is a proposal, not an implemented or confirmed interaction.
- Decide whether to list all unpaid payments in the selected period or only payments due/overdue, and how undated regular entries appear. Recommended default: all unpaid regular payments in the selected period, earliest due first, overdue clearly labelled, undated entries last; distinguish a historical/future period from the current one.
- Blank-date weekly budgets currently reserve rounded-up weeks and have no specific payment occurrences. Agree how they fit the checklist without inventing due dates or changing their existing totals.
- First regular-bill checklist uses a collapsed Paid section to reverse a mistaken tick; Entries retains its Paid control. This is the initial reversible implementation choice, not general undo. Review on devices; once audit is added, record corrections as events.

## Recurring regular bills — 2026-12-28

Confirmed: regular bills always carry into new months. Create and manage reusable bill definitions outside the monthly structure. Store the definitions at the top level of the yearly JSON document so the year remains self-contained; a separate settings file is not required. Carry those definitions into the next yearly file during explicit year rollover. This replaces the earlier empty-month rule for regular bills; implementation is pending.

Proposed representation and behaviour:

- A regular bill definition has a stable identity, description, expected amount and a recurring due day (for example the 15th of each month). The due day belongs to the definition. Monthly payment occurrences refer to that identity, preserve the details applicable to that period, and hold their own paid/unpaid state. The definition is not itself marked paid.
- Creating a month includes each active regular bill as an unpaid occurrence, exactly once, regardless of its due day. Reopening, navigation or repeat creation must not duplicate them or reset existing paid states. Viewing a missing month still must not create saved data until the user requests creation.
- Confirmed amount-change rule (2026-12-28): changing a reusable bill amount applies to newly created months. Past months and already-paid occurrences keep their recorded amounts. If the current month's occurrence is unpaid, offer an explicit choice to update it too; declining leaves it unchanged. For example, an internet bill rising from £30 to £35 leaves past/paid £30 occurrences intact, offers to update the current unpaid bill to £35, and uses £35 in new months. Editing a definition must not reset payment status. Treatment of already-created future occurrences and changes to descriptions/due-date rules still needs agreement; do not silently rewrite them.
- Define when a bill starts or stops recurring without deleting its historical occurrences. Retiring a definition stops future generation; it must preserve earlier payment and audit references. Do not build a general recurrence engine beyond the monthly regular-bill workflow without an agreed need.
- Confirmed due-date purpose (2026-12-28): the recurring due day is informational, to show that an unpaid bill is coming up soon or should already have come out. It does not assign the bill to a budget period, control its inclusion/reserve, generate extra occurrences in a long period, or mark it paid automatically. Each new month contains the regular bills with separate paid status.
- Confirmed reminder labels (2026-12-28): unpaid bills due in the next 1–7 calendar days show Due soon; those due today show Due today; those whose due date has passed show Overdue. All unpaid bills remain visible, including those due later. Clamp due days 29–31 to the last day of shorter months. Bills without a due day remain visible without a reminder label. Paid bills do not show unpaid reminder labels. These rules do not change bill inclusion, paid state or available-to-spend calculations.
- Still to agree: which calendar-month due-date occurrence supplies the reminder for a payday-to-payday budget spanning two calendar months, and how historical/future periods display reminders. Do not silently roll an unpaid due date forward merely because the calendar month changes, copy an old absolute date into every new period, or overwrite historical dates during migration.
- Existing monthly rows do not prove that matching descriptions represent the same recurring bill. Migration preserves every original occurrence and paid state; agree user-reviewed creation/linking of definitions instead of silently deduplicating entries or inventing recurrence history.
- Year rollover copies the reusable definitions with traceable identities and creates new unpaid occurrences; previous unpaid occurrences are a separate outstanding-commitment decision, not the same thing as the new month's bill. Do not reserve the same occurrence twice.
- Audit definition creation/changes/retirement separately from generation and ticking/correction of monthly payment occurrences. This supports later analysis of expected bills and recorded payment actions without rewriting history.

Weekly budgets are not included in this confirmed carry-forward decision. Their reusable definitions, schedules and per-occurrence payment handling still need agreement.

## Audit and saving — proposed design

**Recommendation: keep the audit inside the same yearly JSON file as the budget.** One portable document keeps current state and history together through the manual open/save workflow. A separate audit file would require coordinating two saves and could leave history missing or mismatched. This storage recommendation is pending user agreement; no schema change is made by this specification update.

Proposed minimum design for the implementation discussion:

- A versioned document with stable document/entry identifiers, a last-updated timestamp and an ordered list of change events. Use both event identifiers/sequence and ISO UTC timestamps from the device clock so events are distinguishable even when timestamps match or the clock changes. These timestamps describe recorded edits, not bank settlement times or verified disk writes.
- Record successful meaningful changes: creating a period or entry, changing a balance/date/amount/description, ticking or reversing a payment, advancing a weekly next-payment date and removing an entry. Each event identifies the period/entry, action and relevant before/after values; additions/removals retain enough entry detail for later interpretation. Keep money in pennies and budget dates as calendar dates.
- For weekly payment actions, retain the intended payment occurrence date separately from when the user ticked it. Potential future analysis must distinguish marking an expected payment from evidence of its actual amount/date: ticking a £70 budget is not a bank transaction record.
- Opening, navigating, expanding sections, recalculating with the clock, and saving an unchanged document must not create financial-change events or alter last-updated metadata. A failed edit must not be recorded as successful. Define one user action as one audit event rather than logging every keystroke.
- Preserve earlier events when recording corrections or future undo. Undo should append a reversing event linked to the original action rather than erase history; its scope, persistence and interface remain undecided. Undo is not a backup or a substitute for saving.
- Migration must preserve existing balances, entries and totals. Older documents have no known historical timestamps: do not invent past changes or label migration time as their original creation/update. Define an explicit history-start baseline and distinguish unknown earlier history.
- Audit contents are private financial data with the same on-device processing and manual-save boundaries as the rest of the budget. They persist only when saved. Retaining deleted/edited values means they remain in the saved history; explain this in contextual help. This is a user-editable personal history, not independent verification of payments.
- Validate imported audit data as untrusted JSON and preserve it across round trips. Plan how direct JSON editing interacts with history and stable identifiers before implementation; it must not silently bypass or fabricate a complete audit.
- Assess document growth against the current 1 MiB input limit. Do not silently truncate history or create files the app cannot reopen. Agree a safe limit/archiving approach before that boundary is reached; separate analysis exports can be considered later if needed.

Filename reuse changes naming friction, not persistence guarantees: share/download may offer replacement or create a numbered duplicate. Keep unsaved-change feedback and explicit saved-copy confirmation. Never silently overwrite a newer file or claim a verified write. Keep independent backups; audit/undo within a file cannot recover a lost or corrupt file. No automatic sync or direct file-overwrite capability is introduced by this direction.

## Current implementation

A manual monthly budget screen with period navigation, current-period default, balance, period dates, regular expenditure/paid flags, weekly spending budgets with calculated reserves, savings, borrowing from savings and available total/daily/weekly amounts. Overview now shows unpaid regular bills with tick controls and a collapsed Paid section for corrections; definition details remain editable in Entries. Reminders currently use the stored absolute due dates. Currently one JSON document can contain months from multiple years; the agreed yearly-file boundary is not yet implemented. Rows can be added, edited and removed. A missing month is created only on request, initially empty; no automatic recurring-entry carry-forward or account-balance adjustment.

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

Checklist scope/order and correction behaviour; weekly payment occurrences, especially blank next-payment dates; audit storage/schema and history-start semantics; direct JSON editing with audit; yearly boundaries, migration and reviewed new-year rollover; regular bill reminder calendar anchoring and historical/future-period display, description/due-day changes, already-created future occurrences and migration/linking; whether/how weekly budgets and reserves carry forward into new months; employer holiday calendar if automatic payday suggestions beyond weekdays are wanted. Bank exports, transaction identity and deduplication discovery are superseded by the manual-tracking decision.

## Next product increment

Deliver a manual payment checklist on the status page, with editing in Entries, followed by structured audit metadata/history and yearly files with a manual save flow using the existing filename. Coordinate schema changes with the yearly-file migration so existing documents remain recoverable. Settle the checklist and audit decisions above first, then implement small coherent slices. Broader visual polish follows workflow acceptance. Undo and analysis remain deferred unless explicitly agreed.

## Living TODO list

- [x] First checklist slice (2026-12-28): Overview lists all unpaid regular bills with read-only description, amount and existing recorded due date, preserving entry order. Tick Paid to release the reserve without changing the bank balance; a collapsed Paid section permits reversal. Both views stay in sync with Entries edits. Reminders use existing absolute dates (Overdue, Due today, Due soon within 1–7 calendar days), refresh with the clock without modifying data, and never hide later/undated bills. Native checkbox controls, text-safe descriptions and focus transfer after ticking. No schema change: reusable definitions, recurring due-day mapping, yearly files, audit and weekly checklist actions remain separate work. Full suite 40 tests passes; JavaScript syntax/diff checks pass. DOM shims do not establish browser rendering/device behaviour.
- [ ] Check the regular-bill Overview checklist on Mac/iPhone/iPad with fictional entries: tick, open Paid and untick; verify totals, unchanged balance, Entries synchronisation, readable dates, large-text layout and keyboard/VoiceOver focus. Save/reopen to confirm paid flags persist. Device/browser verification pending.

### Next workflow work — in order

- [x] Confirm regular bills always carry forward and their creation/storage belongs outside monthly entries (2026-12-28). Record reusable definitions with separate monthly payment state as the proposed design; application remains unchanged.
- [x] Confirm regular bill amount changes: new months use the updated amount; past/paid occurrences retain their amounts; offer to update the current unpaid occurrence without changing it automatically (2026-12-28). Specification only.
- [x] Confirm regular bill recurring due day belongs to its definition and only drives coming-up/overdue reminders; it does not determine period membership or payment status (2026-12-28). Each new month includes the bills with its own paid flags. Specification only.
- [x] Confirm reminder labels: Due soon in the next 1–7 days, Due today, Overdue after the due date; all unpaid bills remain visible. Clamp days 29–31 in short months; undated bills have no reminder label (2026-12-28). Specification only.
- [ ] Agree reminder calendar anchoring across payday/calendar boundaries and historical/future-period display, description/due-day changes, already-created future occurrences, start/stop behaviour and user-reviewed linking of existing monthly rows. Weekly budget carry-forward remains unconfirmed.
- [ ] Design and implement top-level regular bill definitions plus linked monthly occurrences alongside yearly/audit migration. Preserve historical snapshots and paid states; create each applicable new occurrence unpaid exactly once. Test repeated creation, definition edits/retirement, date boundaries, migration, year rollover and saved-file round trips.

- [x] Confirm one portable offline JSON file per year, retaining manual open/save and filename reuse; browser storage/autosave and folder-based automatic loading are not part of the chosen workflow (2026-12-28). Specification only; current application still supports multi-year files.
- [ ] Confirm the year boundary using ending-payday month labels, including January periods starting in December. Agree reviewable rollover rules for balance, savings, borrowing, unpaid commitments and weekly dates; regular bill definitions carry forward, while other carry-forward rules remain to be agreed.
- [ ] Design yearly schema validation, stable year/document links and a recoverable split of existing multi-year files. Coordinate with audit migration; preserve originals and every period/event, with explicit handling for history spanning years.
- [ ] Implement yearly create/open/save and explicit new-year rollover once rules are agreed. Keep the existing filename for ordinary saves, prompt for another year's file when needed, and retain access to archives without automatic folder access. Test year boundaries, leap years, cancellation, invalid/mismatched years, outstanding payments, migration and saved-file round trips.
- [ ] Measure synthetic annual budget/audit size and set consistent save/open limits. Preserve history and show actionable feedback before a limit is reached; no silent truncation or unrequested monthly splitting.

- [x] Record removal of bank CSV/import plans, front-page manual payment checking, read-only payment details, audit requirement, filename reuse preference and workflow-before-visual-design priority (2026-12-28). Documentation only; application remains unchanged.
- [ ] Agree checklist scope: regular payments, dated weekly occurrences, blank-date weekly budgets, due/future/undated ordering, and historical-period behaviour. Use fictional examples.
- [x] Implement regular-bill correction through a collapsed Paid section and existing Entries controls. General undo remains deferred; review device usability and agree weekly correction separately.
- [ ] Confirm audit storage recommendation (same JSON), minimum event fields and timestamps, migration baseline, privacy/retention expectations, raw JSON editing and file-size handling. Define acceptance examples before changing the schema.
- [ ] Extend the implemented regular-bill checklist to reusable definitions and agreed weekly actions. The current slice already supplies read-only details, tick/reversal, Entries synchronisation and prominent spending figures; preserve manual balance updates. Test recurring/weekly behaviour once agreed.
- [ ] Implement the agreed audit schema/migration and record accepted budget changes consistently. Test additions/edits/removals/ticks/reversals, stable IDs, timestamp/sequence behaviour, old-file preservation, malformed input and saved-file round trips. Navigation, clock refresh and no-op saves must not create change history.
- [ ] Display concise last-updated information and a way to inspect what changed, without pushing current spending/payment checks down the front page. Distinguish in-memory edits from user-confirmed saved copies.
- [ ] Verify filename reuse through existing share/download on Mac/iPhone/iPad; explain replacement/duplicate handling briefly and retain unsaved/copy-confirmation safeguards. Do not assume automatic overwrite or sync.
- [ ] Validate the complete manual workflow on devices with synthetic entries: open, inspect status, tick/reverse payments, update balance, inspect audit, save with the same name and reopen. Request results before calling device behaviour verified.
- [ ] After workflow acceptance, agree and apply visual polish while keeping the status/checklist prominent and controls accessible. No visual implementation is included in this specification update.
- [ ] Revisit optional undo and later analysis only after the core checklist/audit workflow is accepted; no analysis/reporting feature is currently authorised.

### Existing implementation and outstanding verification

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
- [x] Supersede bank-format/import discovery with manual payment checking (2026-12-28). Existing available-to-spend rules remain; checklist/audit scope is tracked above.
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

Checklist scope and weekly occurrence/correction behaviour; audit storage (same-yearly-file recommendation pending agreement), event schema, migration baseline, direct JSON editing, growth/retention; ending-payday year boundary, multi-year migration and new-year rollover details; whether undo is needed; regular bill recurrence/edit/migration rules and weekly/reserve carry-forward; automatic holiday calendar if wanted; platform-specific same-filename save/recovery guidance; whether an installable home-screen app is wanted later. Bank CSV/import is out of scope. Preserve the chosen manual local-file workflow unless the user changes it.
