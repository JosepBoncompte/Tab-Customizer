# Release 1.7.0

## What's new in 1.7.0

Reviewer complaints addressed first, then the rest.

1. **Stuck favicon, fixed at the root.** The extension never overwrites the `href` of the
   page's own favicon `<link>` tags; it adds its own identified `<link>` and reversibly
   neutralizes the page's (stashing `rel`, restoring it byte-exact on reset), which is what
   makes Chrome actually adopt the new icon while keeping the real icon address intact.
   Reset removes that link and reloads the page so Chrome re-caches the site's real icon.
   **Reset all tabs** now sweeps *every* open tab (not just ones with a tab-keyed record)
   and clears all saved customizations — the safety net to run before uninstalling. A
   `## Stuck favicon?` README section is wired to `chrome.runtime.setUninstallURL`, so anyone
   who uninstalls first still gets the fix.
2. **Persistence that survives closing the browser.** Three scopes, chosen per customization:
   "Just this tab" (default — dies with the tab, unchanged from before), "This page" (exact
   URL), and "This whole site" (origin). Page and site scopes are saved to `chrome.storage.local`
   and re-applied automatically after a full browser restart.
3. **Whole-site customization**, the most-requested feature: "This whole site" applies to every
   tab you open on that origin going forward, not just the one you customized.
4. SPA survival: title rewrites and in-app navigation (tested against YouTube) no longer knock
   the customization off — the background worker re-applies it when it detects the page
   overwrote the custom title.
5. A "Saved customizations" manage view lists every persisted (page/site) customization with a
   per-item forget (✕) that restores any tab it currently applies to, not just the storage
   record. Tab-scoped items are intentionally not listed (there's nothing to manage — they die
   with the tab).
6. The tab preview now shows the page's real favicon before you pick an emoji; emoji favicons
   render at 64px with shrink-to-fit instead of looking soft.
7. Privacy: the Amplitude SDK was removed and replaced with a ~40-line HTTP client. Page
   addresses, hostnames, and the title text a user types are never sent. Usage analytics report
   the chosen icon, the title's shape (preset/custom/empty plus a length bucket) and which preset
   was used — never the typed text itself. Popup bundle dropped from 321KB to 237KB.
8. Perf/UX: no-op storage writes and script injections eliminated; Reset only reloads a tab that
   was actually customized; Enter applies immediately; visible focus rings; "Surprise me" label
   on the randomizer; "Reset all tabs" demoted to a subordinate action so it doesn't
   compete with "Reset this tab".
9. Build/security: 10 npm vulnerabilities (1 critical) fixed; upgraded to React 19; added a
   vitest harness (73 tests) and GitHub Actions CI; `dist/` is now a self-contained, loadable,
   zippable extension package via `npm run package`.

---

## Manual verification matrix

Run this in full before merging/tagging. Each row is a discrete pass/fail — don't skip steps
because an earlier row passed on a different site.

### Core favicon/title flow

- [ ] **Normal-favicon site (e.g. github.com):** open a tab, set an emoji + title in the popup →
      confirm both apply to the tab immediately. Click **Reset (✕)** → confirm the tab reloads
      and the site's original favicon and title return, with no leftover emoji anywhere (title
      bar, tab strip, task switcher if visible).
- [ ] **No-favicon site** — must be http(s), since the extension cannot script `file://` or
      `chrome://` pages at all. Use a served page with no `<link rel="icon">` (e.g.
      `http://example.com`): repeat the same set → confirm → Reset
      flow. Confirm the emoji still applies and Reset still cleanly returns to "no favicon"
      (exercises the cache-buster path, not just the "real icon present" path).

- [ ] **The icon actually changes (2026-08-03 regression, highest priority):** on a site that
      has its own favicon, pick an emoji and confirm the **tab strip icon changes**, not just the
      title. This broke once already: only appending our own `<link>` isn't enough, because
      Chrome keeps honoring the page's own `rel="icon"`. Then Reset and confirm the site's real
      icon returns after the reload — that verifies the `rel` stash/restore round-trip.
- [ ] **Typing vs picking:** type an emoji directly into the icon field (the picker is now always
      visible below) and confirm it applies; then pick one from the picker and confirm that
      applies too. Both paths must change the real tab icon.

### SPA / dynamic title survival

- [ ] **YouTube:** set an emoji + title on a YouTube tab. Navigate in-app to another video
      (client-side navigation, not a full reload) → confirm the emoji/title survive the
      navigation. Let YouTube rewrite the tab title (e.g. switch tabs and back, or wait for a
      notification-count prefix) → confirm the custom title is re-applied rather than left
      overwritten.

### Persistence scopes

- [ ] **"Just this tab" (default):** set a customization, confirm the scope control shows "Just
      this tab" selected. Close the tab, reopen the same URL in a new tab → confirm it is
      **not** customized (this scope must not survive).
