import { describe, expect, test } from "bun:test"
import {
  createFeeEngine,
  createFeeEngineFromEnv,
  fees,
  calculateDonorCoversFee,
  DEFAULT_CONFIG,
  MoneyError,
} from "../src/index.js"

describe("locked 3-6-9 ladder", () => {
  test("defaults are the locked rates", () => {
    expect(DEFAULT_CONFIG.fundraiserBps).toBe(300)
    expect(DEFAULT_CONFIG.partnerBps).toBe(600)
    expect(DEFAULT_CONFIG.storeBps).toBe(900)
  })

  test("partner sale takes 6%, seller keeps 94%", () => {
    const r = fees.marketplace(5000, "partner")
    expect(r.platformFee).toBe(300)
    expect(r.sellerNet).toBe(4700)
    expect(r.bps).toBe(600)
  })

  test("launch-a-store sale takes 9%, seller keeps 91%", () => {
    const r = fees.marketplace(5000, "store")
    expect(r.platformFee).toBe(450)
    expect(r.sellerNet).toBe(4550)
    expect(r.bps).toBe(900)
  })

  test("store fee > partner fee > fundraiser fee on the same base", () => {
    const base = 10000
    const store = fees.marketplace(base, "store").platformFee
    const partner = fees.marketplace(base, "partner").platformFee
    const fundraiser = fees.donorCovers(base, { coverFee: true }).platformFee
    expect(store).toBeGreaterThan(partner)
    expect(partner).toBeGreaterThan(fundraiser)
  })
})

describe("marketplace invariants", () => {
  test("sellerNet + platformFee always reconciles to the charge", () => {
    for (const amount of [1, 99, 100, 333, 4999, 100000, 999999]) {
      for (const tier of ["partner", "store"] as const) {
        const r = fees.marketplace(amount, tier)
        expect(r.sellerNet + r.platformFee).toBe(r.totalCharge)
        expect(Number.isInteger(r.platformFee)).toBe(true)
        expect(Number.isInteger(r.sellerNet)).toBe(true)
      }
    }
  })

  test("verseContribution equals platformFee (pre-ops estimate)", () => {
    const r = fees.marketplace(12345, "partner")
    expect(r.verseContribution).toBe(r.platformFee)
  })
})

describe("donor-covers: recipient gets 100%", () => {
  test("$100 gift, donor covers — recipient nets exactly $100", () => {
    const r = fees.donorCovers(10000, { coverFee: true })
    expect(r.recipientNet).toBe(10000)
    expect(r.platformFee).toBe(300) // 3%
    // total - processing - platformFee === recipient
    expect(r.totalCharge - r.estimatedProcessing - r.platformFee).toBe(r.recipientNet)
  })

  test("recipient is never shorted across a wide range of gifts", () => {
    for (let gift = 100; gift <= 500000; gift += 137) {
      const r = fees.donorCovers(gift, { coverFee: true })
      // The core guarantee: recipient receives the full gift.
      expect(r.recipientNet).toBe(gift)
      // And the processor's real cut on the captured total is fully covered.
      const realProcessorCut =
        Math.round((r.totalCharge * DEFAULT_CONFIG.processorPercentBps) / 10000) +
        DEFAULT_CONFIG.processorFlatCents
      expect(r.totalCharge - realProcessorCut).toBeGreaterThanOrEqual(gift + r.platformFee)
    }
  })

  test("gross-up is minimal — one cent cheaper would short someone", () => {
    const r = fees.donorCovers(10000, { coverFee: true })
    const cheaper = r.totalCharge - 1
    const cutOnCheaper =
      Math.round((cheaper * DEFAULT_CONFIG.processorPercentBps) / 10000) +
      DEFAULT_CONFIG.processorFlatCents
    expect(cheaper - cutOnCheaper).toBeLessThan(r.giftAmount + r.platformFee)
  })
})

