/**
 * W3C Trace Context — traceparent header parsing.
 *
 * Spec: https://www.w3.org/TR/trace-context/
 * Format: `{version}-{traceId}-{parentId}-{traceFlags}`
 *
 * @example
 * ```
 * 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
 * ```
 */

/** Result of parsing a W3C traceparent header. */
export interface TraceContext {
  /** 32-char hex trace ID. */
  traceId: string
  /** 16-char hex span/parent ID. */
  spanId: string
}

const TRACEPARENT_RE =
  /^[\da-f]{2}-(?<traceId>[\da-f]{32})-(?<spanId>[\da-f]{16})-[\da-f]{2}$/i

/**
 * Parse a W3C `traceparent` header value into trace and span IDs.
 * Returns `null` if the header is missing, malformed, or uses an all-zero trace ID.
 *
 * @param header - The raw `traceparent` header value
 * @returns Parsed TraceContext or null
 */
export function parseTraceparent(header: string | null | undefined): TraceContext | null {
  if (!header) return null
  const match = TRACEPARENT_RE.exec(header.trim())
  if (!match?.groups) return null

  const { traceId, spanId } = match.groups
  // Reject all-zero IDs (invalid per spec)
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return null

  return { traceId, spanId }
}
