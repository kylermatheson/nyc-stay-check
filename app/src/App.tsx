import { Fragment, useEffect, useReducer, useRef, useState } from "react";
import { loadData } from "./lib/data";
import { geocode } from "./lib/geocode";
import { lookupPoint } from "./lib/lookup";
import type { AppData, Lookup } from "./lib/types";
import { SearchBox } from "./components/SearchBox";
import { ResultCard } from "./components/ResultCard";
import { MapView, type Located } from "./components/MapView";
import { LOCATE_MESSAGES, locateOnce, type LocateOutcome } from "./lib/locate";
import { MethodPage } from "./components/MethodPage";
import { CompareView } from "./components/CompareView";
import { addState, byLetter, compareFlow, initialFlow, isComparing, nextLetter, type Compared } from "./lib/compare";
import { parseShare, SHARED_LABEL, type SharePoint } from "./lib/share";
import { ShareButton } from "./components/ShareButton";
import { useSheetDrag } from "./lib/sheetDrag";
import { DEFAULT_LAYERS, FullscreenButton, LayerToggles, Legend, type LayerState } from "./components/MapControls";
import { CITIES, cityAt, cityById, DEFAULT_CITY, type City } from "./lib/cities";

// The city to open on: a shared link's first point, else ?city=sf, else NYC.
function startCity(): City {
  const shared = parseShare(window.location.search)[0];
  const fromShare = shared && cityAt(shared.lat, shared.lng);
  return fromShare || (cityById(new URLSearchParams(window.location.search).get("city")) ?? DEFAULT_CITY);
}

// Keep ?city= in the address bar so a reload stays on the same city. NYC, the
// default, leaves it out.
function rememberCity(city: City) {
  const url = new URL(window.location.href);
  if (city.id === DEFAULT_CITY.id) url.searchParams.delete("city");
  else url.searchParams.set("city", city.id);
  window.history.replaceState(null, "", url);
}

