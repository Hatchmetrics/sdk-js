import type { IdentityStore } from "./types"

/**
 * Generate a UUID v4 using `crypto.getRandomValues()`.
 *
 * Works in browsers, Node.js 20+, Cloudflare Workers, Deno, and Bun.
 * Zero external dependencies.
 *
 * @returns A UUID v4 string (e.g., "550e8400-e29b-41d4-a716-446655440000")
 */
export function generateAnonymousId(): string {
  // Use crypto.randomUUID() when available (modern browsers + Node 20+)
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }

  // Fallback: manually build UUID v4 from random bytes
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)

  // Set version (4) and variant (10xx) bits per RFC 4122
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-")
}

/**
 * In-memory identity store.
 *
 * Stores anonymous ID and user ID in memory only — no persistence across
 * page loads or process restarts. Used as the default store in the core
 * package. The browser package overrides this with cookie + localStorage
 * persistence.
 */
export class MemoryIdentityStore implements IdentityStore {
  private anonymousId: string
  private userId: string | null = null

  constructor(anonymousId?: string) {
    this.anonymousId = anonymousId ?? generateAnonymousId()
  }

  /** Get the current anonymous ID. */
  getAnonymousId(): string {
    return this.anonymousId
  }

  /** Set the anonymous ID. */
  setAnonymousId(id: string): void {
    this.anonymousId = id
  }

  /** Get the current identified user ID, or null. */
  getUserId(): string | null {
    return this.userId
  }

  /** Set the user ID. Pass null to clear. */
  setUserId(id: string | null): void {
    this.userId = id
  }

  /** Clear all stored identity data and generate a fresh anonymous ID. */
  clear(): void {
    this.anonymousId = generateAnonymousId()
    this.userId = null
  }
}
