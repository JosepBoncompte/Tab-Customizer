// URL-pattern matching for the "This page" scope. A pattern is a full URL
// where `*` matches any sequence of characters (including `/`). Both sides are
// compared with percent-encoding decoded, so `%20` and a literal space match
// the same URL.

/** Decode percent-encoded UTF-8 runs; leave malformed runs untouched. */
export function decodeUrlEncoding(value: string): string {
    return value.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
        try {
            return decodeURIComponent(run);
        } catch {
            return run;
        }
    });
}

/**
 * Canonical form stored as a `url:` key / shown in the popup. Parses as a URL
 * when possible (so scheme/host casing and spaces normalize like page URLs),
 * and strips the fragment; unparseable input is kept trimmed.
 */
export function normalizeUrlPattern(pattern: string): string | null {
    const trimmed = pattern.trim();
    if (!trimmed) return null;
    const withoutHash = stripHash(trimmed);
    try {
        const parsed = new URL(withoutHash);
        return `${parsed.origin}${parsed.pathname}${parsed.search}`;
    } catch {
        return withoutHash;
    }
}

function stripHash(value: string): string {
    const hash = value.indexOf("#");
    return hash === -1 ? value : value.slice(0, hash);
}

function canonicalForMatch(value: string): string {
    const withoutHash = stripHash(value.trim());
    try {
        const parsed = new URL(withoutHash);
        return decodeUrlEncoding(
            `${parsed.origin}${parsed.pathname}${parsed.search}`
        );
    } catch {
        return decodeUrlEncoding(withoutHash);
    }
}

function patternToRegExp(pattern: string): RegExp {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const source = escaped.replace(/\\\*/g, "[\\s\\S]*");
    return new RegExp(`^${source}$`);
}

/** Whether a page URL matches a wildcard URL pattern (encoding-insensitive). */
export function urlMatchesPattern(url: string, pattern: string): boolean {
    if (!url.trim() || !pattern.trim()) return false;
    let normalizedUrl: string;
    try {
        const parsed = new URL(url.trim());
        normalizedUrl = decodeUrlEncoding(
            `${parsed.origin}${parsed.pathname}${parsed.search}`
        );
    } catch {
        return false;
    }
    return patternToRegExp(canonicalForMatch(pattern)).test(normalizedUrl);
}
