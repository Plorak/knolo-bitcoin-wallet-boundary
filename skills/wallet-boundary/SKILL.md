# Bitcoin wallet boundary | WB-1

When is the outside amount known? Use one fully wallet-owned input and two ordinary positive outputs in integer satoshis. If the input value or its ownership is missing, stop. Do not apply this rule to mixed funding.

- Fee = input value minus both output values. Reject negative fees.
- Classify each output relative to this wallet as inside, outside or unknown. Never infer ownership from size, order or address novelty.
- For each unknown, try both labels independently. Keep the known labels fixed. For every assignment, sum only outside outputs. Wallet decrease = outside sum plus fee = input minus inside sum.
- Report one exact pair only if all assignments agree. Otherwise say which labels are missing and show the distinct possible pairs with their assumptions. Keep the fee separate.
- Outside can include another wallet of the same person. Payment purpose and recipient identity remain unknown.

Source for fee and change mechanics: https://developer.bitcoin.org/devguide/transactions.html#transaction-fees-and-change
