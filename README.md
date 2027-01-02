# Penceful

Penceful is moving to a small GitHub Pages site with local JSON files. The monthly budget tracks unpaid bills, weekly spending reserves, savings reserved inside the account, and borrowing from those savings to show available money until payday. Open/save one JSON file manually through Files or the browser. Bank imports are out of scope; payments are checked manually.

The interface opens on spending status and a payment checklist. Save is in the header; File holds open/new, filename and year actions. Overview keeps the account balance close to the checklist, with balance/reserves beside it on wide screens. Entries holds Recurring bills and monthly editing sections; History and JSON stay collapsed. Light/dark styling and enlarged-text layouts retain the compact personal-tool workflow. The visual refresh changes no financial calculations or file format.

File contents stay in the browser tab and are not uploaded or stored in a browser database. GitHub receives normal requests for the site files. Save manually before closing. Keep previous file versions; there is no automatic backup, sync or conflict detection. A successful share/download request is not proof the file was saved: inspect it in Files and use the confirmation button. Private/normal browser restrictions can affect share/download. There is a 1 MiB input limit.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory docs --bind 127.0.0.1`, then open `http://127.0.0.1:8000`. No dependencies or build step required. No real financial files should be placed inside this repository or web root. Preview server access stays on the Mac.

Service-worker caching is disabled on loopback preview addresses so local edits load directly. If an earlier localhost preview still shows old controls, use the 127.0.0.1 address above: it has a separate origin and does not reuse localhost's old worker. The current app also unregisters its old worker when loaded on a preview origin. It does not delete documents, files or unrelated registrations. Offline testing belongs on the HTTPS deployment, where caching stays enabled.

Run `node --test`; check site JavaScript with `node --check` for app.js, document.js, budget.js, yearly.js, audit.js, budget-ui.js and sw.js in docs/. User reports the initial file workspace worked on Mac/phone and cursory local checks of the new monthly screen completed; detailed physical-device acceptance remains pending.

## Code formatting

Run `npm ci` once to install the pinned development formatter. Use `npm run format` to format the website and tests, `npm run format:check` to check formatting, and `npm test` to run the tests. Prettier is development-only; the website still has no runtime dependencies or build step.

In VS Code, install the recommended **Prettier - Code formatter** extension (`esbenp.prettier-vscode`). The local workspace settings enable format-on-save for JavaScript, HTML, CSS and JSON. These settings remain ignored because they also contain the machine-specific test-runner path. On another checkout, set Prettier as the default formatter and enable Editor: Format On Save in workspace settings.

## Mutation testing

After `npm ci`, run `npm test` to check the baseline, then `npm run test:mutation`.
Open `reports/mutation/mutation.html` for the local report (`open reports/mutation/mutation.html` on Mac).

The scope is all application JavaScript in `docs/`, excluding the service worker (`docs/sw.js`), configured in `stryker.config.json`. The command runner runs the full test suite for each mutant, so larger scopes can take considerably longer. Killed mutants caused test failures; survivors need review for missing assertions or equivalent behaviour. Reports and temporary sandboxes are ignored by Git.

Tests expose only Stryker's active-mutant environment variable inside their VM contexts so instrumented source can activate mutations. This is development tooling only; the website has no added runtime dependency. Mutation testing does not verify browser or device behaviour.

## Publish to GitHub Pages

The site is entirely inside `docs/`. With explicit approval for the specific commit and push, publish these changes to the chosen branch. In the repository's Settings → Pages, select Deploy from a branch, choose that branch and `/docs`, and Save. Enable HTTPS. This uses GitHub's existing branch-based Pages publishing, with `.nojekyll` and no custom CI or build pipeline.

Repository: `HumbleSoftwareDev/penceful`. Project address: `https://humblesoftwaredev.github.io/penceful/`. User reports successful phone setup/testing after the Pages instructions; live deployment has not been independently inspected. The agent committed the foundation but has not pushed or changed remote Pages settings.

## Manual acceptance checks

1. Open the page on Mac/iPhone/iPad. Create a new file, enter synthetic JSON and confirm validation. Change it to malformed JSON; saving should be disabled and the contents retained.
2. Save synthetic JSON such as `{"example":2}` in a local `.json` file outside the repository and open it using the picker. Cancel the picker and try a `.json` file containing `{invalid`: current contents should remain unchanged. Imported text resembling markup must remain literal text in the editor.
3. Make changes, then try New/Open another valid file: expect a warning before replacing unsaved edits. Cancel to keep them. Browsers may suppress tab-close warnings, particularly on iOS; manual saving is essential.
4. Save a copy. Where offered, choose Save to Files from the share sheet; otherwise inspect the downloaded file. Cancel saving and confirm edits remain. Open the saved copy and compare its exact synthetic JSON text. Confirm the saved copy only after inspecting it. Check what happens with duplicate filenames; this app never directly writes back to the opened file.
5. Test text scaling, dark appearance, keyboard focus and portrait/landscape. After first online use, application files are cached for offline reopening; test offline reload after closing/reopening the page. The cache holds code/assets only, never document contents. The service worker updates when old tabs close; bump its cache version when application files change. Offline support on physical devices is unverified. Data remains in an open tab until it closes/reloads; no background save.

