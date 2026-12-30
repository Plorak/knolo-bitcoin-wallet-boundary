'use strict';

// Same implementation in a file:// browser demo and in Node.
const WalletBoundary = (() => {
  function example(first = 'unknown', second = 'unknown') {
    return {
      input: { sats: 100000, label: 'inside' },
      outputs: [{ sats: 70000, label: first }, { sats: 29000, label: second }]
    };
  }

  function amount(value) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new RangeError('Expected positive integer satoshis within safe range');
    }
    return value;
  }

  function analyze({ input, outputs }) {
    if (input?.label !== 'inside' || !Array.isArray(outputs) || outputs.length !== 2) {
      throw new TypeError('Expected one known wallet input and two outputs');
    }
    const total = amount(input.sats);
    const fee = total - amount(outputs[0].sats) - amount(outputs[1].sats);
    if (fee < 0) throw new RangeError('Outputs exceed input');

    const missing = [];
    const choices = outputs.map(({ label = 'unknown' }, index) => {
      if (label === 'inside' || label === 'outside') return [label];
      if (label !== 'unknown') throw new TypeError('Invalid output label');
      missing.push(index);
      return ['inside', 'outside'];
    });
    const cases = [];
    for (const a of choices[0]) {
      for (const b of choices[1]) {
        const outside = (a === 'outside' ? outputs[0].sats : 0)
          + (b === 'outside' ? outputs[1].sats : 0);
        cases.push({ labels: [a, b], outside, decrease: outside + fee });
      }
    }
    cases.sort((a, b) => a.outside - b.outside);
    // Equal-sized outputs can give two explanations for the same pair.
    const pairs = cases.filter((row, i) => !i || row.outside !== cases[i - 1].outside)
      .map(({ outside, decrease }) => [outside, decrease]);
    const status = pairs.length === 1 ? 'exact' : 'ambiguous';
    return { answer: { status, fee, missing, pairs }, cases };
  }

  // Strict JSON response contract. Reject extra claims as well as missing pairs.
  function accepts(fixture, candidate) {
    const { answer } = analyze(fixture);
    return candidate !== null && typeof candidate === 'object'
      && Object.keys(candidate).length === Object.keys(answer).length
      && Object.entries(answer).every(([key, value]) => Object.hasOwn(candidate, key)
        && JSON.stringify(candidate[key]) === JSON.stringify(value));
  }

  return { example, analyze, accepts };
})();
if (typeof module !== 'undefined') module.exports = WalletBoundary;
