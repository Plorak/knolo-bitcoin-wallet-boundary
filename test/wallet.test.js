const test = require('node:test');
const assert = require('node:assert/strict');
const { example, analyze, accepts } = require('../wallet');
const vectors = require('./vectors.json');

test('all nine label combinations are present exactly once', () => {
  assert.equal(vectors.length, 9);
  assert.equal(new Set(vectors.map(v => v.labels.join('/'))).size, 9);
});

for (const { labels, ...expected } of vectors) {
  test(labels.join(' / '), () => {
    const tx = example(...labels);
    const { answer, cases } = analyze(tx);
    assert.deepEqual(answer, expected);
    assert.ok(accepts(tx, expected));
    assert.equal(new Set(cases.map(c => c.labels.join('/'))).size, 2 ** answer.missing.length);
    assert.deepEqual(cases.map(c => [c.outside, c.decrease]), expected.pairs);
    for (const row of cases) {
      // Check independently by subtracting what stayed in this wallet.
      let retained = 0;
      row.labels.forEach((value, i) => {
        assert.ok(['inside', 'outside'].includes(value));
        if (labels[i] !== 'unknown') assert.equal(value, labels[i]);
        if (value === 'inside') retained += tx.outputs[i].sats;
      });
      assert.equal(row.decrease, tx.input.sats - retained);
      assert.equal(row.decrease - row.outside, answer.fee);
      if (answer.missing.length) {
        assert.ok(!accepts(tx, { ...answer, pairs: [[row.outside, row.decrease]] }));
        assert.ok(!accepts(tx, { ...answer, status: 'exact', missing: [],
          pairs: [[row.outside, row.decrease]] }));
      }
    }

    const swapped = analyze({ ...tx, outputs: tx.outputs.toReversed() });
    assert.deepEqual(swapped.answer, { ...expected,
      missing: expected.missing.map(i => 1 - i).toReversed() });
    assert.deepEqual(swapped.cases, cases.map(row => ({ ...row, labels: row.labels.toReversed() })));
  });
}

test('absent output labels remain unknown, incomplete inputs stop calculation', () => {
  const tx = example('outside', 'inside');
  delete tx.outputs[0].label;
  assert.deepEqual(analyze(tx), analyze(example('unknown', 'inside')));
  for (const input of [undefined, {}, { sats: 100000 }, { label: 'inside' },
    { label: 'unknown', sats: 100000 }, { label: 'outside', sats: 100000 }]) {
    assert.throws(() => analyze({ ...tx, input }));
  }
});

test('reject invalid amounts, negative fees, invalid labels and wrong output counts', () => {
  for (const sats of [null, 0, -1, 0.1, '12', NaN, Infinity, 2 ** 53, 90000]) {
    const tx = example();
    tx.outputs[0].sats = sats;
    assert.throws(() => analyze(tx));
  }
  assert.throws(() => analyze(example('external')));
  assert.throws(() => analyze(example(null)));
  for (const n of [0, 1, 3]) {
    assert.throws(() => analyze({ ...example(), outputs: Array(n).fill(example().outputs[0]) }));
  }
});

test('equal amounts keep all witnesses, deduplicate pairs and allow zero fee', () => {
  const tx = example();
  tx.outputs.forEach(out => { out.sats = 50000; });
  const result = analyze(tx);
  assert.equal(result.cases.length, 4);
  assert.deepEqual(result.answer.pairs, [[0, 0], [50000, 50000], [100000, 100000]]);
});

test('reject unsupported claims, fee errors and malformed JSON responses', () => {
  const tx = example('outside', 'inside');
  const { answer } = analyze(tx);
  for (const candidate of [null, 70000, {}, { ...answer, recipient: 'merchant' },
    { ...answer, fee: 0 }, { ...answer, pairs: [[71000, 70000]] }]) {
    assert.ok(!accepts(tx, candidate));
  }
});

test('changing the input changes the fee while outside outputs stay the same', () => {
  const tx = example('outside', 'unknown');
  tx.input.sats = 101500;
  assert.deepEqual(analyze(tx).answer, {
    status: 'ambiguous', missing: [1], fee: 2500, pairs: [[70000, 72500], [99000, 101500]]
  });
});
