import type { ReactNode } from "react";
import { Link } from "../../lib/router";
import { useLocale } from "../../providers/LocaleProvider";
import { Icon } from "../icons";
import { BOTTOM_BAR_IDS, MORE_IDS, sectionById, type SectionId } from "./navigation";

/**
 * BottomBar (#35, R-1). Four destinations plus More, 64 px plus the safe-area inset,
 * 48 px targets, hidden at 768 px and above. It composites no blur: on a phone the
 * top bar is the only blurred surface. The active destination is `primary` with a
 * 3 px bronze indicator — the active-navigation rule, not a bronze fill (R-5).
 */
export function BottomBar({
  currentId,
  moreOpen,
  onOpenMore,
}: {
  currentId: SectionId | null;
  moreOpen: boolean;
  onOpenMore(): void;
}): ReactNode {
  const { t } = useLocale();
  const moreCurrent = currentId !== null && MORE_IDS.includes(currentId);

  return (
    <nav className="bottombar" aria-label={t("shell.mainNavigation")}>
      <ul className="bottombar__list">
        {BOTTOM_BAR_IDS.map((id) => {
          const section = sectionById(id);
          const current = id === currentId;
          return (
            <li key={id} className="bottombar__cell">
              <Link
                to={section.path}
                className={["bottombar__item", current ? "bottombar__item--current" : null]
                  .filter(Boolean)
                  .join(" ")}
                aria-current={current ? "page" : undefined}
              >
                <span className="bottombar__indicator" aria-hidden="true" />
                <Icon name={section.icon} size={22} />
                <span className="bottombar__label">{t(section.shortKey)}</span>
              </Link>
            </li>
          );
        })}
        <li className="bottombar__cell">
          <button
            type="button"
            className={["bottombar__item", moreCurrent ? "bottombar__item--current" : null]
              .filter(Boolean)
              .join(" ")}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            onClick={onOpenMore}
          >
            <span className="bottombar__indicator" aria-hidden="true" />
            <Icon name="more" size={22} />
            <span className="bottombar__label">{t("nav.more")}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
