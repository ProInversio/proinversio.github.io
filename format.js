export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Crear un format costa molt més que fer-lo servir: es desen.
const made = {}, kept = (T, o) => made[T.name + JSON.stringify(o)] ??= new T('ca-ES', o);
const nf = o => v => kept(Intl.NumberFormat, { useGrouping: 'always', ...o }).format(v);
export const money = (v, c = 'EUR') => nf({ style: 'currency', currency: c })(v);
export const eur0 = nf({ maximumFractionDigits: 0 });
export const num = (v, max = 4, min = 0) => nf({ maximumFractionDigits: max, minimumFractionDigits: min })(v);
export const signed = v => (v > 0 ? '+' : '') + money(v);
export const pct = v => v == null || !isFinite(v) ? '–' : nf({ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' })(v);
export const date = (d, o = { day: 'numeric', month: 'short', ...(+d.slice(0, 4) !== new Date().getFullYear() && { year: 'numeric' }) }) => kept(Intl.DateTimeFormat, o).format(new Date(d + 'T12:00:00'));
export const dir = v => v > .00001 ? 'up' : v < -.00001 ? 'down' : '';

/** «el 5 de maig» i «l'1 de maig»; «del 5 de maig» i «de l'1 de maig». */
export const theDay = (...a) => `el ${date(...a)}`.replace(/^el 1(?= )/, 'l\'1');
export const ofDay = (...a) => `del ${date(...a)}`.replace(/^del 1(?= )/, 'de l\'1');
