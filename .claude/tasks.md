# Tab Customizer — Improvement & Fix Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the three Chrome Web Store review complaints, harden the extension's correctness/performance, refresh the UX/UI, make analytics privacy-safe, modernize dependencies, and put packaging/tests/CI in place for confident releases.

**Architecture:** Keep the current split — React/TS popup (`src/App.tsx`), MV3 service worker (`src/background.ts`), self-contained injected functions (`src/lib/favicon.ts`), promise-wrapped `chrome.storage.local` (`src/lib/storage.ts`). The one structural change: persistence gains a **user-selectable scope** — "this tab" (default, dies with the tab), "this page" (exact URL, survives restarts), "this whole site" (origin, survives restarts). The page/site scopes are what fix review #1; tab ids don't survive restarts, so restart persistence must be keyed by URL/origin.

**Tech Stack:** TypeScript 5.9, React 19 (upgraded in Task 2), webpack 5, frimousse (emoji picker), Amplitude via direct HTTP API (SDK removed in Task 13), vitest (new), GitHub Actions (new).

## Decisions (owner, 2026-08-02)

- **Persistence default = tab-scoped** (customization dies when the tab closes). Users can opt into per-URL or per-site persistence via a visible scope control. Restart persistence is opt-in, not automatic.
- **Analytics: no URLs, no hostnames, no content** in any event payload.
- **Execution: subagent per task**, review between tasks (superpowers:subagent-driven-development).

## Current state (scanned 2026-08-02, branch `fix/stuck-favicon-and-modernize`)

Already done on this branch (⚠️ **not merged to `main`, not released**):

- ✅ **Review #2 (stuck favicon)** — `setTabProperties` only adds/removes its own `<link id="dynamic-favicon-by-tabify-extension-123">`; never mutates page links. Restore removes the link + reloads. `setUninstallURL` points at a help page (URL is still a TODO placeholder).
- ✅ **Review #3 (per-domain memory)** — opt-in "Remember for this whole site" checkbox, `site:<origin>` records, background re-applies on load.
- ✅ Modernized: TS + typed modules, React 18, eslint flat config, prettier, frimousse picker, dark mode.

Still broken / missing (found in scan):

- ❌ **Review #1** — customizations are keyed by tab id only → nothing can survive a browser restart, and there's no way to opt into persistence for a single page (`src/lib/storage.ts`, `src/background.ts:56-58`).
- ❌ "Restore all tabs" only restores tabs with *tab-keyed* records; tabs customized via a `site:` record (fresh tab, auto-applied) keep the emoji until manual reload (`src/background.ts:136-154`).
- ❌ SPA/dynamic sites (YouTube, Gmail) overwrite the custom title after load; nothing re-applies it.
- ❌ Amplitude sends the **full URL** of every tab on popup open (`src/App.tsx:103`) — privacy/store-policy risk. `defaultTracking: true` is noisy; events may be dropped when the popup closes before flush.
- ❌ Popup fires a debounced `submit` on every open even when nothing changed → pointless storage writes + script injection.
- ❌ Reset (✕) reloads the tab even when nothing was customized.
- ❌ `web_accessible_resources` exposes `_favicon/*` to **all extensions** but nothing uses it; popup HTML `<title>` is "React extension".
- ❌ Favicon rendered at 32×32 with hardcoded `bold 30px Arial` — blurry on HiDPI, some glyphs clip.
- ❌ `dist/` is not a loadable/zippable extension (manifest copied to `dist/manifest.json` still references `dist/src/...`); repo root (with `node_modules/`, `.idea/`, screenshots) is the "extension".
- ❌ No tests, no CI. `.DS_Store` is tracked in git.

Dependency review (`npm outdated` + `npm audit`, 2026-08-02):

- 🔴 **10 vulnerabilities (1 critical, 7 high)** — all in the webpack build chain (webpack 5.75.0 cross-realm/XSS advisories fixed in ≥5.104.1; `serialize-javascript` DoS via `terser-webpack-plugin`). Build-time only, but `npm audit fix` resolves all of them within existing semver ranges.
- 🟠 `@amplitude/analytics-browser` 2.6.1 → 2.45.5 (≈2 years of minors behind) — moot after Task 13, which **removes the SDK** in favor of a ~40-line HTTP client (popup bundle is 246KB; the SDK is a large slice of it).
- 🟠 React 18.2 → 19.2.8 — safe major here: `createRoot` already used, no legacy APIs, and frimousse's peer range is `react ^18 || ^19`.
- 🟠 `@types/chrome` 0.1.42 → 0.2.5, `webpack-cli` 5 → 7, `@types/node` 20 → 24 (match CI Node) — routine majors.
- 🟡 Minor drift across eslint/prettier/ts-loader/html-webpack-plugin/typescript-eslint — `npm update` territory.
- ⛔ TypeScript 5.9.3 → 7.0.2 **deliberately not taken** — TS 7 is the native (Go) compiler; `ts-loader`/`typescript-eslint` support isn't there yet. Revisit later.
- ✅ frimousse 0.3.0 is the latest release — keep.

## Global Constraints

