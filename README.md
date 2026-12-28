# Penceful

Penceful is moving to a small GitHub Pages site with local JSON files. The monthly budget tracks unpaid bills, weekly spending reserves, savings reserved inside the account, and borrowing from those savings to show available money until payday. Open/save one JSON file manually through Files or the browser. Bank imports are not implemented yet.

The interface is a compact personal tool: file actions at the top, budget controls below, and advanced JSON collapsed. Detailed instructions stay here rather than filling the app screen. Check the compact header/save controls on phone/tablet after publication; calculations and file format are unchanged by this layout cleanup.

File contents stay in the browser tab and are not uploaded or stored in a browser database. GitHub receives normal requests for the site files. Save manually before closing. Keep previous file versions; there is no automatic backup, sync or conflict detection. A successful share/download request is not proof the file was saved: inspect it in Files and use the confirmation button. Private/normal browser restrictions can affect share/download. There is a 1 MiB input limit.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory docs --bind 127.0.0.1`, then open `http://127.0.0.1:8000`. No dependencies or build step required. No real financial files should be placed inside this repository or web root. Preview server access stays on the Mac.

Service-worker caching is disabled on loopback preview addresses so local edits load directly. If an earlier localhost preview still shows old controls, use the 127.0.0.1 address above: it has a separate origin and does not reuse localhost's old worker. The current app also unregisters its old worker when loaded on a preview origin. It does not delete documents, files or unrelated registrations. Offline testing belongs on the HTTPS deployment, where caching stays enabled.

Run `node --test`; check site JavaScript with `node --check` for app.js, document.js, budget.js, budget-ui.js and sw.js in docs/. User reports the initial file workspace worked on Mac/phone and cursory local checks of the new monthly screen completed; detailed physical-device acceptance remains pending.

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
4. Remaining days include today and exclude payday; daily = available/days, weekly = available×7/days, independently rounded to pennies. Future months use the whole period; ended months show no daily/weekly rate. Negative available/reserves are visible with a warning.
5. Navigate Next/Previous or use the month picker. Viewing an absent month must not create saved data until Create this month is tapped. New months start empty. Navigate back and ensure earlier entries remain.
6. Save a JSON copy, reopen it, and verify all months/paid flags/amounts. Opening defaults to the period containing today, so navigate to a historical month to inspect it. Repeat on iPhone/iPad with synthetic data only.
7. This update changes the offline cache version. After deployment, close all old site tabs and reopen online to activate the updated worker before testing offline. No runtime storage of document data or financial uploads is added.
8. Responsive layout: at phone/tablet widths, entries become labelled cards; wider desktop layouts retain tables. With synthetic entries in all three sections, check iPhone portrait/landscape, iPad split/full screen and enlarged text. Description, date, amount, Paid and Remove should fit without overlapping or horizontal page scrolling. Include the month/date controls and save bar. Automated logic tests do not establish this visual behaviour.

## Weekly budgets

Use Weekly budgets for entries such as food or petrol. Enter a description and weekly amount; Reserved until payday is weekly amount × remaining weeks, with weeks rounded **up** from calendar days. For example, a fictional £70 weekly budget with 10 days left reserves £140; 7 days left reserves £70; payday/ended periods reserve £0. Future periods use their full length. These reserves reduce available-to-spend along with unpaid bills and net savings. There is no Paid checkbox.

For payments already made, set **Next payment due** to the next unpaid date. The reserve counts payments every seven calendar days from that date, stopping before payday. For example, with payday 25 January and a £70 budget, next due 4 January reserves £210 (4, 11 and 18 January); moving it to 11 January reserves £140. Update your bank balance after the payment too. Move the date forward two weeks if two payments have been made.

Overdue dates stay reserved until you advance them; passing a payment date does not mark it paid. Dates before the period start skip earlier occurrences, preserving the seven-day cadence. Ended periods reserve zero. A date on/after payday reserves zero. Leave the date blank to use the original rounded-up-weeks calculation. Dates are stored per entry and are not carried into new months automatically.

Do not leave the same item in Regular expenditure: both sections count toward reserves. Existing entries are not moved automatically. Monthly carry-forward remains deferred.

New files use version 3. Version 1 files gain an empty weekly section; version 2 weekly entries gain blank next-payment dates in memory. Their existing totals are preserved. The first edit upgrades the saved copy. Keep the original until the new copy is verified. Older releases cannot read version 3. Unedited original file text remains intact. Weekly calculated amounts are not stored, so opening on a new day recalculates them; the open view also checks once per minute and on focus/visibility return without marking data dirty.

Manual checks: add a synthetic weekly entry, verify its rounded-up reserve and the available total, edit the weekly amount, save/reopen, then remove it and confirm the reserve disappears. Check the new computed column/card on iPhone/iPad. For a repeatable date check use an ended or future period, or a period ending 10 days from today: a £70 weekly entry should show £140 reserved. Confirm old regular entries still appear after importing/editing a version 1 file. Browser/device behaviour remains unverified for this feature.

## Overview payment checklist

Overview lists unpaid regular bills with read-only details. Tick a bill after it has come out; the reserve is released but the bank balance is not changed automatically. Expand Paid and untick to correct a mistake. Update the bank balance manually and save the JSON copy. Entries remains the place to add/edit/remove bills; changes there update the checklist too.

Reminders use the existing recorded due date: Due soon means the next seven calendar days, Due today means today and Overdue means the date has passed. Later and undated bills remain visible. This first slice uses existing monthly rows; reusable bill definitions, annual file boundaries, audit history and weekly payment checkboxes are not implemented yet.

Device check with fictional data: add dated/undated bills in Entries, tick one on Overview, verify available increases by its amount and the balance stays unchanged, expand Paid and reverse it, then save/reopen and inspect paid flags. Check phone/tablet layout, enlarged text and keyboard/VoiceOver focus after a row disappears. Automated tests cover state transitions, not actual rendering or native file behaviour.
