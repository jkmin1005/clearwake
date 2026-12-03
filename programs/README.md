# Clearwake programs

`clearwake-math` is the tested aggregation crate (`cargo test`, no devnet SOL). The deployed program is `programs/clearwake`: oracle, pool, distribution gate, and the Token-2022 transfer hook in one binary so the rent fits in 5 SOL. Program id `HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w`. The older `mrv-oracle`, `kyc-hook`, and `equipment-pool` crates are the earlier split and are not what is on devnet.

# Clearwake Anchor programs (sketch)

These programs are not implemented and not deployed. They are the on-chain shape the demo is standing in for. The MRV math already lives in `lib/oracle.ts`. That module is the reference: same constants, same status rules, no I/O. A later `mrv_oracle` program should call the same steps rather than invent a second formula.

## Shared constants

Copied from `lib/oracle.ts`.

| Name | Value | Meaning |
| --- | --- | --- |
| `MIN_PUBLISHERS` | 3 | Below this the window is `pending`. |
| `MAD_CONSISTENCY` | 1.4826 | Scales MAD to a normal-consistent sigma. |
| `OUTLIER_K` | 3 | A point farther than `K × scaledMad` from the median is an outlier. |
| `MAX_CI_HALF_WIDTH_RATIO` | 0.15 | Hold when the 95% half-width exceeds 15% of the median. |
| `MAD_ZERO_FLOOR_T` | 1 | When MAD is 0, ignore departures of 1 tCO2 or less. |
| `MAD_ZERO_RELATIVE_FLOOR` | 0.05 | When MAD is 0, also ignore departures within 5% of the median. |

Publishers, in fixed order: onboard sensor, AIS-derived, verifier, ship-data firm.

## 1. `kyc_registry`

Records which wallets may hold a pool token.

- Accounts: `Registry`, `InvestorRecord { wallet, status, verified_at }`.
- Instructions: `register_investor`, `revoke`, `is_verified` (read).
- The demo does not perform KYC. The wallet button is a local sample address.

## 2. Token-2022 transfer hook

Pool mints are Token-2022 tokens with a transfer hook.

- `ExtraAccountMetaList` points at the KYC registry.
- `execute` rejects a transfer when the recipient has no active `InvestorRecord`.
- Mint and burn by the pool authority are exempt, so deposits and redemptions are not blocked by the hook.
- The demo never sends a transfer.

## 3. `equipment_pool`

One pool, one piece of equipment, one carbon switch.

- Equipment: rotor sail, shore power, ESS, or scrubber (comparison only).
- `carbon_mode`: `Allowance` xor `Credit` xor `None`. A pool never turns on both carbon paths. Scrubber pools are `None`: lease income only. Scrubbers can cut SOx and, per ICCT, can raise CO2 by about 2%, so they carry no carbon claim.
- `regime`: `EuEts`, `KEts`, or `None`. SEA ZHOUSHAN (IMO 9844112, Brazil–China) is an allowance-shaped pool whose realized savings are 0 because the route is outside both schemes.
- Vault: USDC in, pool tokens out, at the posted sample price.
- `paused`: set by the oracle when the latest distributable window is `hold`. While paused, the distributor no-ops. The token still represents the lease claim.

Instructions: `init_pool`, `deposit`, `set_pause`.

Investors do not receive allowance tokens or carbon-credit tokens.

## 4. `cashflow_distributor`

Pays USDC, pro-rata to pool token holders.

- `crank_lease`: lease receivables. No-op while `pool.paused`.
- `crank_allowance_savings`: only if `carbon_mode == Allowance`, the window is `verified`, and the realized savings amount is greater than 0. A Brazil–China window can verify and still pay 0 on this crank.
- `crank_credit_share`: only if `carbon_mode == Credit`, the window is `verified`, and credits for that window were actually issued and sold. The payment is a share of sale proceeds, not the credit itself.
- Hold pauses the lease crank and the carbon crank together. The claim remains; that window does not pay.

## 5. `mrv_oracle`

Pyth-like, four publishers, one window per ship per month.

1. `submit(report, publisher, tonnes)`.
2. Fewer than 3 submissions → `pending`. Do not pay.
3. Median and MAD of the window.
4. Outlier if `|value − median| > OUTLIER_K × 1.4826 × MAD`. When MAD is 0, use the floor above so rounding does not pause a pool.
5. Republish median and a 95% Student-t interval from the inliers only. `df = n − 1`, standard error = `scaledMad / sqrt(n)`.
6. `hold` if any outlier was removed, fewer than 3 inliers remain, the inlier median is not positive, or the interval is wider than the ratio above. Two opposite spikes can inflate MAD and dodge the outlier test; the interval rule still holds the window.
7. Otherwise `verified`, and the distributor may release.

`set_pause` on the equipment pool follows `hold`.

The demo button "이상값 주입" is this rule with one onboard reading moved out of band. "초기화" restores the original submissions. Both run in `lib/oracle.ts`. Nothing is signed.
