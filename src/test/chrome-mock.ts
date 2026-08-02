// Minimal chrome-mock tab shape: only what background.ts's forget sweep reads.
interface MockTab {
    id: number;
    url: string;
}

export interface ChromeMock {
    storage: Record<string, unknown>;
    // Tabs chrome.tabs.query({}) resolves with — push into this array to
    // simulate open tabs.
    tabs: MockTab[];
    // tabId of every chrome.tabs.reload() call, in order.
    reloadedTabIds: number[];
    // Storage keys present at the moment each chrome.tabs.reload() call was
    // made, in order — lets a test assert clear-before-reload ordering.
    reloadSnapshots: string[][];
    // Per-tabId scripting.executeScript outcome: `true`/`false` becomes the
    // injected function's return value (was/wasn't our favicon link found);
    // `"throw"` simulates an unscriptable tab (CSP, discarded).
    executeScriptBehavior: Record<number, boolean | "throw">;
}

export function installChromeMock(): ChromeMock {
    const data: Record<string, unknown> = {};
    const tabs: MockTab[] = [];
    const reloadedTabIds: number[] = [];
    const reloadSnapshots: string[][] = [];
    const executeScriptBehavior: Record<number, boolean | "throw"> = {};

    const local = {
        // Supports both the callback form (storage.ts's array-of-keys calls)
        // and the promise form with a bare key string (track.ts's deviceId).
        get(
            keys: string | string[] | null,
            cb?: (res: Record<string, unknown>) => void
        ): void | Promise<Record<string, unknown>> {
            const list = keys === null ? null : ([] as string[]).concat(keys);
            const res: Record<string, unknown> = {};
            if (list === null) {
                Object.assign(res, data);
            } else {
                for (const k of list) if (k in data) res[k] = data[k];
            }
            if (cb) {
                cb(res);
                return undefined;
            }
            return Promise.resolve(res);
        },
        set(
            items: Record<string, unknown>,
            cb?: () => void
        ): void | Promise<void> {
            Object.assign(data, items);
            if (cb) {
                cb();
                return undefined;
            }
            return Promise.resolve();
        },
        remove(keys: string[], cb: () => void) {
            for (const k of keys) delete data[k];
            cb();
        },
    };
    // No-op listener stubs so modules that register chrome.* listeners at
    // module scope (e.g. background.ts) can be imported under test.
    const noop = () => {};
    (globalThis as Record<string, unknown>).chrome = {
        storage: { local },
        runtime: {
            lastError: undefined,
            onMessage: { addListener: noop },
            onInstalled: { addListener: noop },
            onStartup: { addListener: noop },
            setUninstallURL: noop,
            getURL: (path: string) =>
                `chrome-extension://test-extension-id${path}`,
            getManifest: () => ({ version: "test-version" }),
        },
        tabs: {
            onUpdated: { addListener: noop },
            onRemoved: { addListener: noop },
            // Supports both the callback form (App.tsx's popup query) and the
            // promise form (background.ts's sweeps).
            query: (
                _queryInfo: unknown,
                callback?: (result: MockTab[]) => void
            ) => {
                if (callback) {
                    callback(tabs);
                    return undefined;
                }
                return Promise.resolve(tabs);
            },
            // Supports reload(id), reload(id, cb), and reload(id, props, cb).
            reload: (tabId: number, arg2?: unknown, arg3?: unknown) => {
                reloadedTabIds.push(tabId);
                reloadSnapshots.push(Object.keys(data));
                const cb =
                    typeof arg2 === "function"
                        ? (arg2 as () => void)
                        : typeof arg3 === "function"
                          ? (arg3 as () => void)
                          : undefined;
                if (cb) {
                    cb();
                    return undefined;
                }
                return Promise.resolve();
            },
        },
        scripting: {
            executeScript: (
                details: { target: { tabId: number } },
                callback?: (results: Array<{ result?: unknown }>) => void
            ) => {
                const tabId = details.target.tabId;
                const behavior = executeScriptBehavior[tabId];
                if (behavior === "throw") {
                    const err = new Error(`executeScript failed for ${tabId}`);
                    if (callback) throw err;
                    return Promise.reject(err);
                }
                const results = [{ result: behavior }];
                if (callback) {
                    callback(results);
                    return undefined;
                }
                return Promise.resolve(results);
            },
        },
    };
    return {
        storage: data,
        tabs,
        reloadedTabIds,
        reloadSnapshots,
        executeScriptBehavior,
    };
}
