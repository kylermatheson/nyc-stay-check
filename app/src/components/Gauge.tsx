// Spec P0-3: a horizontal bar showing where the area sits among all NYC areas.
// 0 to 100 by percentile rank, one segment per tier with widths from the
// meta.json cutoffs, a marker at area_pct, and only the marker's tier labeled.
import { tierColor, useScheme } from "../lib/colors";
import { gaugeLabel, tierLabel } from "../lib/format";
import type { Hex, Meta } from "../lib/types";

export function gaugeSegments(breaks: number[]): { tier: number; from: number; to: number }[] {
  const edges = [0, ...breaks, 100];
  return edges.slice(0, -1).map((from, i) => ({ tier: i + 1, from, to: edges[i + 1] }));
}

export function Gauge({ meta, hex }: { meta: Meta; hex: Hex }) {
  const scheme = useScheme();
  const pos = Math.min(100, Math.max(0, hex.area_pct));
  // Shift the marker and its label by the same share of their own width, so
  // they sit flush with the left edge at 0 and the right edge at 100.
  const place = { left: `${pos}%`, transform: `translateX(-${pos}%)` };
  return (
    <div className="gauge" role="img" aria-label={gaugeLabel(meta, hex)}>
      <div className="gauge-ends" aria-hidden="true">
        <span>Fewer calls</span>
        <span>More calls</span>
      </div>
      <div className="gauge-bar" aria-hidden="true">
        {gaugeSegments(meta.tiers.breaks_pct).map((s) => (
          <span
            key={s.tier}
            className="gauge-seg"
            data-tier={s.tier}
            style={{ width: `${s.to - s.from}%`, background: tierColor(s.tier, scheme) }}
          />
        ))}
        <span className="gauge-marker" style={place} />
      </div>
      <div className="gauge-tier" aria-hidden="true">
        <span style={place}>{tierLabel(meta, hex.area_tier).replace(" reported activity", "")}</span>
      </div>
    </div>
  );
}
