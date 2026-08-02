import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installChromeMock } from "../../test/chrome-mock";

const ENDPOINT = "https://api2.amplitude.com/2/httpapi";

// track.ts reads process.env.AMPLITUDE_API_KEY at module load time (webpack's
// DefinePlugin inlines it in the real build) — reimport fresh per test so
// each one controls whether the key is present.
async function importTrack() {
    vi.resetModules();
    const mod = await import("../track");
    return mod.track;
}

type FetchCall = [string, RequestInit];

function postedBody(fetchMock: ReturnType<typeof vi.fn>, call = 0) {
    const [, init] = fetchMock.mock.calls[call] as FetchCall;
    return JSON.parse(init.body as string);
}

describe("track", () => {
    let originalKey: string | undefined;
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        installChromeMock();
        originalKey = process.env.AMPLITUDE_API_KEY;
        fetchMock = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
        if (originalKey === undefined) {
            delete process.env.AMPLITUDE_API_KEY;
        } else {
            process.env.AMPLITUDE_API_KEY = originalKey;
        }
        vi.unstubAllGlobals();
    });

    it("no-ops when no build-time key is set", async () => {
        delete process.env.AMPLITUDE_API_KEY;
        const track = await importTrack();

        track("popup_opened", { hasExisting: false, scope: "tab" });
        await vi.waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
        // Give any stray microtask a chance to run before we conclude nothing fires.
        await new Promise((r) => setTimeout(r, 10));
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("posts an event with the expected body shape and only the given properties", async () => {
        process.env.AMPLITUDE_API_KEY = "test-key";
        const track = await importTrack();

        track("popup_opened", {
            hasExisting: true,
            scope: "url",
            scriptable: true,
        });
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

        const [url, init] = fetchMock.mock.calls[0] as FetchCall;
        expect(url).toBe(ENDPOINT);
        expect(init.method).toBe("POST");
        expect(init.keepalive).toBe(true);
        expect(init.headers).toEqual({ "Content-Type": "application/json" });

        const body = postedBody(fetchMock);
        expect(body.api_key).toBe("test-key");
        expect(body.events).toHaveLength(1);
        const event = body.events[0];
        expect(event.event_type).toBe("popup_opened");
        expect(typeof event.device_id).toBe("string");
        expect(event.app_version).toBe("test-version");
        expect(typeof event.time).toBe("number");
        // Exact allowed keys only — no url/hostname/emoji/title can sneak in.
        expect(Object.keys(event.event_properties).sort()).toEqual(
            ["hasExisting", "scope", "scriptable"].sort()
        );
        expect(event.event_properties).toEqual({
            hasExisting: true,
            scope: "url",
            scriptable: true,
        });
    });

    it("generates a deviceId once and reuses it on later calls", async () => {
        process.env.AMPLITUDE_API_KEY = "test-key";
        const track = await importTrack();

        track("tab_reset");
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        const firstId = postedBody(fetchMock, 0).events[0].device_id;
        expect(typeof firstId).toBe("string");
        expect(firstId.length).toBeGreaterThan(0);

        const stored = await chrome.storage.local.get("deviceId");
        expect(stored.deviceId).toBe(firstId);

        track("restore_all");
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        const secondId = postedBody(fetchMock, 1).events[0].device_id;
        expect(secondId).toBe(firstId);
    });

    it("swallows a rejected fetch instead of throwing", async () => {
        process.env.AMPLITUDE_API_KEY = "test-key";
        fetchMock.mockRejectedValue(new Error("network down"));
        const track = await importTrack();

        expect(() => track("tab_reset")).not.toThrow();
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    });
});
