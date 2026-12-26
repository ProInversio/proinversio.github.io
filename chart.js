// Gràfic de línies en SVG amb lectura en passar-hi el dit o el ratolí.
import { esc } from './format.js';
function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= raw);
  const out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v); return out;
}
/** lines: [{name,color,key,area,dash}], pts: [{d, …}], fmtAxis, fmtTip(pt) -> html, marks: [d] , ref:{v,label} */
export function lineChart(el, { pts, lines, axis, tip, zero, marks = [], dot = 4, ref, label, bounds }) {
  const W = Math.max(280, el.clientWidth), H = W > 600 ? 270 : 215, R = 52, B = 24, T = 14, L = 2;
  if (pts.length < 2) { el.innerHTML = '<p class="note">Encara no hi ha prou dies per dibuixar el gràfic en aquest període.</p>'; return; }
  const vals = pts.flatMap(p => lines.map(l => p[l.key])); if (zero) vals.push(0); if (ref) vals.push(ref.v);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || Math.abs(hi) || 1) * .07; lo -= pad; hi += pad; if (bounds) [lo, hi] = bounds;
  const t0 = Date.parse(pts[0].d), t1 = Date.parse(pts.at(-1).d);
  const X = d => L + (Date.parse(d) - t0) / (t1 - t0) * (W - R - L), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const path = k => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join('');
  let s = '';
  for (const v of ticks(lo, hi)) s += `<path d="M${L} ${Y(v)}H${W - R}" stroke="var(--${zero && v === 0 ? 'ink2' : 'grid'})" stroke-width="1"/><text x="${W - R + 8}" y="${Y(v) + 4}">${esc(axis(v))}</text>`;
  const span = (t1 - t0) / 864e5, n = W > 600 ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const d = new Date(t0 + (t1 - t0) * (i + .5) / n);
    const txt = span > 200 ? `${d.toLocaleDateString('ca-ES', { month: 'short' })} ${String(d.getFullYear()).slice(2)}` : d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short' });
    s += `<text x="${X(d.toISOString().slice(0, 10))}" y="${H - 5}" text-anchor="middle">${esc(txt)}</text>`;
  }
  for (const l of lines) {
    if (l.area) { const base = zero ? Y(0) : H - B; s += `<path d="${path(l.key)}L${X(pts.at(-1).d)} ${base}L${L} ${base}Z" fill="${l.color}" fill-opacity=".1" stroke="none"/>`; }
  }
  // Capes apilades: es pinta primer la més alta i les altres a sobre, amb una ratlla del fons que les separa.
  for (const l of [...lines].reverse()) if (l.solid) s += `<path d="${path(l.key)}L${X(pts.at(-1).d)} ${Y(0)}L${L} ${Y(0)}Z" fill="${l.color}" stroke="var(--card)" stroke-width="1.5"/>`;
  if (ref) s += `<path d="M${L} ${Y(ref.v)}H${W - R}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${L + 4}" y="${Y(ref.v) - 6}">${esc(ref.label)}</text>`;
  for (const l of [...lines].reverse()) if (!l.solid) s += `<path d="${path(l.key)}" stroke="${l.color}" stroke-width="2"/>`;
  const by = new Map(pts.map(p => [p.d, p]));
  for (const d of new Set(marks)) if (by.has(d)) s += `<circle cx="${X(d)}" cy="${Y(by.get(d)[lines[0].key])}" r="${dot}" fill="${lines[0].color}" stroke="var(--card)" stroke-width="${dot / 2}"/>`;
  s += `<g class="x" visibility="hidden"><path d="M0 ${T}V${H - B}" stroke="var(--ink2)" stroke-width="1"/>${lines.map(l => `<circle r="${l.solid ? 0 : 4.5}" fill="${l.color}" stroke="var(--card)" stroke-width="2"/>`).join('')}</g>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(label)}">${s}</svg><div class="tip" hidden></div>`;
  const svg = el.firstChild, g = svg.querySelector('.x'), box = el.lastChild; let cur = pts.length - 1;
  const show = i => {
    cur = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[cur], x = X(p.d);
    g.setAttribute('visibility', 'visible'); g.firstChild.setAttribute('transform', `translate(${x} 0)`);
    lines.forEach((l, j) => { const c = g.children[j + 1]; c.setAttribute('cx', x); c.setAttribute('cy', Y(p[l.key])); });
    box.hidden = false; box.innerHTML = tip(p); const half = box.offsetWidth / 2;
    box.style.left = Math.max(half, Math.min(W - half, x)) + 'px';
  };
  const hide = () => { g.setAttribute('visibility', 'hidden'); box.hidden = true; };
  const move = e => {
    const r = svg.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) * W / r.width - L) / (W - R - L) * (t1 - t0);
    let a = 0, b = pts.length - 1; while (a < b) { const m = (a + b) >> 1; if (Date.parse(pts[m].d) < t) a = m + 1; else b = m; }
    if (a && t - Date.parse(pts[a - 1].d) < Date.parse(pts[a].d) - t) a--; show(a);
  };
  svg.onpointermove = move; svg.onpointerdown = move; svg.onpointerleave = hide; svg.onblur = hide;
  svg.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(cur + k); } };
}
