/*
 * Route-loader intent (pure).
 *
 * The loader only reacts to a click that is really a client-side
 * navigation: a same-origin link, left click, no modifier keys, no
 * download, no new tab - and not a link to the page that is already open.
 * Everything else (external links, mailto/tel, hash jumps, ctrl+click,
 * middle click) must leave the screen alone.
 *
 * Pure on purpose: the rules are unit-tested without a browser, and the
 * component only does the DOM reading.
 */

/**
 * @param {{
 *   href?: string | null,
 *   refreshOnly?: boolean,
 *   target?: string | null,
 *   hasDownload?: boolean,
 *   button?: number,
 *   defaultPrevented?: boolean,
 *   metaKey?: boolean,
 *   ctrlKey?: boolean,
 *   shiftKey?: boolean,
 *   altKey?: boolean,
 *   resolved?: { origin: string; pathname: string; search: string } | null,
 *   current: { origin: string; pathname: string; search: string },
 * }} click
 * @returns {boolean} true when the click starts a route transition
 */
export function isRouteNavigation(click) {
  if (click.defaultPrevented) return false
  // A link that only refreshes the current screen (active tab taps call
  // router.refresh() without a URL change) never starts a route transition.
  if (click.refreshOnly) return false
  // Only the primary button navigates in place.
  if ((click.button ?? 0) !== 0) return false
  // Modified clicks open a new tab or window - the page stays put.
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false
  const href = typeof click.href === 'string' ? click.href.trim() : ''
  if (!href) return false
  // A new tab is not this page's navigation.
  if (click.target && click.target !== '_self') return false
  if (click.hasDownload) return false
  // Hash-only, mail, phone and script links never load a page.
  if (/^(#|mailto:|tel:|javascript:|blob:|data:)/i.test(href)) return false
  const resolved = click.resolved
  if (!resolved) return false
  // Another origin leaves the app entirely.
  if (resolved.origin !== click.current.origin) return false
  // The page that is already open: nothing to load (this also covers a
  // link to the same page with a different hash).
  if (resolved.pathname === click.current.pathname && resolved.search === click.current.search) return false
  return true
}