const useHash = () => {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const f = () => setHash(window.location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return hash;
};

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "not-found"; query: string } | { kind: "error"; message: string };

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Compare locations: held in memory for this visit only, never stored or sent. A refresh clears it.
  // The current result lives in the same reducer, since a pick may be added to the comparison.
  const [flow, dispatch] = useReducer(compareFlow, initialFlow);
  const { lookup, list: compared } = flow;
  const comparing = isComparing(flow);
  const pick = (l: Lookup) => dispatch({ type: "pick", lookup: l });
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [layers, setLayers] = useState<LayerState>(DEFAULT_LAYERS);
  // Locate me: held in memory for this view only, never stored or sent.
  const [located, setLocated] = useState<Located | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<Exclude<LocateOutcome["kind"], "ok"> | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const hash = useHash();
  const appRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const sheetDrag = useSheetDrag(panelRef, panelOpen, setPanelOpen);

  // Publish the panel's height so map controls can sit above the phone bottom sheet.
  useEffect(() => {
    const panel = panelRef.current;
    const app = appRef.current;
    if (!panel || !app) return;
    const ro = new ResizeObserver(() => app.style.setProperty("--sheet-h", `${panel.offsetHeight}px`));
    ro.observe(panel);
    return () => ro.disconnect();
  }, [hash, data]);

  useEffect(() => {
    loadData(startCity()).then(setData, (e: Error) => setLoadError(e.message));
  }, []);

  // Open a shared link: one point shows its result; 2 or 3 open the comparison.
  // The query is then dropped from the address bar, so a refresh clears it as usual.
  useEffect(() => {
    if (!data) return;
    const points = parseShare(window.location.search);
    if (!points.length) return;
    // Drop the points but keep ?city=, so a refresh stays on the shared city.
    const url = new URL(window.location.href);
    url.searchParams.delete("at");
    window.history.replaceState(null, "", url);
    rememberCity(data.city);
    points.forEach((p, i) => {
      if (i > 0) dispatch({ type: "add" });
      dispatch({ type: "pick", lookup: lookupPoint(data, p.lat, p.lng, SHARED_LABEL) });
    });
  }, [data]);

  // What Share sends: the whole comparison in letter order, else the result on screen.
  const sharePoints: SharePoint[] = comparing
    ? byLetter(compared).map((c) => ({ lat: c.lookup.lat, lng: c.lookup.lng }))
    : lookup?.kind === "result"
      ? [{ lat: lookup.lat, lng: lookup.lng }]
      : [];
  const [shareAnnounce, setShareAnnounce] = useState("");

  // Spec P0-4: switching cities loads only that city's data, flies the map
  // there and clears the old result, pin and comparison. The current city's
  // map stays up while the next one loads.
  async function openCity(city: City): Promise<AppData | null> {
    try {
      const d = await loadData(city);
      setData(d);
      dispatch({ type: "city", name: city.name });
      setLocated(null);
      setLocateError(null);
      setLoadError(null);
      rememberCity(city);
      return d;
    } catch (e) {
      setLoadError((e as Error).message);
      return null;
    }
  }

  async function onCity(city: City) {
    setStatus({ kind: "idle" });
    await openCity(city);
  }

  async function onSearch(q: string) {
    if (!data) return;
    setStatus({ kind: "busy" });
    try {
      const g = await geocode(q, data.city);
      if (g.kind === "not-found") {
        dispatch({ type: "clear" });
        setStatus({ kind: "not-found", query: q });
        return;
      }
      if (g.kind === "outside") {
        pick({ kind: "outside", lat: g.hit.lat, lng: g.hit.lng, label: g.hit.label });
      } else if (g.city.id === data.city.id) {
        pick(lookupPoint(data, g.hit.lat, g.hit.lng, g.hit.label));
      } else if (compared.length > 0) {
        // Compare spec P1-3: a comparison stays within one city.
        dispatch({
          type: "notice",
          text: `That's in ${g.city.name}. A comparison stays within one city: reset it to switch cities.`,
        });
      } else {
        // Search switches cities for you (spec P0-4).
        const d = await openCity(g.city);
        if (d) pick(lookupPoint(d, g.hit.lat, g.hit.lng, g.hit.label));
      }
      setStatus({ kind: "idle" });
    } catch (e) {
      setStatus({ kind: "error", message: (e as Error).message });
    }
  }

  async function onLocate() {
    if (!data || locating) return;
    setLocating(true);
    setLocateError(null);
    const r = await locateOnce(navigator.geolocation, data.boundary);
    setLocating(false);
    if (r.kind === "ok") {
      setLocated({ lat: r.lat, lng: r.lng, accuracy: r.accuracy });
    } else {
      setLocated(null); // drop any earlier fix so "Check this spot" can't use a stale position
      setLocateError(r.kind); // the map stays where it was
    }
  }

  // A new result or message reopens a collapsed search panel so it isn't missed.
  useEffect(() => {
    if (lookup || locateError || located || status.kind === "not-found" || status.kind === "error") setPanelOpen(true);
  }, [lookup, locateError, located, status]);

  // "Check this spot": the same lookup an address search runs.
  function checkLocated() {
    if (!data || !located) return;
    setStatus({ kind: "idle" });
    pick(lookupPoint(data, located.lat, located.lng, "Your location"));
  }

  function onPick(lat: number, lng: number) {
    if (!data) return;
    setStatus({ kind: "idle" });
    pick(lookupPoint(data, lat, lng, "Dropped Pin"));
  }

  if (hash === "#method" && data) {
    return <MethodPage meta={data.meta} city={data.city} />;
  }

  return (
    <div className="app" ref={appRef}>
      {data && (
        <MapView
          data={data}
          lookup={lookup}
          layers={layers}
          located={located}
          compared={compared}
          locating={locating}
          onCity={onCity}
          onLocate={onLocate}
          onPick={onPick}
        />
      )}
      {data && (
        <>
          <LayerToggles layers={layers} onChange={setLayers} />
          <Legend meta={data.meta} />
          <FullscreenButton target={() => appRef.current} />
        </>
      )}
      <aside className={comparing ? "panel comparing" : "panel"} ref={panelRef}>
        <p className="sr-only" aria-live="polite">{flow.announce}</p>
        <p className="sr-only" aria-live="polite">{shareAnnounce}</p>
        <div className="panel-head" {...sheetDrag}>
        <div className="sheet-grip" aria-hidden="true" />
        <h1>
          <button
            type="button"
            className="panel-toggle"
            aria-expanded={panelOpen}
            aria-controls="panel-body"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            Stay Check <span aria-hidden="true">{panelOpen ? "▾" : "▸"}</span>
          </button>
        </h1>
        {(sharePoints.length > 0 || compared.length > 0) && (
          <div className="panel-actions">
            {sharePoints.length > 0 && <ShareButton points={sharePoints} onAnnounce={setShareAnnounce} />}
            {compared.length > 0 && (
              <button type="button" className="compare-reset" onClick={() => dispatch({ type: "reset" })}>
                Reset
              </button>
            )}
          </div>
        )}
        </div>
        <div id="panel-body" hidden={!panelOpen}>
        {loadError && <p className="error">Couldn't load the data: {loadError}</p>}
        {!data && !loadError && <p className="muted">Loading data…</p>}
        {data && (
          <>
            <SearchBox label={data.city.searchLabel} busy={status.kind === "busy"} onSearch={onSearch} />
            {located && (
              <div className="locate-row">
                <span className="muted">
                  Your location, within about {Math.round(located.accuracy).toLocaleString("en-US")} m
                </span>
                <button type="button" className="check-spot" onClick={checkLocated}>
                  Check this spot
                </button>
              </div>
            )}
            {locateError && (
              <section className="card message" aria-live="polite">
                <strong>{LOCATE_MESSAGES[locateError].title}</strong>
                <p>{LOCATE_MESSAGES[locateError].body}</p>
              </section>
            )}
            {status.kind === "not-found" && (
              <section className="card message" aria-live="polite">
                <strong>We couldn't find "{status.query}".</strong>
                <p>Try adding a ZIP code or neighborhood (for example {data.city.searchExample}), or drop a pin on the map.</p>
              </section>
            )}
            {status.kind === "error" && (
              <section className="card message" aria-live="polite">
                <strong>Search isn't working right now.</strong>
                <p>{status.message}. You can still drop a pin on the map.</p>
              </section>
            )}
            {comparing ? (
              <CompareView
                city={data.city}
                meta={data.meta}
                places={data.places}
                list={compared}
                armed={flow.armed}
                notice={flow.notice}
                onAdd={() => dispatch({ type: "add" })}
                onRemove={(letter) => dispatch({ type: "remove", letter })}
                onShow={(c: Compared) => dispatch({ type: "show", letter: c.letter })}
              />
            ) : (
              <>
                {flow.notice && (
                  <p className="compare-notice" role="status">
                    {flow.notice}
                  </p>
                )}
                {flow.armed && compared.length === 1 && (
                  <p className="armed-hint" role="status">
                    Comparing from {compared[0].letter}. Click the map or search to add {nextLetter(compared)}.
                  </p>
                )}
                {lookup && status.kind !== "not-found" && (
                  <ResultCard
                    city={data.city}
                    meta={data.meta}
                    places={data.places}
                    lookup={lookup}
                    compare={
                      lookup.kind === "result" && !flow.armed
                        ? { state: addState(compared, lookup), onAdd: () => dispatch({ type: "add" }) }
                        : undefined
                    }
                  />
                )}
              </>
            )}
            <p className="attribution">
              Search by{" "}
              <a href="https://nominatim.openstreetmap.org/" target="_blank" rel="noreferrer">
                Nominatim
              </a>
              , data &copy;{" "}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap
              </a>{" "}
              contributors. Calls from{" "}
              {CITIES.map((c, i) => (
                <Fragment key={c.id}>
                  {i > 0 && (i === CITIES.length - 1 ? " and " : ", ")}
                  <a href={c.publisher.url} target="_blank" rel="noreferrer">
                    {c.publisher.name}
                  </a>
                </Fragment>
              ))}
              .
            </p>
          </>
        )}
        </div>
      </aside>
    </div>
  );
}
