/**
 * PAY THE DØLLS™ — fee engine types.
 *
 * Every monetary value in this package is an integer number of **cents**.
 * Never pass or return floating-point dollars. Never use floats for a final
 * amount — floats appear only as an internal estimate that is immediately
 * corrected back to integer cents (see donor-covers gross-up).
 */
/** Which marketplace tier a seller is on. */
type SellerTier = "partner" | "store";
/** The kind of transaction being priced. */
type TransactionType = "marketplace" | "fundraiser";
/**
 * All rates the engine needs, as integer basis points (1% = 100 bps) and
 * integer cents. Injected at the app boundary — the package never reads
 * `process.env` itself, so the API and the storefront can source these from
 * their own (differently-named) env vars without the math ever diverging.
 */
interface FeeConfig {
    /** Fundraiser platform fee. Locked: 300 bps (3%). */
    fundraiserBps: number;
    /** Partner-brand sale platform fee. Locked: 600 bps (6%). */
    partnerBps: number;
    /** Launch-a-store sale platform fee. Locked: 900 bps (9%). */
    storeBps: number;
    /** Payment processor percentage, in bps. Stripe: 290 bps (2.9%). */
    processorPercentBps: number;
    /** Payment processor flat fee, in cents. Stripe: 30. */
    processorFlatCents: number;
}
/** Result of pricing a marketplace / launch-a-store sale. */
interface MarketplaceFee {
    /** What the buyer pays (equal to the sticker amount — fee is deducted). */
    totalCharge: number;
    /** Platform fee — this is Stripe's `application_fee_amount`. */
    platformFee: number;
    /** What the DØLL receives, before the processor's cut. */
    sellerNet: number;
    /** Basis points applied for this tier. */
    bps: number;
    /** Platform net routed to Verse Capital (pre-ops estimate = platformFee). */
    verseContribution: number;
}
/** Result of pricing a fundraiser donation. */
interface DonorCoversFee {
    /** What the recipient receives. In donor-covers mode this equals the gift. */
    recipientNet: number;
    /** The intended gift amount. */
    giftAmount: number;
    /** PTD's platform fee (3% of the gift). */
    platformFee: number;
    /** The processor's cut on the captured total. */
    estimatedProcessing: number;
    /** What the donor is actually billed. */
    totalCharge: number;
    /** Basis points applied (fundraiser tier). */
    bps: number;
    /** Platform net routed to Verse Capital (pre-ops estimate = platformFee). */
    verseContribution: number;
    /** Whether the donor covered the fees (true) or they came out of the gift. */
    coverFee: boolean;
}
/** Human-facing rate description, for receipts and "we take X%" copy. */
interface FeeRate {
    /** e.g. "6%". */
    percent: string;
    /** Basis points. */
    bps: number;
    /** Short lowercase description in ZØ voice. */
    description: string;
    /** Terse uppercase label for receipts/line items, e.g. "6% PARTNER FEE". */
    label: string;
}

/**
 * The locked 3-6-9 ladder + Stripe's standard US card rate. These are the
 * canonical defaults; a consumer may override any field via createFeeEngine().
 */
declare const DEFAULT_CONFIG: FeeConfig;
interface FeeEngine {
    /** The resolved config in use (defaults merged with any overrides). */
    readonly config: FeeConfig;
    /** Price a marketplace / launch-a-store sale. */
    marketplace(amountCents: number, tier: SellerTier): MarketplaceFee;
    /** Price a fundraiser donation. */
    donorCovers(giftCents: number, opts: {
        coverFee: boolean;
    }): DonorCoversFee;
    /** Human-facing rate description for a context (receipts, "we take X%"). */
    rate(type: TransactionType, tier?: SellerTier): FeeRate;
}
/**
 * Build a fee engine bound to a config. Each app calls this once at startup and
 * passes its own env-sourced rates:
 *
 *   // apps/api
 *   const fees = createFeeEngine({ fundraiserBps: Number(process.env.PLATFORM_FEE_BPS_FUNDRAISER) })
 *
 *   // ptd-storefront
 *   const fees = createFeeEngine({ partnerBps: Number(process.env.NEXT_PUBLIC_PLATFORM_FEE_BPS_PARTNER) })
 *
 * With no overrides you get the locked 3-6-9 defaults.
 */