Current requirements/decisions: SPEC.md. Never stage, commit or push without explicit approval.

## Monthly budget acceptance

1. Choose New budget. Month labels refer to the ending payday. Check/edit the period start and next payday: suggested dates skip weekends only, so adjust bank holidays. The current period is selected by local date when opening a budget.
2. Use fictional amounts: balance £1,500; Money Saved £1,000; Money Owed to Savings £200; one unpaid bill £300. Available should be £400. There is no overdraft.
3. Reduce balance to £1,200 and mark that bill Paid: available should still be £400. Paid flags do not change the bank balance automatically.
4. Set Weekly spending budget on Overview. Reserve that amount for each full future week counted backwards from payday; Left this week is the available total minus those reserves. With £250 available, 17 days left and £100/week, expect £200 reserved and £50 for the current three days. The next week releases £100 plus any unspent remainder. Insufficient funds show a Weekly budget shortfall. Future periods use their full length; ended periods have no current-week allocation.
5. Navigate Next/Previous or use the month picker. Viewing an absent month must not create saved data until Create this month is tapped. New months receive active regular bill definitions once, unpaid; other categories start empty. Navigate back and ensure earlier entries remain.
6. Save a JSON copy, reopen it, and verify all months/paid flags/amounts. Opening defaults to the period containing today, so navigate to a historical month to inspect it. Repeat on iPhone/iPad with synthetic data only.
7. This update changes the offline cache version. After deployment, close all old site tabs and reopen online to activate the updated worker before testing offline. No runtime storage of document data or financial uploads is added.
8. Responsive layout: at phone/tablet widths, entries become labelled cards; wider desktop layouts retain tables. With synthetic entries in all three sections, check iPhone portrait/landscape, iPad split/full screen and enlarged text. Description, date, amount, Paid and Remove should fit without overlapping or horizontal page scrolling. Include the month/date controls and save bar. Automated logic tests do not establish this visual behaviour.

## Weekly budgets

The Overview **Weekly spending budget** is an extra allowance from money left after existing bills, weekly commitments and savings reserves. Set it per payday period; blank means not set, zero reserves nothing for future weeks. It is not automatically copied into another month or year. Update the account balance manually as you spend. The current-week amount stays steady as days pass when the available total is unchanged. Existing undated weekly entries can still release their rounded-up reserves as time passes; dated weekly commitments retain overdue reserves until you advance their dates. Avoid reserving the same spending in both an existing weekly entry and this extra allowance.

Setting or clearing the allowance saves format v9, with an audited per-period value. Older files remain readable and unedited text stays intact; keep an original because older releases cannot read v9. Yearly extraction preserves allowances; new-year rollover leaves the new period unset.

Use Weekly budgets for entries such as food or petrol. Enter a description and weekly amount; Reserved until payday is weekly amount × remaining weeks, with weeks rounded **up** from calendar days. For example, a fictional £70 weekly budget with 10 days left reserves £140; 7 days left reserves £70; payday/ended periods reserve £0. Future periods use their full length. These reserves reduce available-to-spend along with unpaid bills and net savings. There is no Paid checkbox.

For payments already made, set **Next payment due** to the next unpaid date. The reserve counts payments every seven calendar days from that date, stopping before payday. For example, with payday 25 January and a £70 budget, next due 4 January reserves £210 (4, 11 and 18 January); moving it to 11 January reserves £140. Update your bank balance after the payment too. Move the date forward two weeks if two payments have been made.

Overdue dates stay reserved until you advance them; passing a payment date does not mark it paid. Dates before the period start skip earlier occurrences, preserving the seven-day cadence. Ended periods reserve zero. A date on/after payday reserves zero. Leave the date blank to use the original rounded-up-weeks calculation. Dates are stored per entry and are not carried into new months automatically.

Do not leave the same item in Regular expenditure: both sections count toward reserves. Existing entries are not moved automatically. Weekly budget carry-forward remains deferred; active regular bill definitions carry into newly created months.

New files use version 6. Version 1 files gain an empty weekly section; version 2 weekly entries gain blank next-payment dates; versions 1–3 gain empty regular bill definitions in memory. Their existing totals/entries are preserved. The first edit upgrades the saved copy. Keep the original until the new copy is verified. Older releases cannot read version 6. Unedited original file text remains intact. Weekly calculated amounts are not stored, so opening on a new day recalculates them; the open view also checks once per minute and on focus/visibility return without marking data dirty.