- Manifest V3; service worker listeners must be registered at top level (they already are — keep it that way).
- Injected functions (`src/lib/favicon.ts`) run in the page context via `executeScript({func})` — they must stay fully self-contained (params + page globals only; no imports, no outer-scope captures).
- **Never modify the `href` of the page's own favicon `<link>` elements** — add/update/remove our single identified link (`TABIFY_FAVICON_ID`, keep the legacy id value `dynamic-favicon-by-tabify-extension-123`); neutralizing the page's own icon links by reversibly swapping their `rel` (stashed, restored byte-exact) is how the icon actually changes. This is the stuck-favicon fix; do not regress it. Restore always ends in a tab reload.
- Never send full page URLs, hostnames, or content (emoji, titles) to analytics — booleans/counts/enum values only.
- Verification is manual for extension behavior (matrix in Task 15) + vitest for `src/lib/` after Task 1.
- Every task ends with `npm run typecheck && npm run lint && npm test && npm run build` green, then a commit.

---

### Task 1: Test harness (vitest) + CI

Everything after this gets TDD for `src/lib/` logic. Keep it minimal: jsdom environment, a tiny `chrome.storage.local` fake, no canvas (jsdom has none — canvas-dependent code is covered manually).

**Files:**
- Create: `vitest.config.ts`, `src/lib/__tests__/emoji.test.ts`, `src/lib/__tests__/favicon.test.ts`, `src/test/chrome-mock.ts`
- Create: `.github/workflows/ci.yml`
- Modify: `package.json` (add `vitest`, `jsdom`, `"test": "vitest run"`)

**Interfaces:**
- Produces: `src/test/chrome-mock.ts` exporting `installChromeMock(): { storage: Record<string, unknown> }` — installs a `globalThis.chrome.storage.local` fake backed by a plain object, implementing `get(keys, cb)`, `set(items, cb)`, `remove(keys, cb)` with callback semantics matching Chrome (and no `runtime.lastError`). Later tasks' storage tests consume this.

**Steps:**

- [ ] **Step 1: Install and configure**

```bash
npm i -D vitest jsdom
```

`vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "jsdom",
        include: ["src/**/__tests__/**/*.test.ts"],
    },
});
```

Add `"test": "vitest run"` to package.json scripts.

- [ ] **Step 2: Write the chrome mock**

`src/test/chrome-mock.ts`:

```ts
export function installChromeMock(): { storage: Record<string, unknown> } {
    const data: Record<string, unknown> = {};
    const local = {
        get(keys: string[] | null, cb: (res: Record<string, unknown>) => void) {
            if (keys === null) return cb({ ...data });
            const res: Record<string, unknown> = {};
            for (const k of keys) if (k in data) res[k] = data[k];
            cb(res);
        },
        set(items: Record<string, unknown>, cb: () => void) {
            Object.assign(data, items);
            cb();
        },
        remove(keys: string[], cb: () => void) {
            for (const k of keys) delete data[k];
            cb();
        },
    };
    (globalThis as Record<string, unknown>).chrome = {
        storage: { local },
        runtime: { lastError: undefined },
    };
    return { storage: data };
}
```

- [ ] **Step 3: Baseline tests for existing behavior**

`src/lib/__tests__/emoji.test.ts` — `lastGrapheme`: returns last emoji of a string, keeps ZWJ sequences (`"a👨‍👩‍👧"` → `"👨‍👩‍👧"`), flags (`"🇪🇸"` → `"🇪🇸"`), empty/whitespace → `""`.

`src/lib/__tests__/favicon.test.ts` — with jsdom: `setTabProperties("T", "data:x", "test-id")` adds exactly one `<link id="test-id">` as the **last** icon link in `<head>` and never touches a pre-existing `<link rel="icon">`; calling it twice doesn't duplicate; `setTabProperties("", "", "test-id")` removes it; `restoreTabProperties("test-id")` removes it and, when the page has **no** icon links at all, appends a `/favicon.ico` cache-buster link. (These pin the stuck-favicon fix so it can't regress.)

- [ ] **Step 4: Run tests, verify green**

Run: `npm test` — expect PASS. If a grapheme test fails, fix the test expectation against real `Intl.Segmenter` behavior, not the implementation.

- [ ] **Step 5: CI workflow**

