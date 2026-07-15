import type { FeeConfig } from "./types.js"
import { createFeeEngine, type FeeEngine } from "./engine.js"

/** Anything shaped like `process.env` — a bag of string/undefined values. */
export type EnvLike = Record<string, string | undefined>

export interface FromEnvOptions {
  /**
   * Read the `NEXT_PUBLIC_`-prefixed variants (for browser-exposed builds like
   * the storefront) instead of the bare server names.
   */
  publicPrefix?: boolean
  /** Explicit overrides applied on top of whatever the env resolves to. */
  overrides?: Partial<FeeConfig>
}

const BPS_VARS = {
  fundraiserBps: "PLATFORM_FEE_BPS_FUNDRAISER",
  partnerBps: "PLATFORM_FEE_BPS_PARTNER",
  storeBps: "PLATFORM_FEE_BPS_STORE",
} as const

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
export function createFeeEngineFromEnv(env: EnvLike, opts: FromEnvOptions = {}): FeeEngine {
  const prefix = opts.publicPrefix ? "NEXT_PUBLIC_" : ""
  const config: Partial<FeeConfig> = {}

  for (const [key, name] of Object.entries(BPS_VARS) as [keyof typeof BPS_VARS, string][]) {
    const raw = env[`${prefix}${name}`]
    if (raw !== undefined && raw !== "") {
      config[key] = Number(raw)
    }
  }

  return createFeeEngine({ ...config, ...opts.overrides })
}
