// Promise-based, error-handled wrappers around chrome.storage.local.
// Three tiers, looked up tab -> url -> site (see background.ts's
// lookupCustomization): tab customizations are keyed by numeric tab id
// (transient, cleared on close / browser restart); page customizations by
// `url:<normalized-url>`; site customizations by `site:<origin>` — the
// latter two are the opt-in, restart-persistent tiers.

import {
    SavedCustomization,
    Scope,
    SITE_KEY_PREFIX,
    TabCustomization,
    URL_KEY_PREFIX,
} from "./types";
import { normalizeUrlPattern, urlMatchesPattern } from "./urlPattern";

function originKey(origin: string): string {
    return `${SITE_KEY_PREFIX}${origin}`;
}

function originOf(url: string): string | null {
    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
}

/** origin+path+query, no hash; null for unparseable urls. */
export function normalizeUrl(url: string): string | null {
    try {
        const parsed = new URL(url);
        return `${parsed.origin}${parsed.pathname}${parsed.search}`;
    } catch {
        return null;
    }
}

function exactUrlKey(url: string): string | null {
    const normalized = normalizeUrl(url);
    return normalized === null ? null : `${URL_KEY_PREFIX}${normalized}`;
}

function urlPatternKey(pattern: string): string | null {
    const normalized = normalizeUrlPattern(pattern);
    return normalized === null ? null : `${URL_KEY_PREFIX}${normalized}`;
}

// On-disk shapes older than this branch: pre-Scope records carried
// `perSite: boolean` instead of `scope`; the real 1.4.0 shape predates all of
// emojiText/customTitle/customFaviconDataUrl/url as named here (it wrote
// {name, icon, emoji, emojiText}). Every field below may be genuinely absent,
// hence all-optional — normalize at read time rather than migrating on disk.
type StoredTabCustomization = {
    scope?: Scope;
    perSite?: boolean;
    emojiText?: string;
    customTitle?: string;
    customFaviconDataUrl?: string;
    url?: string;
    urlPattern?: string;
};

function normalizeTabCustomization(
    stored: StoredTabCustomization
): TabCustomization {
    const scope: Scope = stored.scope ?? (stored.perSite ? "site" : "tab");
    return {
        emojiText: stored.emojiText ?? "",
        customTitle: stored.customTitle ?? "",
        customFaviconDataUrl: stored.customFaviconDataUrl ?? "",
        url: stored.url ?? "",
        scope,
        ...(typeof stored.urlPattern === "string"
            ? { urlPattern: stored.urlPattern }
            : {}),
    };
}

export function getCustomization(
    tabId: number
): Promise<TabCustomization | undefined> {
    return new Promise((resolve) => {
        chrome.storage.local.get([String(tabId)], (res) => {
            if (chrome.runtime.lastError) {
                resolve(undefined);
                return;
            }
            const stored = res[tabId] as StoredTabCustomization | undefined;
            resolve(stored ? normalizeTabCustomization(stored) : undefined);
        });
    });
}

export function setCustomization(
    tabId: number,
    value: TabCustomization
): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.local.set({ [tabId]: value }, () => {
            void chrome.runtime.lastError;
            resolve();
        });
    });
}

export function clearCustomization(tabId: number): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.local.remove([String(tabId)], () => {
            void chrome.runtime.lastError;
            resolve();
        });
    });
}

export interface UrlCustomizationMatch {
    /** The stored URL or wildcard pattern this record was saved under. */
    pattern: string;
    value: SavedCustomization;
}

/**
 * Find the URL-scoped record for a page: an exact normalized-url record wins,
 * otherwise the most specific matching wildcard pattern (most literal
 * characters; ties broken deterministically by key).
 */
export function findUrlCustomization(
    url: string
): Promise<UrlCustomizationMatch | undefined> {
    const exactKey = exactUrlKey(url);
    if (exactKey === null) return Promise.resolve(undefined);
    const exactPattern = exactKey.slice(URL_KEY_PREFIX.length);
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError || !all) {
                resolve(undefined);
                return;
            }
            if (all[exactKey] !== undefined) {
                resolve({
                    pattern: exactPattern,
                    value: all[exactKey] as SavedCustomization,
                });
                return;
            }
            let bestPattern: string | undefined;
            let bestValue: SavedCustomization | undefined;
            let bestScore = -1;
            for (const key of Object.keys(all)) {
                if (!key.startsWith(URL_KEY_PREFIX)) continue;
                const pattern = key.slice(URL_KEY_PREFIX.length);
                if (pattern === exactPattern) continue;
                if (!urlMatchesPattern(url, pattern)) continue;
                const score = pattern.replace(/\*/g, "").length;
                if (
                    score > bestScore ||
                    (score === bestScore &&
                        (bestPattern === undefined || pattern < bestPattern))
                ) {
                    bestPattern = pattern;
                    bestValue = all[key] as SavedCustomization;
                    bestScore = score;
                }
            }
            resolve(
                bestPattern !== undefined && bestValue !== undefined
                    ? { pattern: bestPattern, value: bestValue }
                    : undefined
            );
        });
    });
}

