'use strict';

const byId = id => document.getElementById(id);
const fmt = value => value.toLocaleString('en-US');
const title = text => text[0].toUpperCase() + text.slice(1);
const form = byId('labels');
const amounts = WalletBoundary.example().outputs.map(out => fmt(out.sats));

amounts.forEach((amount, index) => {
  const group = document.createElement('fieldset');
  group.innerHTML = `<legend>${amount} sat</legend><div class="choices"></div>`;
  for (const label of ['unknown', 'inside', 'outside']) {
    const option = document.createElement('label');
    option.innerHTML = `<input type="radio" name="out${index}" value="${label}"
      ${label === 'unknown' ? 'checked' : ''}><span>${title(label)}</span>`;
    group.lastElementChild.append(option);
  }
  form.append(group);
});

function render() {
  const tx = WalletBoundary.example(form.elements.out0.value, form.elements.out1.value);
  const { answer, cases } = WalletBoundary.analyze(tx);
  const exact = answer.status === 'exact';
  byId('heading').textContent = exact ? `${fmt(cases[0].outside)} sat outside`
    : `${cases.length} possible answers`;
  byId('status').textContent = exact ? 'Exact' : 'Uncertain';
  byId('status').className = answer.status;
  byId('reason').textContent = exact ? 'Both outputs have a known label.'
    : answer.missing.length === 2 ? 'Both labels are missing. Each row fits the same amounts.'
      : `The ${amounts[answer.missing[0]]} sat output could be inside or outside.`;
  byId('rows').replaceChildren(...cases.map(row => {
    const tr = document.createElement('tr');
    for (const label of row.labels) {
      const cell = tr.insertCell();
      cell.className = label;
      cell.textContent = title(label);
    }
    tr.insertCell().textContent = fmt(row.outside);
    tr.insertCell().textContent = fmt(row.decrease);
    return tr;
  }));

  const claim = { status: 'exact', fee: 1000, missing: [], pairs: [[99000, 100000]] };
  const accepted = WalletBoundary.accepts(tx, claim);
  byId('verdict').textContent = accepted ? 'Accept.' : 'Reject.';
  byId('verdict').className = accepted ? 'yes' : 'no';
  byId('why').textContent = accepted ? 'Both outputs are outside. The fee adds another 1,000 sats.'
    : cases.some(row => row.outside === 99000)
      ? 'That amount is possible, but the labels leave other answers open.'
      : 'At least one output stays inside this wallet.';
}

form.addEventListener('change', render);
byId('reset').addEventListener('click', () => { form.reset(); render(); });
// History navigation can restore radio values after pageshow without firing change.
window.addEventListener('pageshow', () => setTimeout(render, 0));
render();
