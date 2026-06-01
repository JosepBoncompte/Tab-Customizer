// Promise-based, error-handled wrappers around chrome.storage.local.
// Tab customizations are keyed by numeric tab id; per-site ones by
// `site:<origin>`.

import { SITE_KEY_PREFIX, SiteCustomization, TabCustomization } from "./types";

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

export function getCustomization(
    tabId: number
): Promise<TabCustomization | undefined> {
    return new Promise((resolve) => {
        chrome.storage.local.get([String(tabId)], (res) => {
            if (chrome.runtime.lastError) {
                resolve(undefined);
                return;
            }
            resolve(res[tabId] as TabCustomization | undefined);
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

/** All tab customizations (excludes per-site `site:` entries). */
export function getAllTabCustomizations(): Promise<
    Array<{ tabId: number; value: TabCustomization }>
> {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError || !all) {
                resolve([]);
                return;
            }
            const result: Array<{ tabId: number; value: TabCustomization }> =
                [];
            for (const key of Object.keys(all)) {
                const tabId = Number(key);
                if (Number.isInteger(tabId)) {
                    result.push({ tabId, value: all[key] as TabCustomization });
                }
            }
            resolve(result);
        });
    });
}

export function getSiteCustomization(
    url: string
): Promise<SiteCustomization | undefined> {
    const origin = originOf(url);
    if (!origin) return Promise.resolve(undefined);
    return new Promise((resolve) => {
        chrome.storage.local.get([originKey(origin)], (res) => {
            if (chrome.runtime.lastError) {
                resolve(undefined);
                return;
            }
            resolve(res[originKey(origin)] as SiteCustomization | undefined);
        });
    });
}

export function setSiteCustomization(
    url: string,
    value: SiteCustomization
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

/** Remove every per-site (`site:`) entry — used by "Restore all tabs". */
export function clearAllSiteCustomizations(): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError || !all) {
                resolve();
                return;
            }
            const siteKeys = Object.keys(all).filter((k) =>
                k.startsWith(SITE_KEY_PREFIX)
            );
            if (siteKeys.length === 0) {
                resolve();
                return;
            }
            chrome.storage.local.remove(siteKeys, () => {
                void chrome.runtime.lastError;
                resolve();
            });
        });
    });
}
