import type { HatchmetricsClient } from "@hatchmetrics/core"

/** Tags and roles considered "clickable" for auto-capture. */
const CLICKABLE_TAGS = new Set(["a", "button"])
const CLICKABLE_ROLES = new Set(["button"])
const CLICKABLE_INPUT_TYPES = new Set(["submit", "button"])

/** Tags to skip — form inputs are interactions, not "clicks". */
const SKIP_TAGS = new Set(["input", "textarea", "select"])

/**
 * Set up smart click auto-capture using event delegation on `document`.
 *
 * For each click, walks up from `event.target` to find the nearest clickable
 * element (`<a>`, `<button>`, `[role="button"]`, `input[type="submit"]`,
 * `input[type="button"]`, `[data-hm-click]`).
 *
 * Debounces duplicate clicks on the same element within 100ms.
 *
 * @param client - Hatchmetrics client instance
 * @returns Cleanup function that removes the click listener
 */
export function setupClickCapture(client: HatchmetricsClient): () => void {
  if (typeof document === "undefined") return () => {}

  let lastTarget: EventTarget | null = null
  let lastTime = 0
  const DEBOUNCE_MS = 100

  function handleClick(event: MouseEvent): void {
    try {
      const target = event.target
      if (!(target instanceof Element)) return

      // Debounce duplicate clicks on same element
      const now = Date.now()
      if (target === lastTarget && now - lastTime < DEBOUNCE_MS) return
      lastTarget = target
      lastTime = now

      // Walk up to find nearest clickable element
      const clickable = findClickableAncestor(target)
      if (!clickable) return

      // Skip form inputs (text, textarea, select)
      const tag = clickable.tagName.toLowerCase()
      if (SKIP_TAGS.has(tag)) return

      // Extract click data
      const text = truncate(
        (clickable as HTMLElement).innerText ?? clickable.textContent ?? "",
        100,
      )
      const id = clickable.id || undefined
      const classes = getClasses(clickable, 3)
      const href = clickable instanceof HTMLAnchorElement ? clickable.href : undefined

      client.track("$click", {
        tag,
        text,
        ...(id ? { id } : {}),
        ...(classes.length > 0 ? { classes } : {}),
        ...(href ? { href } : {}),
        page: typeof window !== "undefined" ? window.location.href : undefined,
      })
    } catch {
      // Never crash
    }
  }

  document.addEventListener("click", handleClick, true)

  return () => {
    try {
      document.removeEventListener("click", handleClick, true)
    } catch {
      // Never crash
    }
  }
}

/**
 * Walk up from the target element to find the nearest clickable ancestor.
 * Returns the clickable element, or null if none found (up to 10 levels).
 */
function findClickableAncestor(el: Element | null, depth = 0): Element | null {
  if (!el || depth > 10) return null

  const tag = el.tagName.toLowerCase()

  // Direct clickable tags
  if (CLICKABLE_TAGS.has(tag)) return el

  // Clickable input types
  if (
    tag === "input" &&
    CLICKABLE_INPUT_TYPES.has((el as HTMLInputElement).type?.toLowerCase() ?? "")
  ) {
    return el
  }

  // ARIA role="button"
  if (CLICKABLE_ROLES.has(el.getAttribute("role") ?? "")) return el

  // data-hm-click attribute
  if (el.hasAttribute("data-hm-click")) return el

  // Walk up
  return findClickableAncestor(el.parentElement, depth + 1)
}

/** Truncate a string to the given max length. */
function truncate(str: string, max: number): string {
  const trimmed = str.trim()
  return trimmed.length > max ? trimmed.slice(0, max) + "..." : trimmed
}

/** Get the first N class names from an element. */
function getClasses(el: Element, max: number): string[] {
  try {
    return Array.from(el.classList).slice(0, max)
  } catch {
    return []
  }
}
