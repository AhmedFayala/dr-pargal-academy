import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { BrandLockup } from "./BrandLockup";
import { SECTIONS, type SectionId } from "./navigation";
import { SidebarItem } from "./SidebarItem";

/**
 * Sidebar (#2): full at 1024 px and above, a drawer below that (D1 §6.2). It is the
 * `glass-panel-strong` surface (#2 of the five allowed), and its blur is suppressed
 * by the shell whenever an overlay is open (§5.3).
 */
export function Sidebar({
  variant = "full",
  currentId,
  onSelect,
}: {
  variant?: "full" | "drawer";
  currentId: SectionId | null;
  onSelect?(): void;
}): ReactNode {
  const { t } = useLocale();
  return (
    <div className={`sidebar sidebar--${variant}`}>
      <div className="sidebar__brand">
        <BrandLockup size="sm" />
      </div>
      <nav className="sidebar__nav" aria-label={t("shell.mainNavigation")}>
        <p className="sidebar__heading">{t("shell.sections")}</p>
        <ul className="sidebar__list">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <SidebarItem
                href={section.path}
                icon={section.icon}
                label={t(section.navKey)}
                current={section.id === currentId}
                {...(onSelect === undefined ? {} : { onSelect })}
              />
            </li>
          ))}
        </ul>
      </nav>
      <p className="sidebar__credit">{t("credit.developer")}</p>
    </div>
  );
}
