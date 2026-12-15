import type { ReactNode } from "react";
import { Link } from "../../lib/router";
import { Icon, type IconName } from "../icons";

/**
 * SidebarItem (#3). Current state is `primary-soft` behind `primary` text plus the
 * 3 px bronze bar on the inline-start edge — the same rule the mobile bottom bar
 * reuses (approval §3.5), so bronze stays a small touch (R-5).
 */
export function SidebarItem({
  href,
  icon,
  label,
  current,
  onSelect,
}: {
  href: string;
  icon: IconName;
  label: string;
  current: boolean;
  onSelect?(): void;
}): ReactNode {
  return (
    <Link
      to={href}
      className={["nav-item", current ? "nav-item--current" : null].filter(Boolean).join(" ")}
      aria-current={current ? "page" : undefined}
      onClick={onSelect}
    >
      <span className="nav-item__indicator" aria-hidden="true" />
      <span className="nav-item__icon" aria-hidden="true">
        <Icon name={icon} size={18} />
      </span>
      <span className="nav-item__label">{label}</span>
    </Link>
  );
}
