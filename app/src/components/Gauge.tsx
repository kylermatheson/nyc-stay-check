// Spec P0-3: a horizontal bar showing where the area sits among all areas in its city.
// 0 to 100 by percentile rank, one segment per tier with widths from the
// meta.json cutoffs, a marker at area_pct, and only the marker's tier labeled.
import { tierColor, useScheme } from "../lib/colors";
import { gaugeLabel, tierLabel } from "../lib/format";
import { byLetter, compareGaugeLabel, stackLevels, type Compared } from "../lib/compare";
import type { City } from "../lib/cities";
import type { Hex, Meta } from "../lib/types";

export function gaugeSegments(breaks: number[]): { tier: number; from: number; to: number }[] {
  const edges = [0, ...breaks, 100];
  return edges.slice(0, -1).map((from, i) => ({ tier: i + 1, from, to: edges[i + 1] }));
}

function Segments({ meta }: { meta: Meta }) {
  const scheme = useScheme();
  return (
    <>
      {gaugeSegments(meta.tiers.breaks_pct).map((s, i, all) => (
        <span
          key={s.tier}
          className={i === all.length - 1 ? "gauge-seg gauge-seg-last" : "gauge-seg"}
          data-tier={s.tier}
          style={{ width: `${s.to - s.from}%`, background: tierColor(s.tier, scheme) }}
        />
      ))}
    </>
  );
}

// Same edge-flush placement as the single marker: shift by a share of its own width.
const placeAt = (pct: number) => {
  const pos = Math.min(100, Math.max(0, pct));
  return { left: `${pos}%`, transform: `translateX(-${pos}%)` };
};

// Compare spec P0-2: one shared bar, one marker per location, its letter in a
// small circle above the bar. Markers within STACK_GAP points stack upward.
export function CompareGauge({ meta, list, city }: { meta: Meta; list: Compared[]; city: City }) {
  const levels = stackLevels(list.map((c) => ({ letter: c.letter, pct: c.lookup.hex.area_pct })));
  const rows = Math.max(1, ...[...levels.values()].map((l) => l + 1));
  return (
    <div className="gauge compare-gauge" role="img" aria-label={compareGaugeLabel(meta, list, city)}>
      <div className="gauge-ends" aria-hidden="true">
        <span>Fewer calls</span>
        <span>More calls</span>
      </div>
      <div className="compare-letters" aria-hidden="true" style={{ height: `${rows * 22}px` }}>
        {byLetter(list).map((c) => (
          <span
            key={c.letter}
            className="compare-letter"
            data-letter={c.letter}
            style={{ ...placeAt(c.lookup.hex.area_pct), bottom: `${levels.get(c.letter)! * 22}px` }}
          >
            {c.letter}
          </span>
        ))}
      </div>
      <div className="gauge-bar" aria-hidden="true">
        <Segments meta={meta} />
        {byLetter(list).map((c) => (
          <span key={c.letter} className="gauge-marker" style={placeAt(c.lookup.hex.area_pct)} />
        ))}
      </div>
    </div>
  );
}

export function Gauge({ meta, hex, city }: { meta: Meta; hex: Hex; city: City }) {
  // The marker and its label shift by the same share of their own width, so
  // they sit flush with the left edge at 0 and the right edge at 100.
  const place = placeAt(hex.area_pct);
  return (
    <div className="gauge" role="img" aria-label={gaugeLabel(meta, hex, city)}>
      <div className="gauge-ends" aria-hidden="true">
        <span>Fewer calls</span>
        <span>More calls</span>
      </div>
      <div className="gauge-bar" aria-hidden="true">
        <Segments meta={meta} />
        <span className="gauge-marker" style={place} />
      </div>
      <div className="gauge-tier" aria-hidden="true">
        <span style={place}>{tierLabel(meta, hex.area_tier).replace(" reported activity", "")}</span>
      </div>
    </div>
  );
}
