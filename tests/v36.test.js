import test from 'node:test'; import assert from 'node:assert/strict';
import { parseBroker } from '../brokers.js';
const near = (a, b, e = .01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
// Xifres inventades.
test('els dividends dels brokers es llegeixen a part de les compres', () => {
  const a = parseBroker('Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),Withholding tax,Currency (Withholding tax),ID\nMarket buy,2026-01-05 10:00:00,US0000000001,AAA,Prova,2,50,USD,90,EUR,,,1\nDividend (Ordinary),2026-03-05 10:00:00,US0000000001,AAA,Prova,2,0.5,USD,0.77,EUR,0.15,USD,\nDeposit,2026-01-01 10:00:00,,,,,,,100,EUR,,,2');
  assert.equal(a.ops.length, 1); assert.equal(a.other, 1); assert.equal(a.divs.length, 1); near(a.divs[0].amt, .77); near(a.divs[0].tax, .15); assert.equal(a.divs[0].tc, 'USD');
  const b = parseBroker('Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate\n2026-01-05T10:00:00Z,AAA,BUY - MARKET,2,$50,$100,USD,1.1\n2026-03-05T10:00:00Z,AAA,DIVIDEND,,,$1.20,USD,1.1\n2026-03-06T10:00:00Z,AAA,DIVIDEND TAX (CORRECTION),,,$0.10,USD,1.1');
  assert.equal(b.divs.length, 1); near(b.divs[0].amt, 1.2); assert.equal(b.divs[0].ccy, 'USD'); assert.equal(b.other, 1);
});
