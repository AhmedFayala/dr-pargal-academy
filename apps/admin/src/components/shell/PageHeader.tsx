import type { ReactNode } from "react";
import { Button } from "../ui/Button";
import type { IconName } from "../icons";

/**
 * PageHeader (#10): the one `h1` of a page, an optional subline and at most one
 * primary action. `hideActionBelowMobile` is the M-1 rule: on Students, Payments,
 * Courses & lectures and Subscriptions & plans the FixedActionBar is the only primary
 * action below 768 px, so the header's own action leaves the DOM-equivalent space
 * instead of competing with it.
 */
export function PageHeader({
  title,
  subtitle,
  action,
  hideActionBelowMobile = false,
}: {
  title: string;
  subtitle?: string;
  action?: { label: string; icon?: IconName; onClick(): void };
  hideActionBelowMobile?: boolean;
}): ReactNode {
  return (
    <header className="page__header">
      <div className="page__heading">
        <h1 className="page__title">{title}</h1>
        {subtitle === undefined ? null : <p className="page__sub">{subtitle}</p>}
      </div>
      {action === undefined ? null : (
        <div
          className={[
            "page__action",
            hideActionBelowMobile ? "page__action--hide-mobile" : null,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <Button onClick={action.onClick} {...(action.icon === undefined ? {} : { icon: action.icon })}>
            {action.label}
          </Button>
        </div>
      )}
    </header>
  );
}