Manual checks: add a synthetic weekly entry, verify its rounded-up reserve and the available total, edit the weekly amount, save/reopen, then remove it and confirm the reserve disappears. Check the new computed column/card on iPhone/iPad. For a repeatable date check use an ended or future period, or a period ending 10 days from today: a £70 weekly entry should show £140 reserved. Confirm old regular entries still appear after importing/editing a version 1 file. Browser/device behaviour remains unverified for this feature.

## Overview payment checklist

Overview lists unpaid regular bills with read-only details. Tick a bill after it has come out; the reserve is released but the bank balance is not changed automatically. Expand Paid and untick to correct a mistake. Update the bank balance manually and save the JSON copy. Entries remains the place to add/edit/remove bills; changes there update the checklist too.

Reminders use the existing recorded due date: Due soon means the next seven calendar days, Due today means today and Overdue means the date has passed. Later and undated bills remain visible. The checklist shows monthly payment snapshots. Reusable regular bill definitions are managed in Entries; yearly files are managed under File; weekly payment checkboxes remain pending; History records payment ticks and corrections.

Device check with fictional data: add dated/undated bills in Entries, tick one on Overview, verify available increases by its amount and the balance stays unchanged, expand Paid and reverse it, then save/reopen and inspect paid flags. Check phone/tablet layout, enlarged text and keyboard/VoiceOver focus after a row disappears. Automated tests cover state transitions, not actual rendering or native file behaviour.

## Reusable regular bills

In Entries, choose Make recurring on one existing regular bill to create its reusable definition and link that entry. The existing amount/date/paid status stays unchanged; other historical rows are not guessed or linked. Do this once per bill you want to recur. Alternatively expand Recurring bills and choose Add regular bill; use Add to [month] if it should also appear in the displayed existing month.

Definitions store description, amount, optional due day (1–31) and Active. Creating a new month adds each active bill once as unpaid. Due dates only drive reminders: use the first clamped due day on or after the period start, even if that date lies outside the period. For a 29 January start, due day 30 means 30 January. Every active bill is included once regardless of due day.

Amount changes offer to update that bill in the current unpaid period too; paid/past/already-created future entries keep their recorded amounts. Description and due-day changes apply to newly created months. Uncheck Active to stop a bill appearing in new months; existing entries remain. Removing one month's entry does not deactivate its definition. Linked monthly due dates are read-only snapshots. Balance, weekly budgets, savings and borrowing are not carried forward by this feature.

Manual acceptance: with fictional bills, make one recurring, create the next month, verify a single unpaid entry and its reminder date, accept/decline a definition amount change, check paid history, deactivate and create another month, then save/reopen the file. Keep the original pre-upgrade file until verified. Device layout and picker/dialog behaviour still require actual checks.

## Audit history

Last updated appears beneath the spending figures. Expand History to inspect timestamped changes and previous/new values; Show earlier changes reveals older events. The budget, opening baseline and history all stay in the same JSON file. Removed entries and old values remain in that file. History describes recorded actions, not independently verified bank transactions or completed file writes. Updates persist only after manual saving.

Older files show an unknown last update until the first meaningful edit starts history; earlier changes are not invented. Opening, navigation, clock refresh and saving without changes add no events. New budget creation is recorded. Version 5 adds stable entry identities and audit metadata; keep the original older file until verifying the upgraded copy. Closing/reopening the deployed app online may be needed to activate the new cached release before opening the latest v6 files.

Budget JSON edits require Apply JSON edits or Discard JSON edits. While pending, budget controls are hidden and saving is blocked. Apply validates edits and records one event while preserving existing history. Leave audit metadata unchanged; new rows may omit entryId so the app assigns one. Ordinary non-budget JSON remains editable as before.

The 1 MiB limit includes audit history and is measured in UTF-8 bytes. A change that exceeds the limit is refused without truncating history or replacing the accepted budget. A large existing file may need a future archive/migration workflow before audit can start; preserve its original copy. Yearly file rollover is available under File; general undo remains deferred.

Device acceptance with fictional data: edit a balance, tick/untick a bill, add/remove an entry and inspect History; navigate and verify no extra events; save/reopen and compare history. Try JSON Apply/Discard and cancelled saving. Check iPad/iPhone layout, large text and VoiceOver. Automated state tests do not establish actual browser/device behaviour.

## Yearly files and rollover

New budgets use one file per ending-payday label year, suggested as penceful-2027.json. January 2027 includes its December 2026 start. Ordinary saves reuse the chosen filename. Browsing outside a yearly file's labels does not create another year's data; open that year's file or use File → Start next year. Older archives remain readable and are not silently split.

