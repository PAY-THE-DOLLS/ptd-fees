/**
 * PAY THE DØLLS™ — fee engine types.
 *
 * Every monetary value in this package is an integer number of **cents**.
 * Never pass or return floating-point dollars. Never use floats for a final
 * amount — floats appear only as an internal estimate that is immediately
 * corrected back to integer cents (see donor-covers gross-up).
 */

/** Which marketplace tier a seller is on. */
export type SellerTier = "partner" | "store"

/** The kind of transaction being priced. */
export type TransactionType = "marketplace" | "fundraiser"

/**
 * All rates the engine needs, as integer basis points (1% = 100 bps) and
 * integer cents. Injected at the app boundary — the package never reads
 * `process.env` itself, so the API and the storefront can source these from
 * their own (differently-named) env vars without the math ever diverging.
 */
export interface FeeConfig {
  /** Fundraiser platform fee. Locked: 300 bps (3%). */
  fundraiserBps: number
  /** Partner-brand sale platform fee. Locked: 600 bps (6%). */
  partnerBps: number
  /** Launch-a-store sale platform fee. Locked: 900 bps (9%). */
  storeBps: number
  /** Payment processor percentage, in bps. Stripe: 290 bps (2.9%). */
  processorPercentBps: number
  /** Payment processor flat fee, in cents. Stripe: 30. */
  processorFlatCents: number
}

/** Result of pricing a marketplace / launch-a-store sale. */
export interface MarketplaceFee {
  /** What the buyer pays (equal to the sticker amount — fee is deducted). */
  totalCharge: number
  /** Platform fee — this is Stripe's `application_fee_amount`. */
  platformFee: number
  /** What the DØLL receives, before the processor's cut. */
  sellerNet: number
  /** Basis points applied for this tier. */
  bps: number
  /** Platform net routed to Verse Capital (pre-ops estimate = platformFee). */
  verseContribution: number
}

/** Result of pricing a fundraiser donation. */
export interface DonorCoversFee {
  /** What the recipient receives. In donor-covers mode this equals the gift. */
  recipientNet: number
  /** The intended gift amount. */
  giftAmount: number
  /** PTD's platform fee (3% of the gift). */
  platformFee: number
  /** The processor's cut on the captured total. */
  estimatedProcessing: number
  /** What the donor is actually billed. */
  totalCharge: number
  /** Basis points applied (fundraiser tier). */
  bps: number
  /** Platform net routed to Verse Capital (pre-ops estimate = platformFee). */
  verseContribution: number
  /** Whether the donor covered the fees (true) or they came out of the gift. */
  coverFee: boolean
}

/** Human-facing rate description, for receipts and "we take X%" copy. */
export interface FeeRate {
  /** e.g. "6%". */
  percent: string
  /** Basis points. */
  bps: number
  /** Short lowercase description in ZØ voice. */
  description: string
  /** Terse uppercase label for receipts/line items, e.g. "6% PARTNER FEE". */
  label: string
}