- [ ] **"This page":** set a customization with scope "This page" on a specific URL. Fully quit
      Chrome (not just close the window) and reopen it, navigate back to that exact URL →
      confirm the customization re-applies automatically with no popup interaction needed.
- [ ] **"This whole site":** set a customization with scope "This whole site" on an origin. Open
      a **new** tab to a different path on the same origin → confirm it applies there too,
      without ever having opened the popup on that new tab.

### Reset all tabs

- [ ] With at least one tab-scoped customization and one site-applied tab open, click
      **Reset all tabs** in the popup. Confirm every customized tab reverts (reloads, original
      favicon/title back). Then open the service worker console (`chrome://extensions` → Tab
      Customizer → "service worker" link → Console) and run:
      ```js
      chrome.storage.local.get(null, console.log)
      ```
      Confirm the result has **no** numeric keys, no `url:` keys, and no `site:` keys — storage
      is fully empty.

### Manage view

- [ ] With at least one "This page" and one "This whole site" customization saved (and at least
      one plain tab-scoped one for contrast), open the popup and expand **Saved customizations
      (N)**. Confirm: the count and rows match the page/site records only; each row shows the
      emoji, title, "page"/"whole site" label, and hostname; the tab-scoped customization does
      **not** appear as a row. Click a row's ✕ → confirm the row disappears immediately and, if
      a matching tab is open, that tab restores (reloads to its original favicon/title).

### Legacy records

