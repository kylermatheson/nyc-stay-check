// Compare locations spec, P0-2: one shared gauge, one row per location in
// letter order, a details table and the caveat once. Never picks a winner.
import { caveat, headlineText, headline, n, aboutMiles, tierTitle } from "../lib/format";
import { nearbyAttractions } from "../lib/places";
import { tierColor, useScheme } from "../lib/colors";
import { byLetter, MAX_COMPARE, nextLetter, type Compared, type Letter } from "../lib/compare";
import { CompareGauge } from "./Gauge";
import { AirbnbLink } from "./AirbnbLink";
import type { City } from "../lib/cities";
import type { Meta, Places } from "../lib/types";

interface Props {
  city: City;
  meta: Meta;
  places: Places;
  list: Compared[];
  // Armed: the next map click or search is added automatically.
  armed: boolean;
  notice: string | null;
  onAdd: () => void;
  onRemove: (letter: Letter) => void;
  onShow: (c: Compared) => void;
}

export const placeLabel = (c: Compared) => c.lookup.label ?? "Dropped Pin";

export function CompareView({ city, meta, places, list, armed, notice, onAdd, onRemove, onShow }: Props) {
  const scheme = useScheme();
  const rows = byLetter(list);
  const radius = aboutMiles(places.attraction_radius_m);
  const details = rows.map((c) => {
    const near = nearbyAttractions(places, c.lookup.lat, c.lookup.lng);
    return {
      c,
      area: n(c.lookup.hex.area_calls),
      block: n(c.lookup.hex.calls),
      attractions: near.length ? near.map((a) => a.name).join(", ") : "None on our list",
    };
  });

  return (
    <section className="card compare" aria-labelledby="compare-title">
      <div className="compare-head">
        <h2 id="compare-title">Comparing {rows.length} {rows.length === 1 ? "Location" : "Locations"}</h2>
      </div>

      {rows.length >= 2 ? (
        <CompareGauge meta={meta} list={rows} city={city} />
      ) : (
        <p className="hint">Add one more location to see them side by side on one gauge.</p>
      )}

      <ul className="compare-rows">
        {rows.map((c) => {
          const hex = c.lookup.hex;
          return (
            <li key={c.letter} className="compare-row">
              <button type="button" className="compare-show" onClick={() => onShow(c)}>
                <span className="letter-badge" aria-hidden="true">{c.letter}</span>
                <span className="compare-text">
                  <span className="sr-only">{c.letter}: </span>
                  <span className="place">{placeLabel(c)}</span>
                  <span className="compare-tier">
                    <span className="swatch" style={{ background: tierColor(hex.area_tier, scheme) }} />
                    {tierTitle(meta, hex.area_tier)}
                  </span>
                  <span className="compare-headline">{headlineText(headline(hex), city)}</span>
                </span>
              </button>
              <button type="button" className="remove-btn" onClick={() => onRemove(c.letter)}>
                Remove {c.letter}
              </button>
            </li>
          );
        })}
      </ul>

      {rows.length < MAX_COMPARE &&
        (armed ? (
          <p className="armed-hint" role="status">Click the map or search to add {nextLetter(rows)}.</p>
        ) : (
          <button type="button" className="add-compare" onClick={onAdd}>
            Compare
          </button>
        ))}
      {notice && (
        <p className="compare-notice" role="status">
          {notice}
        </p>
      )}

      {/* Wide: one column per location. Narrow (below 420 px): one stacked block per location. */}
      <table className="compare-table">
        <thead>
          <tr>
            <td />
            {details.map((d) => (
              <th key={d.c.letter} scope="col">{d.c.letter}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Calls in the area</th>
            {details.map((d) => <td key={d.c.letter}>{d.area}</td>)}
          </tr>
          <tr>
            <th scope="row">Calls in the block alone</th>
            {details.map((d) => <td key={d.c.letter}>{d.block}</td>)}
          </tr>
          <tr>
            <th scope="row">Major attractions within {radius}</th>
            {details.map((d) => <td key={d.c.letter}>{d.attractions}</td>)}
          </tr>
          {/* Airbnb spec P1: one link per location, each framed on its own area. No combined
              link, and none highlighted, matching the no-ranking rule. */}
          <tr>
            <th scope="row">Airbnb stays</th>
            {details.map((d) => (
              <td key={d.c.letter}>
                <AirbnbLink cell={d.c.lookup.cell} kRing={meta.h3.k_ring} place={city.airbnbPlace} text={`Browse near ${d.c.letter}`} small />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="compare-stack">
        {details.map((d) => (
          <div key={d.c.letter} className="compare-block">
            <p className="compare-stack-title">
              {d.c.letter}: {placeLabel(d.c)}
            </p>
            <dl className="stats">
              <dt>Calls in the area</dt>
              <dd>{d.area}</dd>
              <dt>Calls in the block alone</dt>
              <dd>{d.block}</dd>
              <dt>Attractions within {radius}</dt>
              <dd>{d.attractions}</dd>
            </dl>
            <AirbnbLink cell={d.c.lookup.cell} kRing={meta.h3.k_ring} place={city.airbnbPlace} text={`Browse Airbnb near ${d.c.letter}`} small />
          </div>
        ))}
      </div>

      <p className="caveat">{caveat(meta, city)}</p>
    </section>
  );
}
