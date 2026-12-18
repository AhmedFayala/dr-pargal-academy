import { Fragment, type ReactNode } from "react";

/**
 * An email with explicit break opportunities after its separators (`@`, `.`, `-`,
 * `_`). A narrow cell may then wrap the address at a separator instead of breaking
 * silently inside a label; a wide cell keeps it on one line. The text is unchanged.
 */
export function BreakableEmail({ value }: { value: string }): ReactNode {
  const parts = value.split(/([@._-])/);
  return parts.map((part, index) => (
    <Fragment key={index}>
      {part}
      {/^[@._-]$/.test(part) && index < parts.length - 1 ? <wbr /> : null}
    </Fragment>
  ));
}
