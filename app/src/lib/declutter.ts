// Labels that would overlap one already shown are hidden; the list order is the
// priority. Rechecked after every zoom, so hidden ones come back as you zoom in.
export function declutter(rects: { left: number; top: number; right: number; bottom: number }[]): boolean[] {
  const kept: typeof rects = [];
  return rects.map((r) => {
    const hit = kept.some((k) => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top);
    if (!hit) kept.push(r);
    return !hit;
  });
}
