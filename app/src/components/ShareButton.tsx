// One Share button for a single result or a whole comparison. Phones get the
// system share sheet; elsewhere the link is copied. If neither works, the link
// shows in a field the visitor can copy by hand.
import { useEffect, useState } from "react";
import { shareUrl, type SharePoint } from "../lib/share";

type Outcome = "idle" | "copied" | "shared" | "manual";

export function ShareButton({ points, onAnnounce }: { points: SharePoint[]; onAnnounce: (text: string) => void }) {
  const [outcome, setOutcome] = useState<Outcome>("idle");
  const [url, setUrl] = useState("");
  const key = points.map((p) => `${p.lat},${p.lng}`).join(";");

  // A different set of points makes any earlier link stale.
  useEffect(() => setOutcome("idle"), [key]);
  useEffect(() => {
    if (outcome !== "copied" && outcome !== "shared") return;
    const t = setTimeout(() => setOutcome("idle"), 2500);
    return () => clearTimeout(t);
  }, [outcome]);

  async function onShare() {
    const link = shareUrl(window.location.origin, window.location.pathname, points);
    setUrl(link);
    const what = points.length > 1 ? `these ${points.length} locations` : "this location";
    const touch = window.matchMedia?.("(pointer: coarse)").matches;
    if (touch && navigator.share) {
      try {
        await navigator.share({ title: "NYC Stay Check", text: `Compare ${what} on NYC Stay Check`, url: link });
        setOutcome("shared");
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // the visitor closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setOutcome("copied");
      onAnnounce(`Link to ${what} copied.`);
    } catch {
      setOutcome("manual");
      onAnnounce("Couldn't copy the link. It's shown below to copy by hand.");
    }
  }

  return (
    <>
      <button type="button" className="share-btn" onClick={onShare} disabled={points.length === 0}>
        {outcome === "copied" ? "Link copied" : outcome === "shared" ? "Shared" : "Share"}
      </button>
      {outcome === "manual" && (
        <label className="share-manual">
          <span>Copy this link:</span>
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} autoFocus />
        </label>
      )}
    </>
  );
}
