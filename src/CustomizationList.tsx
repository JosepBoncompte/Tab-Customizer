import { useEffect, useState } from "react";
import { ForgetTarget, hasSavedContent, hostnameFromKey } from "./lib/manage";
import { getAllCustomizations } from "./lib/storage";

interface Row {
    kind: "url" | "site";
    key: string;
    hostname: string;
    emoji: string;
    title: string;
}

type Props = {
    onForget: (target: ForgetTarget) => void;
};

// A collapsed list of every persisted (url:/site:) customization, with a
// per-row ✕ to forget it. Renders nothing — header included — when there's
// nothing saved, or once the last row has been forgotten.
export const CustomizationList = ({ onForget }: Props) => {
    const [rows, setRows] = useState<Row[] | null>(null);

    useEffect(() => {
        let cancelled = false;
        void getAllCustomizations().then(({ urls, sites }) => {
            if (cancelled) return;
            // Content-empty records (emoji picked but never saved with a
            // title/favicon) would render as a blank row — skip them.
            const siteRows: Row[] = sites
                .filter((s) => hasSavedContent(s.value))
                .map((s) => ({
                    kind: "site",
                    key: s.origin,
                    hostname: hostnameFromKey(s.origin),
                    emoji: s.value.emojiText,
                    title: s.value.customTitle,
                }));
            const urlRows: Row[] = urls
                .filter((u) => hasSavedContent(u.value))
                .map((u) => ({
                    kind: "url",
                    key: u.url,
                    hostname: hostnameFromKey(u.url),
                    emoji: u.value.emojiText,
                    title: u.value.customTitle,
                }));
            setRows([...siteRows, ...urlRows]);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const handleForget = (row: Row) => {
        // Optimistic: drop the row immediately rather than waiting on the
        // background's tab sweep + storage clear to round-trip.
        setRows((prev) =>
            prev
                ? prev.filter((r) => r.kind !== row.kind || r.key !== row.key)
                : prev
        );
        onForget(row.kind === "site" ? { origin: row.key } : { url: row.key });
    };

    if (!rows || rows.length === 0) return null;

    return (
        <details className="manageList">
            <summary>Saved customizations ({rows.length})</summary>
            <ul className="manageRows">
                {rows.map((row) => (
                    <li key={`${row.kind}:${row.key}`} className="manageRow">
                        <span className="manageEmoji">{row.emoji || "🔖"}</span>
                        <span className="manageInfo">
                            {row.title && (
                                <span className="manageTitle">{row.title}</span>
                            )}
                            <span className="manageMeta" title={row.key}>
                                {row.kind === "site"
                                    ? "whole site"
                                    : row.key.includes("*")
                                      ? "URL pattern"
                                      : "page"}{" "}
                                · {row.hostname}
                            </span>
                        </span>
                        <button
                            type="button"
                            className="manageForgetBtn"
                            onClick={() => handleForget(row)}
                            title="Forget this customization"
                            aria-label={`Forget customization for ${row.hostname}`}
                        >
                            ✕
                        </button>
                    </li>
                ))}
            </ul>
        </details>
    );
};
