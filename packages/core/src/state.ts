import type { Breadcrumb, ClientState } from "./types"

/**
 * Create a fresh client state with the given anonymous and session IDs.
 *
 * @param anonymousId - The anonymous visitor ID
 * @param sessionId - The current session ID
 * @returns A new ClientState with all fields initialized to defaults
 */
export function createClientState(anonymousId: string, sessionId: string): ClientState {
  return {
    userId: null,
    anonymousId,
    sessionId,
    traits: {},
    groupId: null,
    groupTraits: {},
    superProperties: {},
    optedOut: false,
    breadcrumbs: [],
  }
}

/**
 * Create an independent clone of a ClientState.
 *
 * Used by `child()` so child clients don't share mutable state with the parent.
 * Mutations on a child (identify, register, optOut, breadcrumbs) do not affect the parent.
 *
 * Breadcrumbs are deep-copied so child and parent maintain independent trails.
 *
 * @param state - The state to clone
 * @returns A clone with independent objects
 */
export function cloneState(state: ClientState): ClientState {
  return {
    userId: state.userId,
    anonymousId: state.anonymousId,
    sessionId: state.sessionId,
    traits: { ...state.traits },
    groupId: state.groupId,
    groupTraits: { ...state.groupTraits },
    superProperties: { ...state.superProperties },
    optedOut: state.optedOut,
    breadcrumbs: [...state.breadcrumbs],
    traceId: state.traceId,
    spanId: state.spanId,
    requestId: state.requestId,
  }
}

/**
 * Add a breadcrumb to the state's ring buffer.
 * When the buffer exceeds `maxBreadcrumbs`, the oldest entry is evicted.
 *
 * @param state - The client state to mutate
 * @param crumb - The breadcrumb to append
 * @param maxBreadcrumbs - Maximum buffer size (default: 20)
 */
export function addBreadcrumbToState(
  state: ClientState,
  crumb: Breadcrumb,
  maxBreadcrumbs: number,
): void {
  state.breadcrumbs.push(crumb)
  if (state.breadcrumbs.length > maxBreadcrumbs) {
    state.breadcrumbs.shift()
  }
}