`.github/workflows/ci.yml`: on push/PR → checkout, setup-node 24 (current LTS) with npm cache, `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

- [ ] **Step 6: Commit** — `test: add vitest harness, chrome mock, favicon regression tests, CI`

---

### Task 2: Dependency upgrades & security fixes

Do this right after the harness exists so every later task builds on current, audited deps — and regressions surface in tests, not in the store.

**Files:**
- Modify: `package.json`, `package-lock.json`
- Possibly touch: `src/index.tsx`, `src/background.ts` (type fixes from `@types/react` 19 / `@types/chrome` 0.2)

**Steps:**

- [ ] **Step 1: Security fixes (build chain)**

```bash
npm audit fix
npm audit   # expect: 0 vulnerabilities
```

This moves webpack to 5.109.x (critical cross-realm + XSS advisories) and fixes `serialize-javascript`/`terser-webpack-plugin` — all within existing semver ranges.

- [ ] **Step 2: Minor drift**

```bash
npm update   # eslint 10.8, prettier 3.9, ts-loader 9.6.2, html-webpack-plugin 5.6.8, typescript-eslint 8.65, globals, eslint-plugin-react-refresh
```

Leave `@amplitude/analytics-browser` untouched — it's deleted in Task 13; upgrading it now is wasted motion.

- [ ] **Step 3: Majors worth taking**

```bash
npm i react@19 react-dom@19
npm i -D @types/react@19 @types/react-dom@19 @types/chrome@latest @types/node@24 webpack-cli@latest
```

React 19 notes for this codebase: `createRoot` is already used ([src/index.tsx](src/index.tsx)); no `defaultProps`, no legacy context, no `ReactDOM.render` — expect a clean compile. frimousse declares `react ^18 || ^19`. Fix any `@types/chrome` 0.2 signature changes at call sites (likely candidates: `chrome.scripting.executeScript` overloads in `src/background.ts`).

- [ ] **Step 4: Majors deliberately NOT taken (record in commit message)**
  - `typescript` 7.x — native compiler; `ts-loader` and `typescript-eslint` don't support it yet. Stay on 5.9.x.
  - Build-tool migration (Vite/CRXJS/WXT/rspack) — see "Deliberately not doing".

- [ ] **Step 5: Verify**

`npm run typecheck && npm run lint && npm test && npm run build`, then load unpacked and smoke-test: popup renders, emoji picker loads, apply + reset work, dark mode ok. Note the `dist/src/index.js` size before/after in the commit message (baseline: 246KB).

- [ ] **Step 6: Commit** — `chore: npm audit fix, React 19, @types/chrome 0.2, minor dep drift`

---

### Task 3: Persistence scopes — "this tab / this page / this whole site" (fixes review #1)

**The structural change, per owner decision:** the default stays **tab-scoped** (customization dies when its tab closes), and the single "Remember for this whole site" checkbox becomes a three-way scope control. The new **"this page"** scope (exact URL) and the existing **"this whole site"** scope (origin) survive browser restarts — that's the opt-in fix for review #1. Tab ids don't survive restarts, so anything restart-persistent must be keyed by URL/origin.

Storage model, three tiers (lookup precedence: tab → url → site):

- numeric `<tabId>` → `TabCustomization` — default scope; cleared on tab close (existing `onRemoved` listener) and swept wholesale at browser startup (previous session's tab ids are meaningless).
- `url:<normalized-url>` → `SavedCustomization` — new, opt-in "remember for this page". Normalization: strip `#fragment`, keep query string.
- `site:<origin>` → `SavedCustomization` — existing, unchanged keys.

**Files:**
- Modify: `src/lib/types.ts` (add `Scope`, `SavedCustomization`; rework `TabCustomization`)
- Modify: `src/lib/storage.ts` (url-keyed CRUD, `clearStaleTabRecords`, `getAllCustomizations`, `clearAllCustomizations`, legacy normalization)
- Modify: `src/background.ts` (`lookupCustomization` helper; startup sweep; restore clears all tiers)
- Modify: `src/App.tsx` (scope control replaces the checkbox; three-tier load/save)
- Modify: `src/App.css` (scope control styling)
- Test: `src/lib/__tests__/storage.test.ts`
- Modify: `CLAUDE.md` (persistence section)

**Interfaces:**
- Produces (in `src/lib/types.ts`):

```ts
export type Scope = "tab" | "url" | "site";

/** What gets rendered onto a tab; stored under url:/site: keys. */
export interface SavedCustomization {
    emojiText: string;
    customTitle: string;
    customFaviconDataUrl: string;
}

/** Stored per live tab id; url scopes re-application to the same origin. */
export interface TabCustomization extends SavedCustomization {
    url: string;
    scope: Scope;
}
```

- Produces (in `src/lib/storage.ts`; consumed by Tasks 4, 5, 10):
  - `normalizeUrl(url: string): string | null` — origin+path+query, no hash; `null` for unparseable urls.
  - Tab CRUD kept: `getCustomization(tabId)` / `setCustomization(tabId, value)` / `clearCustomization(tabId)`. `getCustomization` normalizes legacy records at read time: `perSite: true` → `scope: "site"`, missing scope → `"tab"` (no migration pass needed — old and new shapes overlap).
  - `getUrlCustomization(url): Promise<SavedCustomization | undefined>` / `setUrlCustomization(url, value)` / `clearUrlCustomization(url)`.
  - Site CRUD unchanged (`SiteCustomization` type is replaced by `SavedCustomization`).
  - `getAllCustomizations(): Promise<{ urls: Array<{ url: string; value: SavedCustomization }>; sites: Array<{ origin: string; value: SavedCustomization }> }>` — persistent tiers only; tab records are transient and excluded.
  - `clearAllCustomizations(): Promise<void>` — removes every numeric, `url:` and `site:` key (and nothing else — Task 13 stores a `deviceId` key in the same area).
  - `clearStaleTabRecords(): Promise<void>` — removes **all** numeric keys; called on `chrome.runtime.onStartup`.
- Produces (in `src/background.ts`; consumed by Task 5):
  - `lookupCustomization(tabId: number, url: string): Promise<SavedCustomization | undefined>` — tab record (if same-origin with `url`) → url record → site record.

**Steps:**

- [ ] **Step 1: Write failing storage tests** (`src/lib/__tests__/storage.test.ts`, using `installChromeMock`)

