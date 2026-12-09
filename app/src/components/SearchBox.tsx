import { useState, type FormEvent } from "react";

interface Props {
  busy: boolean;
  onSearch: (query: string) => void;
}

// Geocodes on submit only: no search-as-you-type (Nominatim usage policy).
export function SearchBox({ busy, onSearch }: Props) {
  const [query, setQuery] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q && !busy) onSearch(q);
  }

  return (
    <form className="search" onSubmit={submit} role="search">
      <label htmlFor="q" className="sr-only">
        NYC address, cross street or place
      </label>
      <input
        id="q"
        type="search"
        placeholder="NYC address, cross street or place"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoComplete="off"
      />
      <button type="submit" disabled={busy || !query.trim()} aria-label={busy ? "Searching" : "Search"} title="Search">
        {busy ? (
          <span className="spinner" aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <line x1="15.5" y1="15.5" x2="21" y2="21" />
          </svg>
        )}
      </button>
    </form>
  );
}
