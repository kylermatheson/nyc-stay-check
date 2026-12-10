// P0-6: every number on this page is read from meta.json; none is typed by hand.
import { formatDate, n, pct, tierLabel } from "../lib/format";
import type { City } from "../lib/cities";
import type { Meta } from "../lib/types";

// Describes the city currently open on the map; each city has its own source,
// filter and counts.
export function MethodPage({ meta, city }: { meta: Meta; city: City }) {
  const { counts, tiers, h3 } = meta;
  const b = tiers.breaks_pct;
  const neighbors = 3 * h3.k_ring * (h3.k_ring + 1); // hexes in the rings around one hex
  const fmt = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const byCat = Object.entries(counts.violent_calls_by_category).sort((x, y) => y[1] - x[1]);
  const start = formatDate(meta.date_range.start);
  const end = formatDate(meta.date_range.end);

  return (
    <article className="method">
      <p>
        <a href="#">← Back to the map</a>
      </p>
      <h1>How Stay Check Works: {city.name}</h1>
      <p className="lede">
        The app compares reported violent-call activity around a location with the rest of {city.name}. Each city is
        ranked only against itself, so results from different cities can't be compared. It describes
        police calls, not confirmed crimes, and it is not a measure of personal risk.
      </p>

      <h2>Data Source</h2>
      <p>
        <a href={meta.source.url} target="_blank" rel="noreferrer">
          {meta.source.name}
        </a>{" "}
        from {meta.source.publisher} (dataset <code>{meta.source.dataset_id}</code>), downloaded{" "}
        {formatDate(meta.source.downloaded_at.slice(0, 10))}.
      </p>
      <dl className="facts">
        <dt>Date range</dt>
        <dd>
          {start} to {end}
        </dd>
        <dt>All calls for service in that range</dt>
        <dd>{n(counts.citywide_total_calls)}</dd>
        <dt>Violent calls downloaded</dt>
        <dd>{n(counts.violent_calls_downloaded)}</dd>
        <dt>Dropped: no coordinates</dt>
        <dd>{n(counts.violent_calls_missing_coords)}</dd>
        <dt>Dropped: outside {city.short} land</dt>
        <dd>{n(counts.violent_calls_outside_nyc)}</dd>
        <dt>Violent calls in the index</dt>
        <dd>{n(counts.violent_calls_indexed)}</dd>
      </dl>

      <h2>Violent-Call Filter</h2>
      <p>{meta.filter.description}</p>
      <table className="cats">
        <thead>
          <tr>
            <th>Category</th>
            <th>Calls</th>
          </tr>
        </thead>
        <tbody>
          {byCat.map(([cat, c]) => (
            <tr key={cat}>
              <td>{cat}</td>
              <td>{n(c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary>All {n(meta.filter.call_types.length)} Call Types in the Filter</summary>
        <table className="types">
          <thead>
            <tr>
              <th>Call type (typ_desc)</th>
              <th>Category</th>
              <th>Calls</th>
            </tr>
          </thead>
          <tbody>
            {meta.filter.call_types.map((t) => (
              <tr key={t.typ_desc}>
                <td>{t.typ_desc}</td>
                <td>{t.category}</td>
                <td>{n(t.calls)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <h2>Hexagons (H3)</h2>
      <p>
        Calls are counted in Uber H3 hexagons at resolution {h3.resolution}, each about {fmt(h3.mean_hex_area_km2)} km²,
        a block or two across. The index holds every hexagon on {city.short} land crossed by an OpenStreetMap street (
        {n(counts.hexes_with_street)}), plus {n(counts.hexes_call_only)} land hexagons that had calls but no mapped
        street, for {n(counts.hexes_indexed)} in all. {n(counts.hexes_zero_calls)} of them had no violent calls and
        stay in the index with a count of zero. Hexagons with no street, such as open water and park interiors, are left
        out so they don't pull the citywide comparison down. Streets are sampled every {n(meta.index.street_sample_m)} m;
        street types used: {meta.index.street_types.join(", ")}. {meta.index.street_source}.{" "}
        {meta.index.boundary_source}.
      </p>
      <p>
        A search finds the hexagon that contains the point. If that hexagon has no street, the app uses the nearest
        street hexagon and says so.
      </p>

      <h2>How Tiers Are Set</h2>
      <p>
        The headline result covers an area: the hexagon plus its ring of {n(neighbors)} neighbors (H3 k-ring{" "}
        {h3.k_ring}), so it tolerates approximate listing pins. {tiers.method}
      </p>
      <table className="tiers">
        <thead>
          <tr>
            <th>Tier</th>
            <th>Percentile band</th>
            <th>Area value (calls per block)</th>
          </tr>
        </thead>
        <tbody>
          {tiers.labels.map((label, i) => {
            const c = tiers.area_rate_cutoffs;
            return (
              <tr key={label}>
                <td>{tierLabel(meta, i + 1)}</td>
                <td>
                  {i === 0 ? `below ${pct(b[0])}` : i < b.length ? `${pct(b[i - 1])} to ${pct(b[i])}` : `${pct(b[i - 1])} and up`}
                </td>
                <td>
                  {i === 0 ? `under ${fmt(c[0])}` : i < c.length ? `${fmt(c[i - 1])} to ${fmt(c[i])}` : `${fmt(c[i - 1])} or more`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        For Lower and Typical areas, the headline gives the share of indexed hexagons with a strictly higher area value:
        "fewer reported violent calls than X% of {city.areas}."
      </p>
      <p>
        For Higher and Highest areas, it gives the share with a strictly lower area value: "more reported violent calls
        than X% of {city.areas}." Both shares are rounded down and computed separately, so areas that tie on the same value
        count on neither side.
      </p>
      <p>
        The single-block count is shown as a secondary detail, ranked the same way. Its tiers start at{" "}
        {tiers.hex_calls_cutoffs.map((x) => n(x)).join(", ")} calls.
      </p>

      <h2>Airbnb Link</h2>
      <p>
        "Browse Airbnb" is a plain search link framed on the result area: the app sends Airbnb nothing
        until you click it, and the listings Airbnb shows are its own, not picked or rated by this app.
      </p>

      <h2>Known Limits</h2>
      <ul>
        <li>Calls for service include unfounded, duplicate and mislocated reports. They are not confirmed crimes.</li>
        <li>
          Busy places such as Times Square get many calls because of crowds, not because each visitor faces more risk.
          Counts are not adjusted for population or foot traffic.
        </li>
        <li>
          Call volume partly reflects where policing and reporting happen, so a high tier can unfairly label a
          neighborhood.
        </li>
        <li>
          The data covers {start} to {end} only and may not reflect current conditions.
        </li>
        <li>Addresses are geocoded by Nominatim (OpenStreetMap) and can land a little off the real location.</li>
        <li>Results describe reported activity only. They are not a promise about any stay.</li>
      </ul>
      <p className="muted">Data files generated {formatDate(meta.generated_at.slice(0, 10))}.</p>
    </article>
  );
}
