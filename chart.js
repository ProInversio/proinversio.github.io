// Gràfic de línies en SVG amb lectura en passar-hi el dit o el ratolí.
import { esc } from './format.js';
import { openBig } from './big.js';
let serial = 0;
function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= raw);
  const out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v); return out;
}
/** full: { w, h, t0, t1, at } si és el gràfic a pantalla completa, amb la mida, les dates que es veuen i com es llegeix el dit.
 * lines: [{name,color,key,area,dash}], pts: [{d, …}], fmtAxis, fmtTip(pt) -> html, marks: [d], flags: [d], ref:{v,label} */
export function lineChart(el, o, full) {
  const { pts, lines, axis, tip, zero, marks = [], flags = [], dot = 4, ref, label, bounds } = o;
  const W = full ? full.w : Math.max(280, el.clientWidth), H = full ? full.h : W > 600 ? 270 : 215, R = 52, B = 24, T = 14, L = 2;
  if (pts.length < 2) { el.innerHTML = '<p class="note">Encara no hi ha prou dies per dibuixar el gràfic en aquest període.</p>'; return; }
  const vals = pts.flatMap(p => lines.map(l => p[l.key])); if (zero) vals.push(0); if (ref) vals.push(ref.v);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || Math.abs(hi) || 1) * .07; lo -= pad; hi += pad; if (bounds) [lo, hi] = bounds;
  const t0 = full ? full.t0 : Date.parse(pts[0].d), t1 = full ? full.t1 : Date.parse(pts.at(-1).d), x0 = Math.min(L, L + (Date.parse(pts[0].d) - t0) / (t1 - t0) * (W - R - L));
  const X = d => L + (Date.parse(d) - t0) / (t1 - t0) * (W - R - L), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const path = k => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join('');
  let s = '';
  for (const v of ticks(lo, hi, full ? Math.max(3, Math.round(H / 70)) : 4)) s += `<path d="M${L} ${Y(v)}H${W - R}" stroke="var(--${zero && v === 0 ? 'ink2' : 'grid'})" stroke-width="1"/><text x="${W - R + 8}" y="${Y(v) + 4}">${esc(axis(v))}</text>`;
  const span = (t1 - t0) / 864e5, n = full ? Math.max(3, Math.round(W / 130)) : W > 600 ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const d = new Date(t0 + (t1 - t0) * (i + .5) / n);
    const txt = (full ? span / n > 31 : span > 200) ? `${d.toLocaleDateString('ca-ES', { month: 'short' })} ${String(d.getFullYear()).slice(2)}` : d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short' });
    s += `<text x="${X(d.toISOString().slice(0, 10))}" y="${H - 5}" text-anchor="middle">${esc(txt)}</text>`;
  }
  const clip = full && 'cl' + ++serial; if (clip) s += `<clipPath id="${clip}"><rect x="0" y="0" width="${W - R + 3}" height="${H}"/></clipPath><g clip-path="url(#${clip})">`;
  for (const l of lines) {
    if (l.area) { const base = zero ? Y(0) : H - B; s += `<path d="${path(l.key)}L${X(pts.at(-1).d)} ${base}L${x0} ${base}Z" fill="${l.color}" fill-opacity=".1" stroke="none"/>`; }
  }
  // Capes apilades: es pinta primer la més alta i les altres a sobre, amb una ratlla del fons que les separa.
  for (const l of [...lines].reverse()) if (l.solid) s += `<path d="${path(l.key)}L${X(pts.at(-1).d)} ${Y(0)}L${x0} ${Y(0)}Z" fill="${l.color}" stroke="var(--card)" stroke-width="1.5"/>`;
  if (ref) s += `<path d="M${L} ${Y(ref.v)}H${W - R}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${L + 4}" y="${Y(ref.v) - 6}">${esc(ref.label)}</text>`;
  for (const l of [...lines].reverse()) if (!l.solid) s += `<path d="${path(l.key)}" stroke="${l.color}" stroke-width="2"/>`;
  const by = new Map(pts.map(p => [p.d, p]));
  for (const d of new Set(marks)) if (by.has(d)) s += `<circle cx="${X(d)}" cy="${Y(by.get(d)[lines[0].key])}" r="${dot}" fill="${lines[0].color}" stroke="var(--card)" stroke-width="${dot / 2}"/>`;
  // Les notes: un punt buit amb una tija, per distingir-les de les compres.
  for (const d of new Set(flags)) if (by.has(d)) { const x = X(d).toFixed(1), y = Y(by.get(d)[lines[0].key]); s += `<path d="M${x} ${y}V${T + 5}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="2 3"/><circle cx="${x}" cy="${T + 2}" r="4.5" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/>`; }
  if (clip) s += '</g>';
  s += `<g class="x" visibility="hidden"><path d="M0 ${T}V${H - B}" stroke="var(--ink2)" stroke-width="1"/>${lines.map(l => `<circle r="${l.solid ? 0 : 4.5}" fill="${l.color}" stroke="var(--card)" stroke-width="2"/>`).join('')}</g>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(label)}">${s}</svg><div class="tip" hidden></div>${full ? '' : '<button class="ico more" aria-label="Amplia el gràfic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg></button>'}`;
  if (!full) el.querySelector('.more').onclick = () => openBig(o, lineChart);
  const svg = el.firstChild, g = svg.querySelector('.x'), box = el.querySelector('.tip'); let cur = pts.length - 1;
  const show = i => {
    cur = Math.max(0, Math.min(pts.length - 1, i)); if (full) { while (cur < pts.length - 1 && X(pts[cur].d) < L - 1) cur++; while (cur && X(pts[cur].d) > W - R + 1) cur--; } const p = pts[cur], x = X(p.d);
    g.setAttribute('visibility', 'visible'); g.firstChild.setAttribute('transform', `translate(${x} 0)`);
    lines.forEach((l, j) => { const c = g.children[j + 1]; c.setAttribute('cx', x); c.setAttribute('cy', Y(p[l.key])); });
    box.hidden = false; box.innerHTML = tip(p); const half = box.offsetWidth / 2;
    box.style.left = Math.max(half, Math.min(W - half, x)) + 'px';
  };
  const hide = () => { g.setAttribute('visibility', 'hidden'); box.hidden = true; };
  const move = e => {
    if (el.busy?.()) return;
    const r = svg.getBoundingClientRect(), t = t0 + ((full ? full.at(e) : (e.clientX - r.left) / r.width) * W - L) / (W - R - L) * (t1 - t0);
    let a = 0, b = pts.length - 1; while (a < b) { const m = (a + b) >> 1; if (Date.parse(pts[m].d) < t) a = m + 1; else b = m; }
    if (a && t - Date.parse(pts[a - 1].d) < Date.parse(pts[a].d) - t) a--; show(a);
  };
  svg.onpointermove = move; svg.onpointerdown = move; svg.onpointerleave = hide; svg.onblur = hide;
  svg.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(cur + k); } };
  return { hide, where: () => box.hidden ? null : (X(pts[cur].d) - L) / (W - R - L) };
}
