import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, selfTest, CASES, EU, SOURCES, KINDS, isEU } from '../public/rules.js';

test('every self-test case passes', () => {
  const r = selfTest();
  assert.deepEqual(r.failed, []);
  assert.equal(r.passed, CASES.length);
});

test('standard rates as of 2026-10-19 (TEDB)', () => {
  assert.equal(Object.keys(EU).length, 27);
  const exp = { DE: 19, AT: 20, FR: 20, FI: 25.5, EE: 24, RO: 21, SK: 23, HU: 27, LU: 17, MT: 18, IE: 23, PT: 23, NL: 21 };
  for (const [c, v] of Object.entries(exp)) assert.equal(EU[c][0], v, c);
});

test('every combination returns a verdict, a note unless "check", and known sources', () => {
  const sellers = [...Object.keys(EU), 'GB'];
  const clients = [...Object.keys(EU), 'GB', 'XX'];
  let n = 0;
  for (const seller of sellers) for (const client of clients) for (const b2b of [true, false])
    for (const kind of KINDS) for (const small of [false, true]) for (const under10k of [false, true]) {
      const r = decide({ seller, client, b2b, kind, small, under10k });
      n++;
      assert.ok(['charge', 'reverse', 'none', 'zero', 'check'].includes(r.verdict));
      if (r.verdict !== 'check') {
        assert.ok(r.note && r.note.en && r.note.de, `${seller}>${client} ${kind}`);
        assert.equal(typeof r.rate, 'number');
      }
      if (r.verdict === 'charge') assert.ok(r.rate > 0);
      if (r.reverseCharge) assert.ok(r.verdict !== 'charge');
      for (const k of r.refs) assert.ok(SOURCES[k], k);
      // German invoice note for reverse charge must contain the § 14a Abs. 5 UStG wording
      if (r.verdict === 'reverse') assert.match(r.note.de, /Steuerschuldnerschaft des Leistungsempfängers/);
      if (r.verdict === 'reverse') assert.match(r.note.en, /Reverse charge/);
      // cross-border EU B2B always asks for the VIES check
      if (b2b && isEU(seller) && isEU(client) && seller !== client && kind !== 'special') assert.equal(r.vatIdCheck, 'vies');
    }
  assert.equal(n, 28 * 29 * 2 * 5 * 4);
});

test('Kleinunternehmer note wording (§ 19 UStG)', () => {
  const r = decide({ seller: 'DE', client: 'DE', b2b: true, kind: 'consulting', small: true });
  assert.equal(r.note.de, 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.');
});
