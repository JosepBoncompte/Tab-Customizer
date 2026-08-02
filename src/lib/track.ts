// Minimal Amplitude HTTP V2 client — replaces the browser SDK. No autocapture,
// no bundled dependency; `keepalive` lets the request survive the popup closing.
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
            // analytics must never break the popup
        }
    })();
}