For an existing multi-year archive, save/check the current copy, then use File → Create yearly copy and select a saved year. Review and create the copy, then save/inspect it. Repeat separately for other years. **Keep the complete original archive:** earlier audit events remain there. Each annual copy preserves its selected period states and definitions, references its source, and starts a new history rather than duplicating the old archive's history. Cancelling leaves the source loaded unchanged.

File → Start next year also requires a saved/checked source. The review shows opening savings, borrowing, weekly budgets, new regular bills and outstanding unpaid payments. Savings/borrowing/weekly amounts come from the source year's final saved period; dated weekly schedules advance to the first scheduled day on/after the opening start, blank dates stay blank. Enter the current account balance yourself. If December is missing, the review warns that values come from an earlier period and suggested January dates are used. You can adjust entries/dates after creation before saving. The new copy is unsaved until you manually save/check it.

Unpaid source-year bills carry as separate outstanding payments, keeping their original amount/due date and origin. They appear alongside new bills and remain reserved until paid; later new months carry them until settled. Ticking/reversing an outstanding item updates its already-created later-month copies within the same file, preserving earlier snapshots and other files. Next-year rollover uses the latest state per origin, so settled debts are not carried again. Normal monthly bills remain separate obligations. Source-file changes are never synchronised automatically.

If the next year's file already exists, open it instead of starting again. The app cannot inspect folders or detect external newer copies; Files/browser controls replacement or numbered duplicates. The original full history and separate yearly files remain your backups/archive responsibility. Use synthetic data to verify cancellation, carried funds/schedules, outstanding payment correction, save/reopen, date boundaries and iPad/iPhone layout before relying on the new workflow.

## Visual layout checks

The refresh was inspected in isolated desktop Firefox renders using fictional data at phone (320/390px), tablet (1024px) and desktop (1440px) widths, including light/dark appearance, editing controls, the File popover and 200% root text. These checks do not verify iOS Safari or native picker/share behaviour.

On iPhone/iPad, verify the spending figures and checklist are easy to reach, the header Save button still opens share/download and saved-copy confirmation, and File opens/closes without obscuring inaccessible controls. Test large text, split screen, dark mode, keyboard/VoiceOver, tick/reversal and balance editing. Refresh the cached release after publication by closing old tabs and reopening online. Keep your JSON file saved separately.

## Income and spending comparison

Open **Spending / income** on the dashboard and enter one take-home income total for the selected period. The two cards show Budgeted outgoings and Income left (income minus budgeted outgoings), followed by an income split bar, categories ranked by share of outgoings, and the detailed category list. Shortfalls appear as negative income left. Blank means unknown; zero income has no percentage. **Use previous income** explicitly copies the immediately preceding month's value, if present in this file. Income is separate from the account balance and does not affect available spending. A new year starts with blank income.

In **Unpaid bills → Edit**, enter a category on each monthly bill; blank categories show as Uncategorised. For a recurring bill, this also sets its category for newly created months. Other existing months keep their categories. Editing a category in Recurring bills updates the selected month’s linked bill and the definition for new months; other existing months stay unchanged. For categories already entered on definitions, use **Apply categories to this month** beside the comparison’s Categories heading or in Recurring bills. This fills only uncategorised linked bills. Category names are editable text, up to 60 characters; use consistent spelling to group bills together.

The comparison includes both paid and unpaid regular bills, showing category totals and shares of income, changes in pounds from the previous month, and the overall change in percentage points. Weekly budgets are included as full-period estimates: weekly amount × calendar days ÷ 7, rounded per row to the nearest penny. For £70/week over 30 days, that is £300. Next-payment dates and today do not reduce this comparison estimate; existing remaining-spending reserves keep their current calculation. Savings transfers are excluded. Carried outstanding bills appear separately. A missing previous month gives no comparison; separate yearly files are not combined. These are budgeted amounts, not a complete account of actual spending.

Weekly categories can be edited under **Weekly budgets → Edit** and share totals with identically named bill categories. Missing categories show as Uncategorised. Weekly category edits save format version 8 (income and bill categories require at least version 7); keep an original backup because older application releases cannot read it. Existing files remain unchanged until edited. History and manual saving work as before.

Device check: enter fictional income £2,000 and an £800 Home bill (40%). Mark it paid: the bill percentage should stay 40%. Make it recurring and create the next month, explicitly copy income, then change that month's bill to £880: expect 44%, +£80 and +4.0 percentage points. Check the previous month is unchanged, edit a category, save/reopen, and verify income/categories/history. Repeat on iPhone/iPad with enlarged text and check that the wider bill editor fits. Browser/device verification is pending.

Weekly comparison check: use a fictional 30-day period, £1,000 income, no bills and £70/week in Food. Expect £300 and 30%. Advance the payment date: these figures should stay fixed. Save/reopen and check categories on iPhone/iPad; physical rendering remains unverified.