describe("donor does NOT cover fees", () => {
  test("donor pays exactly the gift; fees come out of it", () => {
    const r = fees.donorCovers(10000, { coverFee: false })
    expect(r.totalCharge).toBe(10000)
    expect(r.recipientNet).toBe(10000 - r.platformFee - r.estimatedProcessing)
    expect(r.recipientNet).toBeLessThan(10000)
  })
})

describe("integer-cents guardrail", () => {
  test("floating-point dollars are rejected", () => {
    expect(() => fees.marketplace(50.5, "partner")).toThrow(MoneyError)
    expect(() => fees.donorCovers(99.99, { coverFee: true })).toThrow(MoneyError)
  })

  test("negative amounts are rejected", () => {
    expect(() => fees.marketplace(-100, "store")).toThrow(MoneyError)
  })

  test("zero gift is a clean no-op", () => {
    const r = fees.donorCovers(0, { coverFee: true })
    expect(r).toMatchObject({
      recipientNet: 0,
      totalCharge: 0,
      platformFee: 0,
    })
  })
})

describe("config injection", () => {
  test("overrides replace only the named rates", () => {
    const promo = createFeeEngine({ partnerBps: 0 }) // 0% launch-week promo
    expect(promo.marketplace(5000, "partner").platformFee).toBe(0)
    // untouched rates keep the locked defaults
    expect(promo.marketplace(5000, "store").platformFee).toBe(450)
  })

  test("invalid config is rejected at construction", () => {
    expect(() => createFeeEngine({ partnerBps: 6.5 })).toThrow(MoneyError)
  })
})

describe("display rates", () => {
  test("labels and copy match the ladder", () => {
    expect(fees.rate("marketplace", "partner").label).toBe("6% PARTNER FEE")
    expect(fees.rate("marketplace", "store").label).toBe("9% LAUNCH-A-STORE FEE")
    expect(fees.rate("fundraiser").description).toBe("donor covers it. you get 100%.")
  })
})

describe("createFeeEngineFromEnv", () => {
  test("reads bare server var names", () => {
    const e = createFeeEngineFromEnv({
      PLATFORM_FEE_BPS_PARTNER: "600",
      PLATFORM_FEE_BPS_STORE: "900",
      PLATFORM_FEE_BPS_FUNDRAISER: "300",
    })
    expect(e.marketplace(5000, "partner").platformFee).toBe(300)
    expect(e.marketplace(5000, "store").platformFee).toBe(450)
  })

  test("reads NEXT_PUBLIC_-prefixed names when publicPrefix set", () => {
    const env = {
      NEXT_PUBLIC_PLATFORM_FEE_BPS_PARTNER: "0", // 0% promo
      PLATFORM_FEE_BPS_PARTNER: "600", // bare name must be ignored
    }
    const e = createFeeEngineFromEnv(env, { publicPrefix: true })
    expect(e.marketplace(5000, "partner").platformFee).toBe(0)
  })

  test("unset / blank vars fall back to locked 3-6-9 defaults", () => {
    const e = createFeeEngineFromEnv({ PLATFORM_FEE_BPS_PARTNER: "" })
    expect(e.config.partnerBps).toBe(DEFAULT_CONFIG.partnerBps)
    expect(e.config.storeBps).toBe(DEFAULT_CONFIG.storeBps)
    expect(e.config.fundraiserBps).toBe(DEFAULT_CONFIG.fundraiserBps)
  })

  test("explicit overrides win over env", () => {
    const e = createFeeEngineFromEnv(
      { PLATFORM_FEE_BPS_STORE: "900" },
      { overrides: { storeBps: 1000 } },
    )
    expect(e.config.storeBps).toBe(1000)
  })

  test("empty env is entirely default", () => {
    const e = createFeeEngineFromEnv({})
    expect(e.config).toEqual(DEFAULT_CONFIG)
  })
})

describe("standalone functions mirror the engine", () => {
  test("calculateDonorCoversFee matches fees.donorCovers", () => {
    const a = calculateDonorCoversFee(25000, { coverFee: true }, DEFAULT_CONFIG)
    const b = fees.donorCovers(25000, { coverFee: true })
    expect(a).toEqual(b)
  })
})
