// Spec P0-4: the city button in the map control stack. It shows the current
// city ("NYC ▾") and opens a short list of the covered cities.
import { useEffect, useRef, useState } from "react";
import { CITIES, type City } from "../lib/cities";

interface Props {
  city: City;
  onCity: (c: City) => void;
}

export function CityButton({ city, onCity }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on a click elsewhere or Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="city-switch" ref={ref}>
      <button
        type="button"
        className="ctl ctl-solo ctl-city"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`City: ${city.name}. Change city`}
        title="Change city"
        onClick={() => setOpen(!open)}
      >
        {city.short} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul className="city-menu" aria-label="Cities">
          {CITIES.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                aria-current={c.id === city.id ? "true" : undefined}
                onClick={() => {
                  setOpen(false);
                  if (c.id !== city.id) onCity(c);
                }}
              >
                {c.menuName}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
