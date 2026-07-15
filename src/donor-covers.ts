import type { DonorCoversFee, FeeConfig } from "./types.js"
import { applyBps, assertCents } from "./money.js"

/** Processor's cut on a captured total: round(total * pct) + flat. */
function processorFee(totalCents: number, config: FeeConfig): number {
  return applyBps(totalCents, config.processorPercentBps) + config.processorFlatCents
}

/**
 * Smallest `total` such that, after the processor takes its cut of that total,
 * at least `netTargetCents` remains.
 *
 * The closed form `total = ceil((net + flat) / (1 - pct))` is only an estimate,
 * because the processor fee is itself rounded to whole cents. We seed with the
 * closed form (float, used once, for the estimate only) and then correct up or
 * down by whole cents until the invariant holds exactly. This guarantees the
 * recipient is never shorted — the bug in the old forward calculation, which
 * charged the processor percentage on the *subtotal* instead of the *total*.
 */
function grossUpTotal(netTargetCents: number, config: FeeConfig): number {
  const pct = config.processorPercentBps / 10000
  let total = Math.ceil((netTargetCents + config.processorFlatCents) / (1 - pct))

  // Correct upward if rounding left us short.
  while (total - processorFee(total, config) < netTargetCents) {
    total += 1
  }
  // Correct downward while a cheaper total still satisfies the target (minimal overcharge).
  while (total - 1 - processorFee(total - 1, config) >= netTargetCents) {
    total -= 1
  }
  return total
}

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
export function calculateDonorCoversFee(
  giftCents: number,
  opts: { coverFee: boolean },
  config: FeeConfig,
): DonorCoversFee {
  assertCents(giftCents, "giftCents")

  const platformFee = applyBps(giftCents, config.fundraiserBps)

  if (giftCents === 0) {
    return {
      recipientNet: 0,
      giftAmount: 0,
      platformFee: 0,
      estimatedProcessing: 0,
      totalCharge: 0,
      bps: config.fundraiserBps,
      verseContribution: 0,
      coverFee: opts.coverFee,
    }
  }

  if (opts.coverFee) {
    // Everything that must survive the processor's cut: the gift + the platform fee.
    const netTarget = giftCents + platformFee
    const totalCharge = grossUpTotal(netTarget, config)
    const estimatedProcessing = totalCharge - netTarget
    return {
      recipientNet: giftCents, // recipient gets 100%
      giftAmount: giftCents,
      platformFee,
      estimatedProcessing,
      totalCharge,
      bps: config.fundraiserBps,
      verseContribution: platformFee,
      coverFee: true,
    }
  }

  // Donor pays the gift; both fees come out of it.
  const estimatedProcessing = processorFee(giftCents, config)
  return {
    recipientNet: giftCents - platformFee - estimatedProcessing,
    giftAmount: giftCents,
    platformFee,
    estimatedProcessing,
    totalCharge: giftCents,
    bps: config.fundraiserBps,
    verseContribution: platformFee,
    coverFee: false,
  }
}
