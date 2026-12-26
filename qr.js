// Codi QR (mode byte, correcció M, versions 1 a 10), fet a mà per no enviar l'enllaç de sincronització enlloc.
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
// Per versió: [bytes de correcció per bloc, [blocs, bytes de dades]…]
const M = [, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const ALIGN = [, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
function correction(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const q = Array(g.length + 1).fill(0); g.forEach((c, j) => { q[j] ^= c; q[j + 1] ^= mul(c, EXP[i]); }); g = q; }
  const r = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const c = r[i]; if (c) g.forEach((x, j) => { r[i + j] ^= mul(x, c); }); } return r.slice(data.length);
}
/** Matriu de 0 i 1. */
export function qr(text) {
  const b = [...new TextEncoder().encode(text)], cap = v => M[v].slice(1).reduce((s, [k, d]) => s + k * d, 0), v = M.findIndex((x, i) => i && b.length + (i > 9 ? 3 : 2) <= cap(i)); if (v < 1) throw Error('Text massa llarg');
  const bits = []; const put = (x, n) => { while (n--) bits.push(x >> n & 1); }; put(4, 4); put(b.length, v > 9 ? 16 : 8); b.forEach(x => put(x, 8)); put(0, Math.min(4, cap(v) * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const all = []; for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; all.length < cap(v); i++) all.push(i % 2 ? 17 : 236);
  const [ec, ...groups] = M[v], D = [], E = []; let at = 0; for (const [k, d] of groups) for (let i = 0; i < k; i++) { const x = all.slice(at, at += d); D.push(x); E.push(correction(x, ec)); }
  const out = []; for (let i = 0; i < Math.max(...D.map(x => x.length)); i++) for (const x of D) if (i < x.length) out.push(x[i]); for (let i = 0; i < ec; i++) for (const x of E) out.push(x[i]);
  const S = 17 + 4 * v, m = Array.from({ length: S }, () => Array(S).fill(null)), set = (y, x, c) => { if (y >= 0 && x >= 0 && y < S && x < S) m[y][x] = c; };
  for (const [y, x] of [[0, 0], [0, S - 7], [S - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) { const r = Math.max(Math.abs(i - 3), Math.abs(j - 3)); set(y + i, x + j, +(r !== 2 && r < 4)); }
  for (const y of ALIGN[v]) for (const x of ALIGN[v]) if (m[y][x] === null) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) set(y + i, x + j, +(Math.max(Math.abs(i), Math.abs(j)) !== 1));
  for (let i = 8; i < S - 8; i++) { m[6][i] = m[i][6] = +!(i % 2); }
  const rem = (x, poly, n) => { let r = x << n; for (let i = 31 - Math.clz32(r); i >= n; i = 31 - Math.clz32(r)) r ^= poly << i - n; return x << n | r; };
  if (v > 6) { const w = rem(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const c = w >> i & 1; set(Math.floor(i / 3), S - 11 + i % 3, c); set(S - 11 + i % 3, Math.floor(i / 3), c); } }
  const format = k => { const w = rem(k, 0x537, 10) ^ 0x5412; for (let i = 0; i < 15; i++) { const c = w >> i & 1; set(i < 6 ? i : i < 8 ? i + 1 : S - 15 + i, 8, c); set(8, i < 8 ? S - 1 - i : i < 9 ? 7 : 14 - i, c); } set(S - 8, 8, 1); };
  format(0); const free = m.map(r => r.map(x => x === null)), path = []; for (let x = S - 1, up = true; x > 0; x -= 2, up = !up) { if (x === 6) x--; for (let i = 0; i < S; i++) for (const c of [x, x - 1]) { const y = up ? S - 1 - i : i; if (free[y][c]) path.push([y, c]); } }
  const MASK = [(y, x) => (y + x) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2];
  const score = () => { let s = 0, dark = 0; for (const g of [m, m[0].map((_, i) => m.map(r => r[i]))]) for (const r of g) { const t = r.join(''); for (const z of t.match(/0{5,}|1{5,}/g) || []) s += z.length - 2; s += 40 * ((t.match(/(?=00001011101|10111010000)/g) || []).length); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { dark += m[y][x]; if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) s += 3; } return s + 10 * Math.floor(Math.abs(dark / S / S * 100 - 50) / 5); };
  const paint = k => { path.forEach(([y, x], i) => { m[y][x] = (out[i >> 3] >> 7 - i % 8 & 1) ^ +!MASK[k](y, x); }); format(k); };
  let best = 0, low = Infinity; for (let k = 0; k < 8; k++) { paint(k); const s = score(); if (s < low) { low = s; best = k; } } paint(best); return m;
}
export const qrSvg = (text, label) => { const m = qr(text), S = m.length + 8; return `<svg class="qr" viewBox="0 0 ${S} ${S}" role="img" aria-label="${label}"><path d="M0 0h${S}v${S}H0z" fill="#fff"/><path d="${m.flatMap((r, y) => r.map((c, x) => c ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')}" fill="#000"/></svg>`; };