- [ ] In the service worker console, seed an old-format record directly (replace `123` with a
      real open tab's id from `chrome.tabs.query({}, console.log)`):
      ```js
      chrome.storage.local.set({
        "123": {
          emojiText: "🧪",
          customTitle: "Legacy test",
          customFaviconDataUrl: "",
          url: "https://example.com/",
          perSite: true
        }
      })
      ```
      Reload that tab's page (or trigger `tabs.onUpdated`) and confirm the customization still
      applies. Then re-open the popup on that tab and confirm the scope control reads **"This
      whole site"** (i.e. legacy `perSite: true` normalizes to scope `"site"`, not `"tab"`).

### Reset behavior

- [ ] **Uncustomized tab:** open the popup on a tab with no customization applied, click Reset →
      confirm the tab does **not** reload (nothing to undo, so no-op).
- [ ] **Customized tab:** repeat on a tab that has an active customization → confirm it does
      reload and the original favicon/title return.

### Favicon preview

- [ ] On a site with a real favicon, open the popup before typing an emoji → confirm the tab
      preview shows the page's actual favicon (not a placeholder). Start typing an emoji →
      confirm the preview switches to the emoji.
- [ ] On a site with no favicon, open the popup before typing an emoji → confirm the preview
      falls back to the placeholder (no broken image icon).

### Dark mode

- [ ] Toggle the OS theme (System Preferences / Settings → Appearance) and reopen the popup in
      both light and dark → confirm colors, contrast, and the tab preview all adapt correctly.

### Keyboard-only walkthrough

- [ ] Using Tab/Shift+Tab and arrow keys only (no mouse), navigate through: emoji input, title
      input, scope radio group, Reset this tab, Reset all tabs, Surprise me, and the manage
      view's forget buttons (expand the `<details>` first). Confirm a visible focus ring appears
      on every focusable control.
- [ ] Specifically check the emoji input, title input, and Reset button inside the tab preview
      row (`.row-of-tab-emulators`, which has `overflow: hidden` and a `height: 70px` clip
      region) — confirm the focus outline (`outline-offset: 2px`) is fully visible and not
      clipped at the top/bottom edge of the row when each control is focused via keyboard.
- [ ] Confirm Enter in either the emoji or title field applies the customization immediately
      (no need to wait for the debounce or click away).

### Emoji picker

- [ ] Open the emoji picker and confirm it loads emoji data (it fetches at runtime, not
      bundled) — check for a populated grid, not a permanently empty/loading state. Confirm
      search/filter and picking an emoji both work.

---

## Store submission notes

### Permission justifications (for the reviewer notes field)

- **`host_permissions`: `https://*/*`, `http://*/*`** — required to re-apply a saved
  customization on navigation *without a user gesture* (the core feature: revisiting a
  page/site should restore its custom title/favicon automatically, which requires
  `chrome.scripting.executeScript` to run without the user re-opening the popup). Narrowing to
  `activeTab` was considered and rejected — it would break automatic re-apply entirely, since
  `activeTab` only grants access after an explicit user gesture on that specific tab.
- **`favicon`** — used solely to render the page's real favicon in the popup's tab preview
  (via Chrome's internal `_favicon` page) before the user picks an emoji. No favicon data is
  read outside the popup UI.
- **`tabs`** — read the active tab's URL/title and listen for navigation (`tabs.onUpdated`,
  `tabs.onRemoved`) so customizations can be looked up and re-applied per tab.
- **`scripting`** — inject the small function that sets/reads the page's title and the
  extension's own identified favicon `<link>`; also used to remove that link on Reset/Restore.
- **`storage`** — persist customizations locally (`chrome.storage.local`) across the three
  scopes; nothing is sent to any server.

### Listing copy — points to update

- Mention the three persistence scopes by name: "Just this tab" (default), "This page", and
  "This whole site" — and that page/site scopes survive closing and reopening the browser.
- Mention **Reset all tabs** as a one-click safety net (especially useful before
  uninstalling).
- Mention that the stuck-favicon issue reported in past reviews is fixed at the root, with a
  link to the README's `## Stuck favicon?` section for anyone still seeing a cached icon from
  before the update.
- No privacy-policy changes needed in substance, but if the listing states what data is
  collected, confirm it still matches reality: booleans/enums only, no URLs/hostnames/titles/
  emoji ever transmitted (see `src/amplitude.ts` for the current client).

---

## Draft replies to the three Chrome Web Store reviews

**DRAFTS FOR THE OWNER TO SEND — nothing in this section is posted automatically. Read, edit to
taste, and post manually from the Chrome Web Store developer dashboard.**

### (a) "Stuck favicon / don't install this"

> Sorry about this, and thanks for the detailed report. The root cause was a bug where the
> extension's favicon injection could interfere with Chrome's own favicon cache for a site,
> which made the emoji icon stick even after resetting or uninstalling. This is fixed in 1.7.0:
> the extension now only ever adds a favicon link of its own and never touches the page's own
> favicon tags, so a reload always lets Chrome re-cache the real icon.
>
> If a tab from before the update is still stuck: open the extension popup on that tab and
> click "Reset all tabs" (works even for tabs you didn't customize this session), or just
> revisit/reload the affected site — that's usually enough on its own. If it's still stuck
> after that, go to Chrome Settings → Privacy and security → Delete browsing data → check
> "Cached images and files" → Clear data, then revisit the site. You never need to delete or
> recreate your Chrome profile to fix this — that was never necessary and we're sorry if it
> seemed like the only option.

### (b) "Won't save after closing and reopening the browser"

> You're right, and this is fixed in 1.7.0. Before this update every customization was
> tab-only by design, so it was always lost on restart. Now there's a "Remember" choice right
> in the popup: "Just this tab" (old behavior, the default), "This page" (that exact URL), or
> "This whole site" (the whole domain). Pick "This page" or "This whole site" and the
> customization is saved and automatically re-applied the next time you open Chrome — no need
> to redo it. Thanks for flagging this, it was a real gap.

### (c) "Please apply to the whole domain"

> Shipped in 1.7.0 — thank you for the suggestion. In the popup there's now a "Remember: This
> whole site" option; pick it and the customization applies to every tab you open on that
> domain from now on, not just the tab you set it from, and it survives closing and reopening
> the browser too.

---

## Known open items (from the final whole-branch review)

None block the release, but decide on the first two before you submit.

- **Reset (✕) deletes a whole-site record set from a different page.** `restoreTab` clears the
  tab, page, and site records for the tab's URL, so pressing ✕ on one page of a site-scoped
  customization removes the record you created elsewhere. The other open tabs on that origin
  keep their injected link and custom title until they reload, and because their record is gone,
  ✕ in those popups becomes a no-op — only a manual reload or "Reset all tabs" clears them.
  Fixing it means clearing only the tier the tab's own record is scoped to (the rule the manage
  view's forget already uses), which changes documented Reset behaviour — hence left for you.
- **A pre-1.5 (1.4.0) customization loses its title on upgrade.** Records from that era used
  different field names; the emoji is recovered, the title reads back empty. It no longer crashes
  the popup (that was a bug fixed in this branch), but the old title isn't migrated.
- **`AMPLITUDE_API_KEY` must be set** or `npm run package` produces a zip with the analytics code
  stripped entirely. Put it in `.env` (see `.env.example`); the build now prints a warning when it
  is missing, so this should no longer pass unnoticed.
- **`reapplyIfTitleHijacked` has a narrow version of the startup-sweep race** that was fixed for
  the main re-apply path: a page rewriting its own title during session restore, before the stale
  tab-record sweep completes, could re-apply from a previous session's record.

## Release checklist (owner-only — not performed by this automation)

- [ ] Run the full manual verification matrix above and confirm every row passes.
- [ ] Confirm `AMPLITUDE_API_KEY` was set for the build that produced the zip you upload (put it
      in `.env` — the build prints a warning when it is missing).
- [ ] Merge `fix/stuck-favicon-and-modernize` to `main` (PR + CI green, or fast-forward if solo).
- [ ] Tag the release: `git tag v1.7.0` (and push the tag).
- [ ] Upload `tab-customizer-v1.7.0.zip` to the Chrome Web Store (and Edge Add-ons if
      maintained in parallel).
- [ ] Update the store listing copy per the "Store submission notes" section above, including
      the permission justifications in the reviewer notes field.
- [ ] Post the three review replies above (edited to taste) from the developer dashboard.
