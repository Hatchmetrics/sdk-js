import type { IdentityStore } from "@hatchmetrics/core"
import { generateAnonymousId } from "@hatchmetrics/core/internal"

const ANON_KEY = "_hm_anon"
const USER_KEY = "_hm_uid"

/**
 * Browser identity store with dual persistence (cookie + localStorage).
 *
 * If one storage mechanism fails (e.g., cookies disabled, incognito mode),
 * the other provides resilience. All DOM/storage operations are wrapped in
 * try/catch so the SDK never crashes the host application.
 */
export class BrowserIdentityStore implements IdentityStore {
  private readonly cookieDomain: string | undefined
  private readonly isSecure: boolean

  constructor(options?: { cookieDomain?: string }) {
    this.cookieDomain = options?.cookieDomain
    this.isSecure = typeof window !== "undefined" && window.location?.protocol === "https:"
  }

  /** Get the current anonymous ID. Tries cookie, then localStorage, then generates a new one. */
  getAnonymousId(): string {
    const fromCookie = this.getCookie(ANON_KEY)
    if (fromCookie) return fromCookie

    const fromStorage = this.getLocalStorage(ANON_KEY)
    if (fromStorage) {
      // Sync back to cookie for resilience
      this.setCookie(ANON_KEY, fromStorage, 365)
      return fromStorage
    }

    // Generate new and persist
    const id = generateAnonymousId()
    this.setAnonymousId(id)
    return id
  }

  /** Persist the anonymous ID to both cookie and localStorage. */
  setAnonymousId(id: string): void {
    this.setCookie(ANON_KEY, id, 365)
    this.setLocalStorage(ANON_KEY, id)
  }

  /** Get the current user ID. Tries cookie first, then localStorage. */
  getUserId(): string | null {
    return this.getCookie(USER_KEY) ?? this.getLocalStorage(USER_KEY)
  }

  /** Set the user ID in both storages, or remove from both if null. */
  setUserId(id: string | null): void {
    if (id === null) {
      this.removeCookie(USER_KEY)
      this.removeLocalStorage(USER_KEY)
    } else {
      this.setCookie(USER_KEY, id, 365)
      this.setLocalStorage(USER_KEY, id)
    }
  }

  /** Clear all stored identity data from both storages. */
  clear(): void {
    this.removeCookie(ANON_KEY)
    this.removeCookie(USER_KEY)
    this.removeLocalStorage(ANON_KEY)
    this.removeLocalStorage(USER_KEY)
  }

  // ---------------------------------------------------------------------------
  // Cookie helpers
  // ---------------------------------------------------------------------------

  private setCookie(name: string, value: string, days: number): void {
    try {
      if (typeof document === "undefined") return
      const maxAge = days * 24 * 60 * 60
      let cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`
      if (this.isSecure) cookie += "; Secure"
      if (this.cookieDomain) cookie += `; domain=${this.cookieDomain}`
      document.cookie = cookie
    } catch {
      // Never crash
    }
  }

  private getCookie(name: string): string | null {
    try {
      if (typeof document === "undefined") return null
      const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
      return match ? decodeURIComponent(match[1]) : null
    } catch {
      return null
    }
  }

  private removeCookie(name: string): void {
    try {
      if (typeof document === "undefined") return
      let cookie = `${name}=; max-age=0; path=/; SameSite=Lax`
      if (this.isSecure) cookie += "; Secure"
      if (this.cookieDomain) cookie += `; domain=${this.cookieDomain}`
      document.cookie = cookie
    } catch {
      // Never crash
    }
  }

  // ---------------------------------------------------------------------------
  // localStorage helpers
  // ---------------------------------------------------------------------------

  private setLocalStorage(key: string, value: string): void {
    try {
      if (typeof localStorage === "undefined") return
      localStorage.setItem(key, value)
    } catch {
      // Never crash (quota exceeded, private browsing, etc.)
    }
  }

  private getLocalStorage(key: string): string | null {
    try {
      if (typeof localStorage === "undefined") return null
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }

  private removeLocalStorage(key: string): void {
    try {
      if (typeof localStorage === "undefined") return
      localStorage.removeItem(key)
    } catch {
      // Never crash
    }
  }
}
