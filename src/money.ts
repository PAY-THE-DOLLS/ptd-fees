/**
 * Integer-cents money guards. Kept tiny and dependency-free so every consumer
 * shares the exact same rounding and validation behavior.
 */

/** Thrown when a non-integer or otherwise invalid cents value reaches the engine. */
export class MoneyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "MoneyError"
  }
}

/**
 * Assert that a value is a valid, non-negative integer number of cents.
 * This is the guardrail against floating-point dollars leaking into fee math.
 */
export function assertCents(value: number, label = "amount"): number {
  if (!Number.isInteger(value)) {
    throw new MoneyError(
      `${label} must be an integer number of cents, received ${value}. ` +
        `Convert dollars to cents (Math.round(dollars * 100)) before calling the fee engine.`,
    )
  }
  if (value < 0) {
    throw new MoneyError(`${label} must be non-negative, received ${value}.`)
  }
  return value
}

/** Assert a basis-points value is a non-negative integer. */
export function assertBps(value: number, label = "bps"): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new MoneyError(`${label} must be a non-negative integer, received ${value}.`)
  }
  return value
}

/** `amountCents * bps / 10000`, rounded to the nearest cent (banker-free, half-up). */
export function applyBps(amountCents: number, bps: number): number {
  return Math.round((amountCents * bps) / 10000)
}

/**
 * Format integer cents as a USD string. Whole dollars render without decimals,
 * everything else with two. Display only — never feed the result back into math.
 */
export function formatMoney(cents: number): string {
  const dollars = cents / 100
  return `$${dollars.toLocaleString("en-US", {
    minimumFractionDigits: dollars % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}
