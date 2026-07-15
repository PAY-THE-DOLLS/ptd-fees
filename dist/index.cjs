"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  DEFAULT_CONFIG: () => DEFAULT_CONFIG,
  MoneyError: () => MoneyError,
  applyBps: () => applyBps,
  assertBps: () => assertBps,
  assertCents: () => assertCents,
  calculateDonorCoversFee: () => calculateDonorCoversFee,
  calculateMarketplaceFee: () => calculateMarketplaceFee,
  createFeeEngine: () => createFeeEngine,
  createFeeEngineFromEnv: () => createFeeEngineFromEnv,
  fees: () => fees,
  formatMoney: () => formatMoney
});
module.exports = __toCommonJS(index_exports);

// src/money.ts
var MoneyError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "MoneyError";
  }
};
function assertCents(value, label = "amount") {
  if (!Number.isInteger(value)) {
    throw new MoneyError(
      `${label} must be an integer number of cents, received ${value}. Convert dollars to cents (Math.round(dollars * 100)) before calling the fee engine.`
    );
  }
  if (value < 0) {
    throw new MoneyError(`${label} must be non-negative, received ${value}.`);
  }
  return value;
}
function assertBps(value, label = "bps") {
  if (!Number.isInteger(value) || value < 0) {
    throw new MoneyError(`${label} must be a non-negative integer, received ${value}.`);
  }
  return value;
}
function applyBps(amountCents, bps) {
  return Math.round(amountCents * bps / 1e4);
}
function formatMoney(cents) {
  const dollars = cents / 100;
  return `$${dollars.toLocaleString("en-US", {
    minimumFractionDigits: dollars % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
}

// src/marketplace.ts
function calculateMarketplaceFee(amountCents, tier, config) {
  assertCents(amountCents, "amountCents");
  const bps = tier === "store" ? config.storeBps : config.partnerBps;
  const platformFee = applyBps(amountCents, bps);
  const sellerNet = amountCents - platformFee;
  return {
    totalCharge: amountCents,
    platformFee,
    sellerNet,
    bps,
    verseContribution: platformFee
    // pre-ops estimate
  };
}

// src/donor-covers.ts
function processorFee(totalCents, config) {
  return applyBps(totalCents, config.processorPercentBps) + config.processorFlatCents;
}
function grossUpTotal(netTargetCents, config) {
  const pct = config.processorPercentBps / 1e4;
  let total = Math.ceil((netTargetCents + config.processorFlatCents) / (1 - pct));
  while (total - processorFee(total, config) < netTargetCents) {
    total += 1;
  }
  while (total - 1 - processorFee(total - 1, config) >= netTargetCents) {
    total -= 1;
  }
  return total;
}
function calculateDonorCoversFee(giftCents, opts, config) {
  assertCents(giftCents, "giftCents");
  const platformFee = applyBps(giftCents, config.fundraiserBps);
  if (giftCents === 0) {
    return {
      recipientNet: 0,
      giftAmount: 0,
      platformFee: 0,
      estimatedProcessing: 0,
      totalCharge: 0,
      bps: config.fundraiserBps,
      verseContribution: 0,
      coverFee: opts.coverFee
    };
  }
  if (opts.coverFee) {
    const netTarget = giftCents + platformFee;
    const totalCharge = grossUpTotal(netTarget, config);
    const estimatedProcessing2 = totalCharge - netTarget;
    return {
      recipientNet: giftCents,
      // recipient gets 100%
      giftAmount: giftCents,
      platformFee,
      estimatedProcessing: estimatedProcessing2,
      totalCharge,
      bps: config.fundraiserBps,
      verseContribution: platformFee,
      coverFee: true
    };
  }
  const estimatedProcessing = processorFee(giftCents, config);
  return {
    recipientNet: giftCents - platformFee - estimatedProcessing,
    giftAmount: giftCents,
    platformFee,
    estimatedProcessing,
    totalCharge: giftCents,
    bps: config.fundraiserBps,
    verseContribution: platformFee,
    coverFee: false
  };
}

// src/engine.ts
var DEFAULT_CONFIG = {
  fundraiserBps: 300,
  // 3%
  partnerBps: 600,
  // 6%
  storeBps: 900,
  // 9%
  processorPercentBps: 290,
  // Stripe 2.9%
  processorFlatCents: 30
  // Stripe 30¢
};
function resolveConfig(overrides) {
  const config = { ...DEFAULT_CONFIG, ...overrides };
  assertBps(config.fundraiserBps, "fundraiserBps");
  assertBps(config.partnerBps, "partnerBps");
  assertBps(config.storeBps, "storeBps");
  assertBps(config.processorPercentBps, "processorPercentBps");
  assertCents(config.processorFlatCents, "processorFlatCents");
  return config;
}
function createFeeEngine(overrides) {
  const config = resolveConfig(overrides);
  return {
    config,
    marketplace: (amountCents, tier) => calculateMarketplaceFee(amountCents, tier, config),
    donorCovers: (giftCents, opts) => calculateDonorCoversFee(giftCents, opts, config),
    rate: (type, tier) => describeRate(config, type, tier)
  };
}
function describeRate(config, type, tier) {
  if (type === "fundraiser") {
    return {
      percent: `${config.fundraiserBps / 100}%`,
      bps: config.fundraiserBps,
      description: "donor covers it. you get 100%.",
      label: `${config.fundraiserBps / 100}% DONOR-COVERS`
    };
  }
  const resolvedTier = tier ?? "partner";
  const bps = resolvedTier === "store" ? config.storeBps : config.partnerBps;
  const pct = bps / 100;
  return {
    percent: `${pct}%`,
    bps,
    description: resolvedTier === "partner" ? `partner-brand sale. you keep ${100 - pct}%.` : `launch-a-store sale. you keep ${100 - pct}%.`,
    label: resolvedTier === "partner" ? `${pct}% PARTNER FEE` : `${pct}% LAUNCH-A-STORE FEE`
  };
}
var fees = createFeeEngine();

// src/env.ts
var BPS_VARS = {
  fundraiserBps: "PLATFORM_FEE_BPS_FUNDRAISER",
  partnerBps: "PLATFORM_FEE_BPS_PARTNER",
  storeBps: "PLATFORM_FEE_BPS_STORE"
};
function createFeeEngineFromEnv(env, opts = {}) {
  const prefix = opts.publicPrefix ? "NEXT_PUBLIC_" : "";
  const config = {};
  for (const [key, name] of Object.entries(BPS_VARS)) {
    const raw = env[`${prefix}${name}`];
    if (raw !== void 0 && raw !== "") {
      config[key] = Number(raw);
    }
  }
  return createFeeEngine({ ...config, ...opts.overrides });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DEFAULT_CONFIG,
  MoneyError,
  applyBps,
  assertBps,
  assertCents,
  calculateDonorCoversFee,
  calculateMarketplaceFee,
  createFeeEngine,
  createFeeEngineFromEnv,
  fees,
  formatMoney
});
//# sourceMappingURL=index.cjs.map