import type { FeeConfig, MarketplaceFee, SellerTier } from "./types.js"
import { applyBps, assertCents } from "./money.js"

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
export function calculateMarketplaceFee(
  amountCents: number,
  tier: SellerTier,
  config: FeeConfig,
): MarketplaceFee {
  assertCents(amountCents, "amountCents")

  const bps = tier === "store" ? config.storeBps : config.partnerBps
  const platformFee = applyBps(amountCents, bps)
  const sellerNet = amountCents - platformFee

  return {
    totalCharge: amountCents,
    platformFee,
    sellerNet,
    bps,
    verseContribution: platformFee, // pre-ops estimate
  }
}