declare function createFeeEngine(overrides?: Partial<FeeConfig>): FeeEngine;
/**
 * A ready-to-use engine on the locked defaults, for the common case where a
 * consumer has no env overrides. `import { fees } from "@ptd/fees"`.
 */
declare const fees: FeeEngine;

/** Anything shaped like `process.env` — a bag of string/undefined values. */
type EnvLike = Record<string, string | undefined>;
interface FromEnvOptions {
    /**
     * Read the `NEXT_PUBLIC_`-prefixed variants (for browser-exposed builds like
     * the storefront) instead of the bare server names.
     */
    publicPrefix?: boolean;
    /** Explicit overrides applied on top of whatever the env resolves to. */
    overrides?: Partial<FeeConfig>;
}
/**
 * Build a fee engine from PTD's standard env var names, sourced from a
 * passed-in env object. The package still never touches `process.env` itself —
 * the caller hands it in — so the engine stays environment-agnostic and
 * testable.
 *
 * This replaces the `Number(process.env.PLATFORM_FEE_BPS_*)` boilerplate that
 * every consumer was repeating, and removes the var-name drift (server names vs
 * `NEXT_PUBLIC_` names) that motivated this package in the first place.
 *
 *   // server (apps/api, payment provider)
 *   const fees = createFeeEngineFromEnv(process.env)
 *
 *   // storefront (client-exposed)
 *   const fees = createFeeEngineFromEnv(process.env, { publicPrefix: true })
 *
 * Unset/blank vars fall back to the locked 3-6-9 defaults.
 */
declare function createFeeEngineFromEnv(env: EnvLike, opts?: FromEnvOptions): FeeEngine;

/**
 * Price a marketplace / launch-a-store sale.
 *
 * The buyer pays the sticker amount; the platform fee is deducted from it and
 * becomes Stripe's `application_fee_amount`. The seller receives the remainder.
 *
 *   partner tier → 6% (seller keeps 94%)
 *   store   tier → 9% (seller keeps 91%)
 *
 * @param amountCents integer cents, the sticker price
 * @param tier        'partner' | 'store'
 * @param config      resolved fee config (rates in bps)
 */
declare function calculateMarketplaceFee(amountCents: number, tier: SellerTier, config: FeeConfig): MarketplaceFee;

/**
 * Price a fundraiser donation under the locked 3% donor-covers rule.
 *
 * coverFee = true  → the recipient receives 100% of the gift. The donor pays
 *                    gift + 3% platform fee + a grossed-up processor fee so that
 *                    exactly `giftAmount` survives after the processor's cut.
 *
 * coverFee = false → the donor pays exactly the gift; both the platform fee and
 *                    the processor fee come out of it, so the recipient nets less.
 *
 * @param giftCents integer cents, the intended gift
 * @param opts      { coverFee }
 * @param config    resolved fee config
 */
declare function calculateDonorCoversFee(giftCents: number, opts: {
    coverFee: boolean;
}, config: FeeConfig): DonorCoversFee;

/**
 * Integer-cents money guards. Kept tiny and dependency-free so every consumer
 * shares the exact same rounding and validation behavior.
 */
/** Thrown when a non-integer or otherwise invalid cents value reaches the engine. */
declare class MoneyError extends Error {
    constructor(message: string);
}
/**
 * Assert that a value is a valid, non-negative integer number of cents.
 * This is the guardrail against floating-point dollars leaking into fee math.
 */
declare function assertCents(value: number, label?: string): number;
/** Assert a basis-points value is a non-negative integer. */
declare function assertBps(value: number, label?: string): number;
/** `amountCents * bps / 10000`, rounded to the nearest cent (banker-free, half-up). */
declare function applyBps(amountCents: number, bps: number): number;
/**
 * Format integer cents as a USD string. Whole dollars render without decimals,
 * everything else with two. Display only — never feed the result back into math.
 */
declare function formatMoney(cents: number): string;

export { DEFAULT_CONFIG, type DonorCoversFee, type EnvLike, type FeeConfig, type FeeEngine, type FeeRate, type FromEnvOptions, type MarketplaceFee, MoneyError, type SellerTier, type TransactionType, applyBps, assertBps, assertCents, calculateDonorCoversFee, calculateMarketplaceFee, createFeeEngine, createFeeEngineFromEnv, fees, formatMoney };
