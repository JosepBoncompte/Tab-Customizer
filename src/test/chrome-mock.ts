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