```ts
it("round-trips a url customization and ignores the #fragment", async () => {
    await setUrlCustomization("https://a.com/x?q=1#frag", CUST);
    expect(await getUrlCustomization("https://a.com/x?q=1#other")).toEqual(CUST);
    expect(await getUrlCustomization("https://a.com/y")).toBeUndefined();
});

it("normalizes legacy perSite records to scope at read time", async () => {
    const { storage } = mock;
    storage["123"] = { emojiText: "🔥", customTitle: "T",
        customFaviconDataUrl: "data:x", url: "https://a.com/x", perSite: true };
    expect((await getCustomization(123))?.scope).toBe("site");
});

it("clearStaleTabRecords removes numeric keys only", async () => {
    const { storage } = mock;
    storage["123"] = TAB_CUST;
    storage["url:https://a.com/x"] = CUST;
    storage["site:https://a.com"] = CUST;
    storage["deviceId"] = "abc";
    await clearStaleTabRecords();
    expect(Object.keys(storage)).toEqual([
        "url:https://a.com/x", "site:https://a.com", "deviceId",
    ]);
});
```

Plus: `clearAllCustomizations` removes numeric + `url:` + `site:` keys but leaves `deviceId`; `getAllCustomizations` returns both persistent tiers and excludes numeric keys.

