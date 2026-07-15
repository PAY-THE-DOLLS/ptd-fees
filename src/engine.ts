import type {
  DonorCoversFee,
  FeeConfig,
  FeeRate,
  MarketplaceFee,
  SellerTier,
  TransactionType,
} from "./types.js"
import { assertBps, assertCents } from "./money.js"
import { calculateMarketplaceFee } from "./marketplace.js"
import { calculateDonorCoversFee } from "./donor-covers.js"

/**
 * The locked 3-6-9 ladder + Stripe's standard US card rate. These are the
 * canonical defaults; a consumer may override any field via createFeeEngine().
 */
export const DEFAULT_CONFIG: FeeConfig = {
  fundraiserBps: 300, // 3%
  partnerBps: 600, // 6%
  storeBps: 900, // 9%
  processorPercentBps: 290, // Stripe 2.9%
  processorFlatCents: 30, // Stripe 30¢
}

function resolveConfig(overrides?: Partial<FeeConfig>): FeeConfig {
  const config = { ...DEFAULT_CONFIG, ...overrides }
  assertBps(config.fundraiserBps, "fundraiserBps")
  assertBps(config.partnerBps, "partnerBps")
  assertBps(config.storeBps, "storeBps")
  assertBps(config.processorPercentBps, "processorPercentBps")
  assertCents(config.processorFlatCents, "processorFlatCents")
  return config
}

export interface FeeEngine {
  /** The resolved config in use (defaults merged with any overrides). */
  readonly config: FeeConfig
  /** Price a marketplace / launch-a-store sale. */
  marketplace(amountCents: number, tier: SellerTier): MarketplaceFee
  /** Price a fundraiser donation. */
  donorCovers(giftCents: number, opts: { coverFee: boolean }): DonorCoversFee
  /** Human-facing rate description for a context (receipts, "we take X%"). */
  rate(type: TransactionType, tier?: SellerTier): FeeRate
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
export function createFeeEngine(overrides?: Partial<FeeConfig>): FeeEngine {
  const config = resolveConfig(overrides)

  return {
    config,
    marketplace: (amountCents, tier) => calculateMarketplaceFee(amountCents, tier, config),
    donorCovers: (giftCents, opts) => calculateDonorCoversFee(giftCents, opts, config),
    rate: (type, tier) => describeRate(config, type, tier),
  }
}

function describeRate(config: FeeConfig, type: TransactionType, tier?: SellerTier): FeeRate {
  if (type === "fundraiser") {
    return {
      percent: `${config.fundraiserBps / 100}%`,
      bps: config.fundraiserBps,
      description: "donor covers it. you get 100%.",
      label: `${config.fundraiserBps / 100}% DONOR-COVERS`,
    }
  }

  const resolvedTier: SellerTier = tier ?? "partner"
  const bps = resolvedTier === "store" ? config.storeBps : config.partnerBps
  const pct = bps / 100

  return {
    percent: `${pct}%`,
    bps,
    description:
      resolvedTier === "partner"
        ? `partner-brand sale. you keep ${100 - pct}%.`
        : `launch-a-store sale. you keep ${100 - pct}%.`,
    label: resolvedTier === "partner" ? `${pct}% PARTNER FEE` : `${pct}% LAUNCH-A-STORE FEE`,
  }
}

/**
 * A ready-to-use engine on the locked defaults, for the common case where a
 * consumer has no env overrides. `import { fees } from "@ptd/fees"`.
 */
export const fees: FeeEngine = createFeeEngine()
