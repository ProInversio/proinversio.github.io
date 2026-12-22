import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { VERSION } from '../config.js'; import { parseEur, parseNum } from '../core.js';
test('el service worker desa tots els fitxers de la versió publicada', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'); assert.ok(sw.includes(`'proinvest-${VERSION}'`), 'la memòria cau i VERSION han de coincidir');
  for (const f of fs.readdirSync(new URL('..', import.meta.url))) if (/\.(js|css)$/.test(f) && f !== 'sw.js') assert.ok(sw.includes(`'${f}'`), f);
});
test('els milers amb punt no es llegeixen com a decimals', () => {
  assert.equal(parseEur('1.000'), 1000); assert.equal(parseEur('20.000 €'), 20000); assert.equal(parseEur('1.234.567'), 1234567); assert.equal(parseEur('1.234,5'), 1234.5); assert.equal(parseEur('12.5'), 12.5); assert.equal(parseEur('50'), 50); assert.equal(parseNum('13.111'), 13.111);
});
