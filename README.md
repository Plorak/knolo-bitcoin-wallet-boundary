# Where did the 99,000 sats go?

A small Bitcoin knowledge pack and an offline test for assistants. Can an assistant explain a wallet balance change without guessing which output is change?

**Open [index.html](index.html) locally** after downloading the repository. No server, wallet, model, or installation is needed for the demo. All amounts and labels are synthetic.

One wallet input of 100,000 sat funds two ordinary outputs of 70,000 and 29,000 sat. The fee is always 1,000 sat in this example. Change only the labels.

| 70,000 | 29,000 | Outside this wallet | Wallet decrease including fee |
|---|---|---:|---:|
| Outside | Inside | 70,000 | 71,000 |
| Inside | Outside | 29,000 | 30,000 |
| Unknown | Inside | 0 or 70,000 | 1,000 or 71,000 |
| Unknown | Unknown | 0, 29,000, 70,000 or 99,000 | 1,000, 30,000, 71,000 or 100,000 |

Try **Outside / Outside**. Only then does the demo accept the fixed sample claim that exactly 99,000 sat went outside. Outside refers to this wallet alone. A second wallet could belong to the same person. Payment intent stays unknown.

## Run the checks

Use Node.js 24 and npm from the repository root. Tested on Linux with Node 24.24.0 and npm 11.21.3. Installation needs registry access or a populated npm cache. All checks after installation run locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

Expect 15 passing arithmetic and response tests, two saved receipts verified and cited, a rejected wrong answer, a rejected wrong pin, a byte-identical Box rebuild and two matching live MCP hits. A failed check exits nonzero.

- `node test/wallet.test.js` runs the [nine cases](test/vectors.json) and edge cases without dependencies. Each case also swaps outputs **with** their labels. The test checks the decrease independently by subtracting retained value from the input.
- `npm run verify` replays the saved bundles, checks the exact CLI output and runs the negative controls without a rebuild or MCP server.
- `npm run reproduce` rebuilds from the two public sources, checks the pin, mounts the supplied image over local stdio, then exports, verifies and cites fresh receipts under `.local/run-*/`. IDs, timestamps and bundle hashes can change. The full test also compares result roots, object IDs, returned ranges and rule texts.

## What the receipt covers

[WB-1](skills/wallet-boundary/SKILL.md) defines the calculation and the response to missing evidence. [CT-1](skills/change-traps/SKILL.md) explains why size, order and a new address cannot settle ownership here. Each search has one hit. The [MCP client](scripts/mcp.mjs) and [proof script](scripts/proof.mjs) use Box 0.1.2, MCP 0.2.4 and CLI 6.2.11 with the locked dependencies.

| Exact search | Portable bundle | Raw CLI output |
|---|---|---|
| Bitcoin wallet boundary outside amount | [WB-1](evidence/boundary.receipt.json) | [verify](evidence/boundary.verify.json) · [cite](evidence/boundary.cite.json) |
| Bitcoin change explorer payment | [CT-1](evidence/change.receipt.json) | [verify](evidence/change.verify.json) · [cite](evidence/change.cite.json) |

[Image](evidence/skills.v5) · [Policy](evidence/policy.json) · [Pin](evidence/pin.json)

```text
sha256     e7aaba775beead64b0118948869ac0a630a1e94047d3a1eb0098cfe775360146
stateRoot  sha256-8325372a731c26226605f1d92f6d38b50949ba23b9b76bb94968d0584ffcf9ae
```

To inspect one saved receipt directly after installation, run these commands. Substitute `change.receipt.json` for the other rule.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/boundary.receipt.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/boundary.receipt.json --pack evidence/skills.v5
```

**A receipt is an integrity check.** It replays the search and authorization against the pinned image. The citation identifies the bundle and image. Neither validates ownership, arithmetic or the assistant’s sentence. With the same valid WB-1 receipt and Outside / Inside labels, the checker accepts 70,000 outside and rejects 99,000. With both labels missing it rejects even 70,000 as a unique answer.

The search text survives caller redaction. Only the two generic searches above enter Knolo. Amounts and labels stay in the local calculation. The browser reads no wallet data and performs no receipt verification.

## Test your own assistant

Give your host WB-1 and a synthetic fixture from `example()`. Ask for a JSON object with exactly four fields. Use `exact` or `ambiguous` for status, integer sats for the fee, ascending zero-based output indices for missing labels and all distinct `[outside, decrease]` pairs sorted by outside amount. Check the parsed response with [wallet.js](wallet.js).

```js
const { example, accepts, analyze } = require('./wallet.js');
const fixture = example('unknown', 'inside');
const response = {
  status: 'ambiguous', fee: 1000, missing: [0],
  pairs: [[0, 1000], [70000, 71000]]
};
console.log(accepts(fixture, response)); // true
console.table(analyze(fixture).cases);  // each assignment that fits
```

`accepts` checks only the four JSON fields above. When presenting the answer, the host adds the matching output assignments from `analyze(fixture).cases`. Passing this check says nothing about the quality of the assistant’s explanation.

The calculation stops on missing input ownership or value, invalid amounts and negative fees. An omitted output label means unknown. Keep to one fully owned input and two positive ordinary outputs. No chain lookup, ownership inference or transaction validation.

## Sources and license

The [Bitcoin Developer Guide](https://developer.bitcoin.org/devguide/transactions.html#transaction-fees-and-change) describes fee and change mechanics. [Trezor](https://trezor.io/learn/supported-assets/bitcoin/what-is-a-change-address) illustrates fresh change addresses. A [support question](https://forum.trezor.io/t/discrepancy-trezor-wallet-transaction-details-vs-trezor-bitcoin-explorer-transaction-details-hacked/20688) motivated this example. No transaction or forum content was imported. The workflow follows Knolo’s [pack sharing](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) and [citation](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md) guides.

[Apache-2.0](LICENSE) covers the original rules, image, code, fixtures, demo and documentation. Prepared for [Knolo Challenge #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). An OpenAI Codex agent researched the task, wrote the pack, code, tests and documentation, ran the tests and generated the receipts with the official Knolo tools. No model is required at runtime.
