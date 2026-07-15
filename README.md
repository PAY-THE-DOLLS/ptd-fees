# @ptd/fees

**PAY THE DØLLS™ 3-6-9 fee engine.** The single source of truth for every fee
calculation on the platform — marketplace sales, launch-a-store sales, and
donor-covers fundraiser donations.

> Replaces the drifted in-repo copies across the platform:
> `apps/api/src/lib/fees.ts`, `ptd-storefront/lib/fees.ts`,
> `ptd-storefront/lib/campaigns/fees.ts`, and the Stripe payment provider
> (`packages/providers/payment-stripe-ptd`).

## Rules

- **The 3-6-9 ladder is locked.** 3% fundraiser · 6% partner · 9% launch-a-store.
- **All amounts are integer cents.** Floating-point dollars are rejected at the
  boundary (`MoneyError`). Convert with `Math.round(dollars * 100)` first.
- **Donor covers → recipient gets 100%.** The gross-up is computed on the *total
  captured*, not the subtotal, and verified to the cent so the recipient is never
  shorted.
- **100% of platform net → Verse Capital** (`verseContribution`).

## Install

Consumed as a versioned Git dependency (no registry required):

```jsonc
// package.json of apps/api and ptd-storefront
{
  "dependencies": {
    "@ptd/fees": "github:PAY-THE-DOLLS/ptd-fees#v0.1.0"
  }
}
```

The package builds itself on install via its `prepare` script.

## Use

```ts
import { fees } from "@ptd/fees"

fees.marketplace(5000, "partner")           // 6% → { platformFee: 300, sellerNet: 4700, ... }
fees.marketplace(5000, "store")             // 9% → { platformFee: 450, sellerNet: 4550, ... }
fees.donorCovers(10000, { coverFee: true }) // recipient nets exactly 10000
fees.rate("marketplace", "store").label     // "9% LAUNCH-A-STORE FEE"
```

### Injecting rates from the environment

The package never reads `process.env` itself — the caller hands the env in, so
the engine stays environment-agnostic and testable. Use `createFeeEngineFromEnv`
to skip the boilerplate and read PTD's standard var names (unset/blank vars fall
back to the locked 3-6-9 defaults):

```ts
import { createFeeEngineFromEnv } from "@ptd/fees"

// server (apps/api, payment provider) — reads PLATFORM_FEE_BPS_*
export const fees = createFeeEngineFromEnv(process.env)

// storefront (client-exposed) — reads NEXT_PUBLIC_PLATFORM_FEE_BPS_*
export const fees = createFeeEngineFromEnv(process.env, { publicPrefix: true })
```

Prefer this over hand-wiring `createFeeEngine({ partnerBps: Number(process.env…) })`
in each consumer — it's the one place the var names live, so they can't drift.
`createFeeEngine(config)` remains available for fully explicit control.

## Develop

```bash
bun install
bun test          # invariant + golden-master suite
bun run build     # emits dist/ (ESM + CJS + .d.ts)
bun run typecheck
```

## Behavior change vs. the old copies

The old `apps/api` `calculateDonorCoversFee` charged the processor percentage on
the *subtotal* (gift + platform fee) rather than the *total captured*, which
**undercharged and left the recipient with slightly less than 100%**. This
package fixes that with a verified gross-up. Reconcile any stored/expected
totals against the new numbers when you cut over the API.
