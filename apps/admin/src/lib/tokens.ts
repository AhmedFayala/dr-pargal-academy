import { invariantVariables } from "@dr-pargal/design-tokens";

const PREFIX = "--";

/**
 * The generated `src/styles/tokens.css` artifact is hash-locked by
 * `packages/design-tokens/src/css-artifact.test.ts` and must not be edited. Its
 * invariant group (type, space, radius, motion, layout, stacking) is emitted
 * without the leading `--`, so those names are not custom properties in the
 * stylesheet and `var(--space-4)` would not resolve.
 *
 * Rather than duplicate the values in app CSS (a second source of truth), the app
 * publishes the package's own invariant variables on the root element at boot,
 * before the first render. The check is idempotent: once the artifact is fixed,
 * the stylesheet already defines these names and nothing is written.
 */
export function applyInvariantTokens(root: HTMLElement = document.documentElement): void {
  const computed = window.getComputedStyle(root);
  for (const [name, value] of Object.entries(invariantVariables())) {
    const property = name.startsWith(PREFIX) ? name : `${PREFIX}${name}`;
    if (computed.getPropertyValue(property).trim() === "") {
      root.style.setProperty(property, value);
    }
  }
}
