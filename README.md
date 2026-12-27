# Penceful

Penceful is moving to a small GitHub Pages site with local JSON files. The initial workspace opens, validates and edits JSON and saves a copy through the device's share sheet or browser download. Budgeting calculations and bank imports await workflow discovery.

File contents stay in the browser tab and are not uploaded or stored in a browser database. GitHub receives normal requests for the site files. Save manually before closing. Keep previous file versions; there is no automatic backup, sync or conflict detection. A successful share/download request is not proof the file was saved: inspect it in Files and use the confirmation button. Private/normal browser restrictions can affect share/download. There is a 1 MiB input limit.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory docs --bind 127.0.0.1`, then open `http://localhost:8000`. No dependencies or build step required. No real financial files should be placed inside this repository or web root. Preview server access stays on the Mac.

Run `node --test`, `node --check docs/app.js` and `node --check docs/document.js`. Browser and physical-device behaviour still need verification.

## Publish to GitHub Pages

The site is entirely inside `docs/`. With explicit approval for the specific commit and push, publish these changes to the chosen branch. In the repository's Settings → Pages, select Deploy from a branch, choose that branch and `/docs`, and Save. Enable HTTPS. This uses GitHub's existing branch-based Pages publishing, with `.nojekyll` and no custom CI or build pipeline.

Repository: `HumbleSoftwareDev/penceful`. Expected project address after Pages setup: `https://humblesoftwaredev.github.io/penceful/` (not deployed or verified). No Git actions or remote Pages settings were changed in preparing this site.

## Manual acceptance checks

1. Open the page on Mac/iPhone/iPad. Create a new file, enter synthetic JSON and confirm validation. Change it to malformed JSON; saving should be disabled and the contents retained.
2. Save synthetic JSON such as `{"example":2}` in a local `.json` file outside the repository and open it using the picker. Cancel the picker and try a `.json` file containing `{invalid`: current contents should remain unchanged. Imported text resembling markup must remain literal text in the editor.
3. Make changes, then try New/Open another valid file: expect a warning before replacing unsaved edits. Cancel to keep them. Browsers may suppress tab-close warnings, particularly on iOS; manual saving is essential.
4. Save a copy. Where offered, choose Save to Files from the share sheet; otherwise inspect the downloaded file. Cancel saving and confirm edits remain. Open the saved copy and compare its exact synthetic JSON text. Confirm the saved copy only after inspecting it. Check what happens with duplicate filenames; this app never directly writes back to the opened file.
5. Test text scaling, dark appearance, keyboard focus and portrait/landscape. After first online use, application files are cached for offline reopening; test offline reload after closing/reopening the page. The cache holds code/assets only, never document contents. The service worker updates when old tabs close; bump its cache version when application files change. Offline support on physical devices is unverified. Data remains in an open tab until it closes/reloads; no background save.

Current requirements/decisions: SPEC.md. Never stage, commit or push without explicit approval.
