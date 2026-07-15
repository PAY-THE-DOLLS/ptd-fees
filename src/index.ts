/**
 * @ptd/fees — PAY THE DØLLS™ 3-6-9 fee engine.
 *
 * The single source of truth for marketplace, launch-a-store, and donor-covers
 * fundraiser math. All amounts are integer cents. Rates are injected as config,
 * so the API and the storefront share identical math while sourcing rates from
 * their own environment.
 *
 *   import { fees } from "@ptd/fees"
 *   fees.marketplace(5000, "partner")          // → 6% fee
 *   fees.donorCovers(10000, { coverFee: true }) // → recipient nets $100
 *
 *   import { createFeeEngine } from "@ptd/fees"
 *   const fees = createFeeEngine({ partnerBps: 600 })
 */

export { createFeeEngine, fees, DEFAULT_CONFIG } from "./engine.js"
export type { FeeEngine } from "./engine.js"
export { createFeeEngineFromEnv } from "./env.js"
export type { EnvLike, FromEnvOptions } from "./env.js"
export { calculateMarketplaceFee } from "./marketplace.js"
export { calculateDonorCoversFee } from "./donor-covers.js"
export { assertCents, assertBps, applyBps, formatMoney, MoneyError } from "./money.js"
export type {
  FeeConfig,
  FeeRate,
  MarketplaceFee,
  DonorCoversFee,
  SellerTier,
  TransactionType,
} from "./types.js"
