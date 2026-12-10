import { useEffect, useState } from "react";
import { aboutMiles, caveat, headline, n, tierLabel, tierTitle } from "../lib/format";
import { nearbyAttractions } from "../lib/places";
import { tierColor, useScheme } from "../lib/colors";
import { Gauge } from "./Gauge";
import { AirbnbLink } from "./AirbnbLink";
import { MAX_COMPARE, type AddState } from "../lib/compare";
import { coveredList, type City } from "../lib/cities";
import type { Lookup, Meta, Places } from "../lib/types";

interface Props {
  city: City;
  meta: Meta;
  places: Places;
  lookup: Lookup;
  // Compare spec P0-1: only real results get the button.
  compare?: { state: AddState; onAdd: () => void };
}

export function AddToCompare({ state, onAdd }: { state: AddState; onAdd: () => void }) {
  const text =
    state.kind === "full"
      ? `Comparison full (${MAX_COMPARE}). Remove one to add another.`
      : state.kind === "duplicate"
        ? `Already in comparison as ${state.letter}`
        : "Compare";
  return (
    <button type="button" className="add-compare" disabled={state.kind !== "can-add"} onClick={onAdd}>
      {text}
    </button>
  );
}

export function ResultCard({ city, meta, places, lookup, compare }: Props) {
  // Counts, attractions and the data caveat sit under "Data Details", collapsed by default
  // and collapsed again for each new result.
  const [details, setDetails] = useState(false);
  const scheme = useScheme();
  useEffect(() => setDetails(false), [lookup]);

  if (lookup.kind === "outside") {
    return (
      <section className="card message" aria-live="polite">
        <strong>Not covered.</strong>
        <p>That location is outside the cities this app covers ({coveredList()}), so there is no result to show.</p>
      </section>
    );
  }
  if (lookup.kind === "no-street-nearby") {
    return (
      <section className="card message" aria-live="polite">
        <strong>No street area near this point.</strong>
        <p>Try a point closer to a street, or search an address.</p>
      </section>
    );
  }

  const { hex, usedNearest } = lookup;
  const lowestHex = hex.calls === 0;
  const h = headline(hex);
  return (
    <section className="card" aria-live="polite">
      {lookup.label && <p className="place">{lookup.label}</p>}
      <div className="tier">
        <span className="swatch" style={{ background: tierColor(hex.area_tier, scheme) }} />
        {tierTitle(meta, hex.area_tier)}
      </div>
      <p className="headline">
        This area had {h.direction} reported violent calls than <b>{h.pct}%</b> of {city.areas}.
      </p>
      <Gauge meta={meta} hex={hex} city={city} />
      {compare && <AddToCompare {...compare} />}
      <div className="airbnb">
        <AirbnbLink cell={lookup.cell} kRing={meta.h3.k_ring} place={city.airbnbPlace} />
      </div>
      {usedNearest && (
        <p className="note">There's no street at this exact spot, so this shows the nearest street block.</p>
      )}
      <button
        type="button"
        className="details-toggle"
        aria-expanded={details}
        aria-controls="data-details"
        onClick={() => setDetails(!details)}
      >
        Data Details <span aria-hidden="true">{details ? "▾" : "▸"}</span>
      </button>
      <div id="data-details" hidden={!details}>
      <dl className="stats">
        <dt>Calls in this area</dt>
        <dd>
          {n(hex.area_calls)} <span className="muted">({hex.area_cells} blocks: this one and its neighbors)</span>
        </dd>
        {city.blockDetail && (
          <>
            <dt>Calls in this block alone</dt>
            <dd>
              {n(hex.calls)}
              {lowestHex ? (
                <span className="muted">, lowest tier</span>
              ) : (
                <span className="muted">, {tierLabel(meta, hex.hex_tier).toLowerCase()}</span>
              )}
            </dd>
          </>
        )}
      </dl>
      <p className="nearby">
        <span className="muted">Major attractions within {aboutMiles(places.attraction_radius_m)}: </span>
        {(() => {
          const near = nearbyAttractions(places, lookup.lat, lookup.lng);
          return near.length ? near.map((a) => a.name).join(", ") : "none on our list";
        })()}
      </p>
      <p className="caveat">{caveat(meta, city)}</p>
      </div>
    </section>
  );
}
