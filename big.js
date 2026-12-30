// Gràfic a pantalla completa: s'amplia amb dos dits, la roda o els botons, i es pot girar.
import { esc, date } from './format.js';
const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, b = (k, label, d) => `<button class="ico" data-z="${k}" aria-label="${label}">${I(d)}</button>`;
let box, opts, draw, from, to, min, turned = false, api, fast;
const H = window.history, ms = d => Date.parse(d), all = () => [ms(opts.pts[0].d), ms(opts.pts.at(-1).d)];
/** Posa la finestra de temps dins del que hi ha, sense passar del mínim. */
export function fit(a, z, lo, hi, least) { const s = Math.min(hi - lo, Math.max(least, z - a)), m = (a + z) / 2; a = Math.max(lo, Math.min(hi - s, m - s / 2)); return [a, a + s]; }
/** Amplia (k < 1) o allunya (k > 1) deixant quiet el punt que és a la fracció f. */
export function zoom(a, z, k, f, lo, hi, least) { const s = Math.min(hi - lo, Math.max(least, (z - a) * k)), t = a + (z - a) * f; a = Math.max(lo, Math.min(hi - s, t - s * f)); return [a, a + s]; }
const at = e => { const r = box.querySelector('.plot').getBoundingClientRect(); return turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width; };
const inner = (f, w) => Math.max(0, Math.min(1, f * w / (w - 54))); // sense l'espai dels números de la dreta
function paint() {
  const el = box.querySelector('.plot'), [lo, hi] = all(), P = opts.pts, whole = to - from >= hi - lo - 1;
  let i = P.findIndex(p => ms(p.d) >= from), j = P.findLastIndex(p => ms(p.d) <= to); i = Math.max(0, ms(P[i].d) > from ? i - 1 : i); j = Math.min(P.length - 1, ms(P[j].d) < to ? j + 1 : j);
  api = draw(el, { ...opts, pts: P.slice(i, j + 1) }, { w: el.clientWidth, h: el.clientHeight, t0: from, t1: to, at });
  const shown = opts.lines.filter(l => l.name); box.querySelectorAll('.legend span').forEach((x, k) => { x.hidden = !!api?.off?.includes(shown[k]?.key); });
  const day = t => date(new Date(t).toISOString().slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' });
  box.querySelector('.when').textContent = `${day(from)} – ${day(to)}`;
  for (const [k, off] of [['in', to - from <= min + 1], ['out', whole], ['left', from <= lo], ['right', to >= hi], ['all', whole]]) box.querySelector(`[data-z=${k}]`).disabled = off;
}
const later = () => { cancelAnimationFrame(fast); fast = requestAnimationFrame(() => box.open && paint()); };
const scale = (k, f = .5) => { [from, to] = zoom(from, to, k, f, ...all(), min); later(); };
const shift = k => { const s = (to - from) * k, [lo, hi] = all(); [from, to] = fit(from + s, to + s, lo, hi, min); later(); };
function build() {
  box = document.createElement('dialog'); box.id = 'big'; document.body.append(box);
  box.innerHTML = `<div class="page"><div class="row"><h2></h2>${b('turn', 'Gira el gràfic', 'M4 3h7v12H4zM14 13h6v7H9v-2M14 4a5 5 0 0 1 5 5M17 7l2 2 2-2')}${b('close', 'Tanca', 'M6 6l12 12M18 6 6 18')}</div><div class="legend"></div><div class="chart plot"></div><div class="row tools"><span class="when" aria-live="polite"></span><span class="zs">${b('left', 'Mou-te enrere en el temps', 'M15 5l-7 7 7 7')}${b('out', 'Allunya', 'M5 12h14')}${b('in', 'Amplia', 'M12 5v14M5 12h14')}${b('right', 'Mou-te endavant en el temps', 'M9 5l7 7-7 7')}<button class="btn" data-z="all">Tot</button></span></div></div>`;
  box.addEventListener('click', e => { const k = e.target.closest('[data-z]')?.dataset.z; if (!k) return; const f = api?.where() ?? .5;
    if (k === 'close') box.close(); else if (k === 'turn') { turned = !turned; box.classList.toggle('turned', turned); paint(); } else if (k === 'in') scale(.5, f); else if (k === 'out') scale(2, f); else if (k === 'left') shift(-.5); else if (k === 'right') shift(.5); else { [from, to] = all(); paint(); } });
  box.addEventListener('close', () => { box.querySelector('.plot').innerHTML = ''; if (H.state?.big) { mute = true; H.back(); } });
  const el = box.querySelector('.plot'), fingers = new Map(); let last = null;
  const two = () => { const w = el.clientWidth, f = [...fingers.values()].map(x => inner(x, w)); return { m: (f[0] + f[1]) / 2, s: Math.max(.04, Math.abs(f[0] - f[1])) }; };
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; fingers.set(e.pointerId, at(e)); if (fingers.size === 2) { last = two(); api?.hide(); } });
  el.addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, at(e)); if (fingers.size !== 2 || !last) return; e.stopPropagation(); e.preventDefault();
    const n = two(), [lo, hi] = all(), s = Math.min(hi - lo, Math.max(min, (to - from) * last.s / n.s)), t = from + (to - from) * last.m, a = Math.max(lo, Math.min(hi - s, t - s * n.m)); from = a; to = a + s; last = n; later(); }, true);
  const up = e => { fingers.delete(e.pointerId); if (fingers.size < 2) last = null; }; for (const k of ['pointerup', 'pointercancel']) addEventListener(k, up); box.addEventListener('close', () => { fingers.clear(); last = null; });
  el.addEventListener('wheel', e => { e.preventDefault(); if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) shift((e.deltaX || e.deltaY) / 1000); else scale(Math.exp(e.deltaY / 500), inner(at(e), el.clientWidth)); }, { passive: false });
  el.busy = () => fingers.size > 1;
  box.addEventListener('keydown', e => { const f = { '+': () => scale(.5), '=': () => scale(.5), '-': () => scale(2), 0: () => { [from, to] = all(); paint(); } }[e.key]; if (f) { e.preventDefault(); f(); } });
  addEventListener('resize', () => { if (box.open) later(); });
}
let mute = false;
/** El botó enrere del mòbil: torna cert si l'ha fet servir el gràfic. */
export const goBack = () => { if (mute) { mute = false; return true; } if (!box?.open) return false; box.close(); return true; };
export const closeBig = () => { if (box?.open) box.close(); };
export function openBig(o, drawer) {
  if (!box) build(); opts = o; draw = drawer; [from, to] = all(); const n = o.pts.length; min = Math.min(to - from, Math.max(7 * 864e5, (to - from) / (n - 1) * 5));
  box.querySelector('h2').textContent = o.label; const L = o.lines.filter(l => l.name); box.querySelector('.legend').hidden = L.length < 2; box.querySelector('.legend').innerHTML = L.map(l => `<span><i style="background:${l.color}"></i>${esc(l.name)}</span>`).join('');
  box.classList.toggle('turned', turned); box.showModal(); H.pushState({ ...H.state, big: 1 }, ''); paint();
}
