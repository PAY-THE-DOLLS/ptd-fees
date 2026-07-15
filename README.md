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

// server code (apps/api, the payment provider) — reads PLATFORM_FEE_BPS_*
export const fees = createFeeEngineFromEnv(process.env)
```

Prefer this over hand-wiring `createFeeEngine({ partnerBps: Number(process.env…) })`
in each server consumer — it's the one place the var names live, so they can't
drift. `createFeeEngine(config)` remains available for fully explicit control.

### ⚠️ Next.js client components: use static access, not the helper

The `{ publicPrefix: true }` option exists to read `NEXT_PUBLIC_`-prefixed names,
but **do not use it in browser/client code**. Next.js only inlines
_statically-referenced_ `process.env.NEXT_PUBLIC_*` members into the client
bundle; the helper's dynamic key lookup is not inlined, so the client would
silently fall back to the locked defaults and ignore any env override. In client
components, read the vars statically:

```ts
import { createFeeEngine } from "@ptd/fees"

export const fees = createFeeEngine({
  fundraiserBps: Number(process.env.NEXT_PUBLIC_PLATFORM_FEE_BPS_FUNDRAISER || 300),
  partnerBps: Number(process.env.NEXT_PUBLIC_PLATFORM_FEE_BPS_PARTNER || 600),
  storeBps: Number(process.env.NEXT_PUBLIC_PLATFORM_FEE_BPS_STORE || 900),
})
```

(`publicPrefix` is still fine on the server — e.g. an SSR route that wants to read
the `NEXT_PUBLIC_` names from a real `process.env`.)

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
