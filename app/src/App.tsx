import { useEffect, useReducer, useRef, useState } from "react";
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
import { DEFAULT_LAYERS, FullscreenButton, LayerToggles, Legend, type LayerState } from "./components/MapControls";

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
    loadData().then(setData, (e: Error) => setLoadError(e.message));
  }, []);

  // Open a shared link: one point shows its result; 2 or 3 open the comparison.
  // The query is then dropped from the address bar, so a refresh clears it as usual.
  useEffect(() => {
    if (!data) return;
    const points = parseShare(window.location.search);
    if (!points.length) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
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

  async function onSearch(q: string) {
    if (!data) return;
    setStatus({ kind: "busy" });
    try {
      const g = await geocode(q);
      if (g.kind === "not-found") {
        dispatch({ type: "clear" });
        setStatus({ kind: "not-found", query: q });
        return;
      }
      if (g.kind === "outside") pick({ kind: "outside", lat: g.hit.lat, lng: g.hit.lng, label: g.hit.label });
      else pick(lookupPoint(data, g.hit.lat, g.hit.lng, g.hit.label));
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
    pick(lookupPoint(data, lat, lng, "Dropped pin"));
  }

  if (hash === "#method" && data) {
    return <MethodPage meta={data.meta} />;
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
        <div className="panel-head">
        <h1>
          <button
            type="button"
            className="panel-toggle"
            aria-expanded={panelOpen}
            aria-controls="panel-body"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            NYC Stay Check <span aria-hidden="true">{panelOpen ? "▾" : "▸"}</span>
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
        <p className="sub">How reported violent-call activity around a spot compares with the rest of NYC.</p>
        {loadError && <p className="error">Couldn't load the data: {loadError}</p>}
        {!data && !loadError && <p className="muted">Loading data…</p>}
        {data && (
          <>
            <SearchBox busy={status.kind === "busy"} onSearch={onSearch} />
            <p className="hint">Or click the map to drop a pin.</p>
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
                <p>Try adding a ZIP code or borough (for example "Brooklyn, NY 11215"), or drop a pin on the map.</p>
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
                {flow.armed && compared.length === 1 && (
                  <p className="armed-hint" role="status">
                    Comparing from {compared[0].letter}. Click the map or search to add {nextLetter(compared)}.
                  </p>
                )}
                {lookup && status.kind !== "not-found" && (
                  <ResultCard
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
            <p className="method-link">
              <a href="#method">How this works: data, method and limits</a>
            </p>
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
              <a href={data.meta.source.url} target="_blank" rel="noreferrer">
                NYC Open Data
              </a>
              .
            </p>
          </>
        )}
        </div>
      </aside>
    </div>
  );
}