- [ ] **Step 2: Run tests, verify they fail** (`npm test` — functions don't exist yet)

- [ ] **Step 3: Implement types + storage** per the Interfaces block above.

- [ ] **Step 4: Rewire `src/background.ts`**

- Add `lookupCustomization(tabId, url)` (tab → url → site, with the same-origin guard on the tab record) and use it in `reapply`.
- Keep the `tabs.onRemoved` listener (tab-scoped cleanup — still the default behavior).
- Add `chrome.runtime.onStartup` → `void clearStaleTabRecords()`.
- `restoreTab(tabId)`: get tab url → inject `restoreTabProperties` → `clearCustomization(tabId)` + `clearUrlCustomization(url)` + `clearSiteCustomization(url)` → reload. (Restore-all is rebuilt in Task 4.)

- [ ] **Step 5: Rewire `src/App.tsx`**

- State: `scope: Scope` (default `"tab"`) replaces `perSite: boolean`.
- UI: replace the checkbox with a labeled three-option segmented control / radio group — `Remember: ( ) Just this tab (•) This page ( ) This whole site` (default "Just this tab"). Disabled when `!canCustomize`.
- Load precedence: tab record (sets its saved `scope`) → url record (`scope: "url"`) → site record (`scope: "site"`).
- Submit: always write the tab record `{...saved, url: tabUrl, scope}`; then `scope === "url"` → `setUrlCustomization` + `clearSiteCustomization`; `scope === "site"` → `setSiteCustomization` + `clearUrlCustomization`; `scope === "tab"` → clear both url + site records. Empty inputs → clear all three tiers for this tab/url.

- [ ] **Step 6: Run tests + build** (`npm test && npm run typecheck && npm run build`)

- [ ] **Step 7: Manual verification (the actual review scenario)**

- Default scope: customize → close the tab → reopen the same URL → clean (no customization). ✔ old behavior preserved.
- "This page": customize → quit Chrome fully → reopen → revisit/restore the URL → emoji + title re-apply. ✔ review #1 fixed.
- "This whole site": customize github.com → open a second github.com tab → applies. ✔ unchanged.
- Reset on each scope → customization gone everywhere for that tab/url.

- [ ] **Step 8: Update CLAUDE.md persistence paragraph + Commit** — `feat: persistence scopes (tab/page/site); page+site survive restarts`

---

### Task 4: "Restore all tabs" restores every customized tab (closes the review #2 safety-net gap)

Today restore-all only touches tabs that had tab-keyed records; a tab that got its emoji from a `site:` record keeps it until manually reloaded. Rebuild restore-all to sweep **all** tabs: inject `restoreTabProperties` into every scriptable tab, reload the tabs where our link was actually present, then `clearAllCustomizations()`.

**Files:**
- Modify: `src/lib/favicon.ts` (`restoreTabProperties` returns `boolean` — whether our link was found/removed)
- Modify: `src/background.ts` (`restoreAllTabs`)
- Test: extend `src/lib/__tests__/favicon.test.ts`

**Interfaces:**
- Consumes: `clearAllCustomizations` (Task 3 — clears all three tiers).
- Produces: `restoreTabProperties(faviconId: string): boolean` (still self-contained — a return value serializes fine through `executeScript` results).

**Steps:**

- [ ] **Step 1: Failing test** — `restoreTabProperties` returns `true` when it removed our link, `false` when the link wasn't there.
- [ ] **Step 2: Implement** — add the return; keep everything else identical.
- [ ] **Step 3: Rebuild `restoreAllTabs()`**

```ts
async function restoreAllTabs(): Promise<number> {
    const tabs = await chrome.tabs.query({});
    let restored = 0;
    await Promise.all(
        tabs.map(async (tab) => {
            if (tab.id == null || !tab.url || !/^https?:\/\//.test(tab.url)) return;
            try {
                const [res] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: restoreTabProperties,
                    args: [TABIFY_FAVICON_ID],
                });
                if (res?.result) {
                    restored += 1;
                    await chrome.tabs.reload(tab.id);
                }
            } catch {
                /* unscriptable tab (CSP, discarded) — skip */
            }
        })
    );
    await clearAllCustomizations();
    return restored;
}
```

(Promise-form `chrome.scripting`/`chrome.tabs` APIs are available in MV3 — this also cleans up the callback pyramid.)

- [ ] **Step 4: Manual verification** — customize tab A directly, open tab B on a site-remembered origin (auto-applied), click "Restore all tabs" → both reload with original favicons, storage has no numeric/`url:`/`site:` keys left (check via `chrome.storage.local.get(null)` in the SW console).
- [ ] **Step 5: Commit** — `fix: restore-all sweeps every tab, not just tab-keyed records`

---

### Task 5: Survive SPA navigations and dynamic title overwrites

Sites like YouTube/Gmail rewrite `document.title` after load and navigate without a full page load, wiping the custom title. Handle both `onUpdated` signals:

**Files:**
- Modify: `src/background.ts`
- Modify: `CLAUDE.md` (verification list gains an SPA-title case)

**Interfaces:**
- Consumes: `lookupCustomization` (Task 3), `applyToTab`.

**Steps:**

- [ ] **Step 1: Extend the `onUpdated` listener**

```ts
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!tab.url) return;
    if (changeInfo.status === "complete" || changeInfo.url) {
        void reapply(tabId, tab.url);
        return;
    }
    if (changeInfo.title) void reapplyIfTitleHijacked(tabId, tab.url, changeInfo.title);
});

async function reapplyIfTitleHijacked(tabId: number, url: string, newTitle: string) {
    const cust = await lookupCustomization(tabId, url);
    if (cust?.customTitle && newTitle !== cust.customTitle) {
        applyToTab(tabId, cust.customTitle, cust.customFaviconDataUrl);
    }
}
```

Loop safety: our own `document.title = customTitle` fires `onUpdated` with `changeInfo.title === customTitle`, which the `!==` guard drops — no ping-pong. A hostile page rewriting its title in a loop would cause repeated re-application; acceptable (bounded by the page's own behavior).

- [ ] **Step 2: Manual verification** — customize a YouTube tab, click through several videos: title + emoji persist across in-app navigation and title rewrites. Check the SW console for error spam (should be none).
- [ ] **Step 3: Commit** — `fix: re-apply customization on SPA navigation and dynamic title changes`

---

### Task 6: Real uninstall help page (finishes review #2's mitigation)

`UNINSTALL_HELP_URL` points at `https://github.com/JosepBoncompte/Tab-Customizer#stuck-favicon` — marked TODO, and the README has no such section. Repo verified public at that address (2026-08-02), so only the README section is missing. The uninstall page is the only thing that can run after uninstall; it must actually help.

**Files:**
- Modify: `README.md` (add the help section), `src/background.ts` (remove the TODO)

**Steps:**

- [ ] **Step 1: Write the README section** — heading `## Stuck favicon?` (anchor `#stuck-favicon`), content: why it happens (Chrome caches favicons per-profile in its own DB; extensions can't evict entries), the fix (Settings → Privacy → Clear browsing data → "Cached images and files" → then revisit the site; or just revisit/reload the site — Chrome re-caches the real favicon), and the prevention (click "Restore all tabs" in the popup before uninstalling). Explicitly say profile recreation is never needed.
- [ ] **Step 2: Remove the TODO comment on `UNINSTALL_HELP_URL`** — the URL itself is correct.
- [ ] **Step 3: Verify** — push, open the URL in a browser: the anchor scrolls to the section. Uninstall the unpacked extension → the page opens.
- [ ] **Step 4: Commit** — `docs: real stuck-favicon help page wired to setUninstallURL`

---

### Task 7: Popup no-op guard + safe Reset

Two wasteful behaviors: (a) the debounced `submit` fires 400ms after every popup open, re-writing storage and re-injecting the script even when the user changed nothing; (b) Reset (✕) always sends `restoreTab`, which reloads the page even if nothing was ever customized (annoying accidental-click behavior).

**Files:**
- Modify: `src/App.tsx`

**Steps:**

- [ ] **Step 1: Dirty guard** — keep a `savedRef = useRef<{emoji: string; title: string; scope: Scope} | null>(null)`; set it after the initial load (to the loaded values, or `{emoji:"",title:"",scope:"tab"}` when nothing exists). In the debounced effect, skip `submit` when current state deep-equals `savedRef.current`; after a real `submit`, update `savedRef.current`.
- [ ] **Step 2: Safe reset** — in `handleReset`, only send `{type:"restoreTab"}` when there *was* something to reset (`savedRef.current` non-empty or current inputs non-empty); otherwise just clear local state. Update `savedRef.current` to empty afterwards.
- [ ] **Step 3: Manual verification** — open popup on an uncustomized tab, wait 1s, close: SW console shows no injection; storage stays empty. Click ✕ on an uncustomized tab: no reload. Normal customize/reset flows unchanged.
- [ ] **Step 4: Commit** — `perf: skip no-op writes/injections; reset only reloads when something was customized`

---

### Task 8: Crisper favicon rendering

32×32 with hardcoded `bold 30px Arial` is blurry on HiDPI displays and clips wide glyphs. Render at 64×64 with shrink-to-fit.

**Files:**
- Modify: `src/lib/emoji.ts` (`emojiToFaviconDataUrl`)

**Steps:**

- [ ] **Step 1: Implement**

```ts
export function emojiToFaviconDataUrl(emoji: string, color = "#888"): string {
    const grapheme = splitGraphemes(emoji.trim())[0] ?? "";
    if (!grapheme) return "";
    const SIZE = 64;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return "";
    canvas.width = SIZE;
    canvas.height = SIZE;
    let fontSize = 56;
    context.font = `${fontSize}px system-ui, sans-serif`;
    const width = context.measureText(grapheme).width;
    if (width > SIZE - 4) {
        fontSize = Math.floor(fontSize * ((SIZE - 4) / width));
        context.font = `${fontSize}px system-ui, sans-serif`;
    }
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = color;
    context.fillText(grapheme, SIZE / 2, SIZE / 2 + fontSize * 0.06);
    return canvas.toDataURL("image/png");
}
```

(jsdom has no canvas — this stays manually verified.)

- [ ] **Step 2: Manual verification** — on a HiDPI display compare before/after for 🔥, 👨‍👩‍👧, 🇪🇸, ✅, and a monochrome glyph (✕ — confirm `color` still applies, light and dark). No clipping, noticeably sharper.
- [ ] **Step 3: Commit** — `feat: render favicon at 64px with shrink-to-fit`

---

### Task 9: Manifest hygiene + popup title

**Files:**
- Modify: `manifest.json`, `webpack.config.js`

**Steps:**

- [ ] **Step 1: Remove the `web_accessible_resources` block** — `_favicon/*` exposure to `extension_ids: ["*"]` is only needed for *content scripts*; nothing uses it. **Keep** the `favicon` permission — Task 11 uses the `_favicon` API from the popup (an extension page, which needs only the permission).
- [ ] **Step 2: Popup title** — in `webpack.config.js` `getHtmlPlugins`, set `title: "Tab Customizer"` (currently "React extension").
- [ ] **Step 3: Verify** — rebuild, reload unpacked: popup works, background applies favicons, no manifest warnings on `chrome://extensions`.
- [ ] **Step 4: Commit** — `chore: drop unused web_accessible_resources, fix popup title`

---

### Task 10: Manage view — list and clear saved customizations

With page/site records outliving tabs (Task 3), users need visibility and control: which pages/sites are saved, and per-item removal. This also answers "how do I get rid of one I forgot about" without nuking everything.

**Files:**
- Create: `src/CustomizationList.tsx`
- Modify: `src/App.tsx` (collapsible "Saved customizations" section), `src/App.css`, `src/lib/types.ts` (new message), `src/background.ts` (handle it)

**Interfaces:**
- Consumes: `getAllCustomizations()` (Task 3 — persistent tiers only; transient tab records aren't listed).
- Produces: new `ExtensionMessage` variant `{ type: "forget"; url?: string; origin?: string }` — background clears the matching `url:`/`site:` record, finds any open tabs on that url/origin, injects `restoreTabProperties`, reloads the ones where it returns `true`.

**Steps:**

- [ ] **Step 1: Message + background handler** — add the `forget` variant to `ExtensionMessage`; in the `onMessage` switch, clear the record(s), then `chrome.tabs.query({})`, filter tabs by normalized-url match (url records) or origin match (site records), restore + conditional reload as in Task 4. Async response pattern (`return true`).
- [ ] **Step 2: `CustomizationList` component** — on mount, `getAllCustomizations()`; render rows: emoji, title, and hostname (site rows tagged "whole site", url rows tagged "page"), each with a ✕ that sends `forget` and removes the row optimistically. Empty state: render nothing (section header hidden).
- [ ] **Step 3: Mount in App** — under the existing buttons, a `<details>`-style collapsed section "Saved customizations (N)". Fire the `manage_forget_clicked` event (no url payload — see Task 13).
- [ ] **Step 4: Manual verification** — save 2 pages + 1 site; list shows 3 rows with correct labels; forgetting the site row reloads its open tab back to the original favicon; reopening the popup shows 2 rows. A default (tab-scoped) customization does NOT appear in the list.
- [ ] **Step 5: Commit** — `feat: manage view listing saved pages/sites with per-item forget`

---

### Task 11: Show the tab's real favicon in the preview

The tab emulator shows a "🔥" placeholder when no emoji is chosen. Showing the page's actual favicon makes the preview honest and the before/after obvious. This is what the `favicon` permission is for.

**Files:**
- Modify: `src/TabEmulator.tsx`, `src/App.tsx` (pass `pageUrl`), `src/App.css`

**Steps:**

- [ ] **Step 1: Favicon URL helper** (in `TabEmulator.tsx` or a small util)

```ts
function realFaviconUrl(pageUrl: string): string {
    const u = new URL(chrome.runtime.getURL("/_favicon/"));
    u.searchParams.set("pageUrl", pageUrl);
    u.searchParams.set("size", "32");
    return u.toString();
}
```

- [ ] **Step 2: Render** — when `emoji` is empty and `pageUrl` is http(s), absolutely position an `<img className="real-favicon">` behind the emoji input (input background transparent, placeholder hidden via CSS when the img is shown); clicking still focuses the input/opens the picker. Typing an emoji hides the img.
- [ ] **Step 3: Manual verification** — open popup on github.com: GitHub's favicon shows in the preview; pick 🔥: it replaces the favicon; clear the emoji: real favicon returns. On a no-favicon site: falls back to the placeholder (broken-img hidden via `onError`).
- [ ] **Step 4: Commit** — `feat: show the page's real favicon in the tab preview`

---

### Task 12: UI polish pass

Small, focused sweep — no redesign.

**Files:**
- Modify: `src/App.tsx`, `src/App.css`, `src/TabEmulator.tsx`

**Steps:**

- [ ] **Step 1: Copy consistency** — pick US English "Customize" everywhere (heading currently "Customise your tab 🎨"; store listing says "Customize"). Reword the unscriptable hint to say *why*: "Chrome doesn't allow extensions to modify this page (e.g. chrome:// pages and the Web Store)."
- [ ] **Step 2: Interaction** — Enter in the title/emoji inputs applies immediately (flush the debounce by calling `submit()` directly); visible focus ring on inputs and buttons (`:focus-visible` styles); native `title=` tooltip on ✕ already exists — remove the custom `.tooltiptext` span (duplicated affordance) and keep `aria-label`.
- [ ] **Step 3: Buttons** — give 🔀 a text label ("Surprise me") styled like `restoreAllBtn` so the two buttons read as one system; move "Restore all tabs" visually below as a subtler destructive-secondary action. Make the Task 3 scope control read as part of the same system (same radius/border/font tokens).
- [ ] **Step 4: Manual verification** — light + dark mode screenshots; keyboard-only walkthrough (tab order: emoji → title → reset → scope control → buttons; all reachable, focus visible).
- [ ] **Step 5: Commit** — `style: copy consistency, keyboard/focus polish, button hierarchy`

---

### Task 13: Privacy-safe, reliable analytics — drop the Amplitude SDK

Current problems: full tab URL sent on every popup open; `defaultTracking: true` (autocapture noise); events lost when the popup closes before the SDK flushes; and the SDK itself is a large slice of the 246KB popup bundle while we only need "count events". **Replace the SDK with a ~40-line client for Amplitude's HTTP V2 API** — same dashboard, no dependency, `keepalive` fetch survives popup close, and it would work from the service worker too if ever needed.

**Files:**
- Create: `src/lib/track.ts`
- Delete: `src/amplitude.ts`; remove `@amplitude/analytics-browser` from `package.json`
- Modify: `src/App.tsx` (all `amplitude.track` call sites)

**Interfaces:**
- Produces: `track(event: string, props?: Record<string, string | number | boolean>): void` — fire-and-forget, never throws, no-op without a build-time key. Consumed by `App.tsx` and Task 10's list component.

**Steps:**

- [ ] **Step 1: Implement `src/lib/track.ts`**

```ts
// Minimal Amplitude HTTP V2 client — replaces the browser SDK.
const ENDPOINT = "https://api2.amplitude.com/2/httpapi";
const key = process.env.AMPLITUDE_API_KEY;

async function deviceId(): Promise<string> {
    const res = await chrome.storage.local.get("deviceId");
    if (typeof res.deviceId === "string") return res.deviceId;
    const id = crypto.randomUUID();
    await chrome.storage.local.set({ deviceId: id });
    return id;
}

export function track(
    event: string,
    props?: Record<string, string | number | boolean>
): void {
    if (!key) return;
    void (async () => {
        try {
            await fetch(ENDPOINT, {
                method: "POST",
                keepalive: true, // survives popup close
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    api_key: key,
                    events: [
                        {
                            device_id: await deviceId(),
                            event_type: event,
                            event_properties: props,
                            app_version: chrome.runtime.getManifest().version,
                            time: Date.now(),
                        },
                    ],
                }),
            });
        } catch {
            /* analytics must never break the popup */
        }
    })();
}
```

(The `deviceId` storage key is untouched by Task 3's `clearAllCustomizations`/`clearStaleTabRecords`. Webpack's `DefinePlugin` keeps injecting `AMPLITUDE_API_KEY`.)

- [ ] **Step 2: Event taxonomy — no URLs, no hostnames, no content (owner decision).** Replace existing calls:
  - `popup_opened` `{ hasExisting: boolean, scope: Scope, scriptable: boolean }` (drop the `url` payload — this is the privacy fix)
  - `customization_applied` `{ hasEmoji, hasTitle, scope }` (new — fire inside `submit` on real writes only, which Task 7's dirty guard guarantees)
  - `tab_reset`, `restore_all`, `emoji_picker_opened`, `emoji_selected` (drop the `emoji` payload — it's content), `random_clicked`, `manage_forget_clicked`
- [ ] **Step 3: Remove the SDK** — `npm rm @amplitude/analytics-browser`, delete `src/amplitude.ts`. Grep check: `grep -rn "amplitude" src/` → only `track.ts` comments remain; `grep -rn "track(" src/` → no payload contains `url`, `tab.url`, emoji content, or titles.
- [ ] **Step 4: Manual verification** — build with a real key; open popup/apply/reset; events arrive in Amplitude with the version property; close the popup immediately after an action → event still arrives (`keepalive`). Note the new `dist` bundle size in the commit message (expect a large drop from 246KB).
- [ ] **Step 5: Commit** — `feat: replace Amplitude SDK with minimal HTTP client; stop sending URLs`

---

### Task 14: Self-contained `dist/` package + repo housekeeping

Make `dist/` THE unpacked extension (loadable and zippable as-is), instead of loading the repo root (which drags `node_modules/`, `.idea/`, screenshots into the "extension" and makes store zips error-prone).

**Files:**
- Modify: `manifest.json` (paths become dist-relative: `"index.html"`, `"background.js"`, `"icon.png"`), `webpack.config.js` (output to `dist/`, copy manifest + `public/icon.png` into `dist/`), `package.json` (`package` script), `CLAUDE.md` + `README.md` (load instructions now say "load `dist/`"), `.gitignore`
- Delete from git: `.DS_Store`

**Steps:**

- [ ] **Step 1: Webpack output to `dist/` root** — `output.path: path.join(__dirname, "dist")`; entries emit `dist/index.js` + `dist/background.js`; HTMLPlugin emits `dist/index.html`; CopyPlugin patterns: `{ from: "manifest.json", to: "manifest.json" }`, `{ from: "public/icon.png", to: "icon.png" }`.
- [ ] **Step 2: Manifest paths** — `"default_popup": "index.html"`, `"service_worker": "background.js"`, icons → `"icon.png"` (all three sizes; Chrome scales). Root `manifest.json` stays the single source of truth.
- [ ] **Step 3: Package script** — `"package": "npm run build && cd dist && zip -r ../tab-customizer-v$npm_package_version.zip ."` — zip contains manifest at its root.
- [ ] **Step 4: Housekeeping** — `git rm --cached .DS_Store`; ensure `.gitignore` covers `.DS_Store`, `.idea/`, `dist/`, `*.zip`. Align `package.json` version with `manifest.json` (both 1.6.0 today; Task 15 bumps together).
- [ ] **Step 5: Verify** — remove the old unpacked extension, load `dist/` unpacked: popup, background re-apply, icons all work. `npm run package` → unzip listing shows `manifest.json` at zip root and no source files.
- [ ] **Step 6: Update CLAUDE.md/README build+load instructions. Commit** — `build: dist/ is a self-contained extension package; add zip script`

---

### Task 15: Release 1.7.0

**Files:**
- Modify: `manifest.json` + `package.json` (version `1.7.0`), `README.md` (feature list)

**Steps:**

- [ ] **Step 1: Full manual verification matrix** (from CLAUDE.md, extended):
  - Normal-favicon site (github.com): set emoji+title → applies → Reset → original returns after reload, no stuck emoji.
  - No-favicon site: same flow (cache-buster path).
  - SPA (YouTube): customization survives in-app navigation and title rewrites (Task 5).
  - **Scopes** (Task 3): default scope dies with the tab; "This page" survives a full Chrome quit + reopen; "This whole site" applies to new same-origin tabs (review #3 scenario).
  - Restore all: with a site-applied tab open → everything reverts, no numeric/`url:`/`site:` keys left (Task 4).
  - Manage view: rows correct, per-item forget works, tab-scoped items not listed (Task 10).
  - Legacy records: seed a numeric-keyed `perSite: true` record via SW console → reads back as scope "site" and still applies.
  - Dark mode, keyboard-only, emoji picker loads.
- [ ] **Step 2: Bump versions, `npm run package`.**
- [ ] **Step 3: Merge to `main`** — open a PR from this branch (or fast-forward if solo), CI green.
- [ ] **Step 4: Store submission** — upload zip; update listing copy to mention: persistence scopes (tab/page/site — page & site survive restarts), "Restore all tabs" safety net, stuck-favicon help. Justify `host_permissions` (<all_urls>) in the review notes: required to re-apply saved customizations on navigation without user gesture; `favicon` permission: renders the page's real favicon in the popup preview.
- [ ] **Step 5: Reply to the three reviews** (drafts — adjust tone as you like):
  - *Stuck favicon*: acknowledge, explain the root cause was fixed in 1.7.0 (the extension no longer touches the page's own favicon links), and that "Restore all tabs" + the help page cover recovery; clearing "Cached images and files" removes any already-stuck icon — no profile recreation needed.
  - *Doesn't save after restart*: in 1.7.0, set "Remember: this page" (or "this whole site") and the customization is saved and re-applies automatically after a restart.
  - *Per-domain request*: shipped — "Remember: this whole site" option.
- [ ] **Step 6: Commit + tag** — `release: 1.7.0`, `git tag v1.7.0`.

---

## Deliberately not doing (noted so it's a decision, not an oversight)

- **Making restart persistence the default** — owner decision (2026-08-02): default stays tab-scoped; page/site persistence is opt-in via the scope control.
- **TypeScript 6/7 upgrade** — TS 7 is the native (Go) compiler; `ts-loader` and `typescript-eslint` don't support it yet. Revisit once the webpack/eslint ecosystem catches up.
- **Build-tool migration (Vite + CRXJS, WXT, rspack)** — webpack works and was just modernized; CRXJS has had maintainer churn; the build is small enough that speed isn't a pain. Not worth the churn now — reconsider only if the extension grows content scripts / multiple pages.
- **React → Preact swap** — would cut ~30KB but frimousse compatibility via `preact/compat` is untested; Task 13's SDK removal is a bigger, risk-free win.
- **Custom image upload for favicons** — meaningful scope (file handling, storage size); revisit if reviews ask.
- **Options page / keyboard shortcut** — low value for a popup-first tool.
- **Narrowing `host_permissions` to `activeTab`** — would break automatic re-apply on navigation (the core feature); documented for store review instead.
- **Automated E2E (Puppeteer + loaded extension)** — high setup cost; manual matrix + unit tests give enough confidence at this size.
