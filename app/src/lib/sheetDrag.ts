// Phone bottom sheet: drag the header down to collapse it, up to open it.
// A tap still toggles it through the header button.
import { useRef, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent, type RefObject } from "react";

export const PHONE_QUERY = "(max-width: 480px)";
const START = 8; // px of movement before a press counts as a drag

// Where the sheet ends up after a drag of dy px (positive = down). null: stay as it is.
export function sheetDragResult(open: boolean, dy: number, height: number): boolean | null {
  if (open && dy > Math.min(80, height * 0.25)) return false;
  if (!open && dy < -30) return true;
  return null;
}

export function useSheetDrag(panelRef: RefObject<HTMLElement | null>, open: boolean, setOpen: (o: boolean) => void) {
  const swallowClick = useRef(false);

  function onPointerDown(e: ReactPointerEvent) {
    swallowClick.current = false;
    const panel = panelRef.current;
    if (!panel || !window.matchMedia?.(PHONE_QUERY).matches) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as Element).closest("input, a, .share-manual")) return;
    const startY = e.clientY;
    let dy = 0;
    let moved = false;

    const move = (ev: PointerEvent) => {
      dy = ev.clientY - startY;
      if (!moved && Math.abs(dy) < START) return;
      moved = true;
      // The sheet follows the finger down; upward it only gives a little.
      const shown = open ? Math.max(dy, -12) : Math.max(Math.min(dy, 0), -40);
      panel.style.transition = "none";
      panel.style.transform = `translateY(${shown}px)`;
    };
    const end = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (moved) swallowClick.current = true; // the release after a drag is not a tap on the header
      const next = moved && ev.type !== "pointercancel" ? sheetDragResult(open, dy, panel.offsetHeight) : null;
      // A short drag springs back; a drag that opens or closes the sheet lands at once,
      // so the new header is right where the finger expects it.
      panel.style.transition = next === null ? "" : "none";
      panel.style.transform = "";
      if (next === null) return;
      setOpen(next);
      requestAnimationFrame(() => (panel.style.transition = ""));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  function onClickCapture(e: ReactMouseEvent) {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  return { onPointerDown, onClickCapture };
}
