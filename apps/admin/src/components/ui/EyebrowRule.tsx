import type { ReactNode } from "react";

/**
 * EyebrowRule: the 14 px bronze rule above an eyebrow label. Bronze stays a small
 * touch (R-5): the rule is the accent, the text is muted, and nothing else on the
 * surface becomes bronze.
 */
export function EyebrowRule({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="eyebrow">
      <span className="eyebrow__rule" aria-hidden="true" />
      <span className="eyebrow__text">{children}</span>
    </div>
  );
}
