// Com es tria l'escala d'un gràfic. Sense res de la pàgina, per poder-ho provar a part.
export function ticks(lo, hi, n = 4) {
  const step = k => { const raw = (hi - lo) / k || 1, m = 10 ** Math.floor(Math.log10(raw)), t = [1, 2, 2.5, 5, 10].map(x => x * m).find(x => x >= raw); return t; };
  // Com a mínim tres ratlles, perquè es pugui llegir.
  let s = step(n); for (let k = n + 1; k < n + 5 && Math.floor(hi / s + 1e-9) - Math.ceil(lo / s - 1e-9) < 2; k++) s = step(k);
  const out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v); return out;
}
/** De quin valor a quin valor va l'eix. El zero només hi surt si no aixafa la línia: en un període curt
 * el que importa és quant s'ha mogut. Les línies `soft` (com el cost) s'amaguen si són massa lluny de les altres. */
export function scale(pts, lines, { zero, ref, bounds } = {}) {
  if (bounds) return { lo: bounds[0], hi: bounds[1], shown: lines, ref };
  const range = l => { let a = Infinity, b = -Infinity; for (const p of pts) for (const x of l) { const v = p[x.key]; if (v < a) a = v; if (v > b) b = v; } return [a, b]; };
  let shown = lines, [lo, hi] = range(lines); const hard = lines.filter(l => !l.soft);
  if (hard.length && hard.length < lines.length) { const [a, b] = range(hard); if (b - a < (hi - lo) * .3) { shown = hard; lo = a; hi = b; } }
  if (ref && Math.max(hi, ref.v) - Math.min(lo, ref.v) > (hi - lo) / .3) ref = null; // el preu mitjà, si queda massa lluny
  if (ref) { lo = Math.min(lo, ref.v); hi = Math.max(hi, ref.v); }
  if (zero && hi - lo >= Math.max(Math.abs(lo), Math.abs(hi)) * .4) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const least = Math.max(Math.abs(lo), Math.abs(hi)) * 2e-4; if (hi > lo && hi - lo < least) { const m = (lo + hi) / 2; lo = m - least / 2; hi = m + least / 2; }
  const pad = (hi - lo || Math.abs(hi) || 1) * .07; return { lo: lo - pad, hi: hi + pad, shown, ref };
}
/** On va la caixa amb les dades (w × h) perquè no tapi el punt: al costat; si no hi cap, a dalt o a baix, lluny dels punts `ys`. */
export function beside(x, ys, w, h, W, H, gap = 14) {
  if (x + gap + w <= W) return { left: x + gap, top: 0 };
  if (x - gap - w >= 0) return { left: x - gap - w, top: 0 };
  const left = Math.max(0, Math.min(W - w, x - w / 2)), up = Math.min(...ys), down = Math.max(...ys);
  return { left, top: up - gap >= h || up >= H - down ? Math.min(0, up - gap - h) : Math.max(down + gap, H - h) };
}