export async function getUrlCustomization(
    url: string
): Promise<SavedCustomization | undefined> {
    return (await findUrlCustomization(url))?.value;
}

export function setUrlCustomization(
    urlOrPattern: string,
    value: SavedCustomization
): Promise<void> {
    const key = urlPatternKey(urlOrPattern);
    if (key === null) return Promise.resolve();
    return new Promise((resolve) => {
        chrome.storage.local.set({ [key]: value }, () => {
            void chrome.runtime.lastError;
            resolve();
        });
    });
}

export function clearUrlCustomization(urlOrPattern: string): Promise<void> {
    const key = urlPatternKey(urlOrPattern);
    if (key === null) return Promise.resolve();
    return new Promise((resolve) => {
        chrome.storage.local.remove([key], () => {
            void chrome.runtime.lastError;
            resolve();
        });
    });
}

export function getSiteCustomization(
    url: string
): Promise<SavedCustomization | undefined> {
    const origin = originOf(url);
    if (!origin) return Promise.resolve(undefined);
    return new Promise((resolve) => {
        chrome.storage.local.get([originKey(origin)], (res) => {
            if (chrome.runtime.lastError) {
                resolve(undefined);
                return;
            }
            resolve(res[originKey(origin)] as SavedCustomization | undefined);
        });
    });
}

export function setSiteCustomization(
    url: string,
    value: SavedCustomization
): Promise<void> {
    const origin = originOf(url);
    if (!origin) return Promise.resolve();
    return new Promise((resolve) => {
        chrome.storage.local.set({ [originKey(origin)]: value }, () => {
            void chrome.runtime.lastError;
            resolve();
        });
    });
}

export function clearSiteCustomization(url: string): Promise<void> {
    const origin = originOf(url);
    if (!origin) return Promise.resolve();
    return new Promise((resolve) => {
        chrome.storage.local.remove([originKey(origin)], () => {
            void chrome.runtime.lastError;
            resolve();
        });
    });
}

/** Both restart-persistent tiers (tab records are transient and excluded). */
export function getAllCustomizations(): Promise<{
    urls: Array<{ url: string; value: SavedCustomization }>;
    sites: Array<{ origin: string; value: SavedCustomization }>;
}> {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError || !all) {
                resolve({ urls: [], sites: [] });
                return;
            }
            const urls: Array<{ url: string; value: SavedCustomization }> = [];
            const sites: Array<{ origin: string; value: SavedCustomization }> =
                [];
            for (const key of Object.keys(all)) {
                if (key.startsWith(URL_KEY_PREFIX)) {
                    urls.push({
                        url: key.slice(URL_KEY_PREFIX.length),
                        value: all[key] as SavedCustomization,
                    });
                } else if (key.startsWith(SITE_KEY_PREFIX)) {
                    sites.push({
                        origin: key.slice(SITE_KEY_PREFIX.length),
                        value: all[key] as SavedCustomization,
                    });
                }
            }
            resolve({ urls, sites });
        });
    });
}

/** Removes every numeric, `url:` and `site:` key (leaves anything else, e.g. `deviceId`). */
export function clearAllCustomizations(): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError || !all) {
                resolve();
                return;
            }
            const keys = Object.keys(all).filter(
                (k) =>
                    Number.isInteger(Number(k)) ||
                    k.startsWith(URL_KEY_PREFIX) ||
                    k.startsWith(SITE_KEY_PREFIX)
            );
            if (keys.length === 0) {
                resolve();
                return;
            }
            chrome.storage.local.remove(keys, () => {
                void chrome.runtime.lastError;
                resolve();
            });
        });
    });
}

/** Removes all numeric (tab-keyed) records — previous session's tab ids are meaningless. */
export function clearStaleTabRecords(): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError || !all) {
                resolve();
                return;
            }
            const keys = Object.keys(all).filter((k) =>
                Number.isInteger(Number(k))
            );
            if (keys.length === 0) {
                resolve();
                return;
            }
            chrome.storage.local.remove(keys, () => {
                void chrome.runtime.lastError;
                resolve();
            });
        });
    });
}
