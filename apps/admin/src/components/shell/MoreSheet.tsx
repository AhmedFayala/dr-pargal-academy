import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { Drawer } from "../ui/Modal";
import { MORE_IDS, sectionById, type SectionId } from "./navigation";
import { SidebarItem } from "./SidebarItem";

/**
 * MoreSheet (#36 sibling of the bottom bar): the existing drawer, opened from the
 * inline-end edge, holding the three sections the bar does not carry (R-1). It is a
 * navigation surface only — it does not duplicate page content — and it reads the
 * same section list as the sidebar, so the two cannot drift.
 */
export function MoreSheet({
  open,
  currentId,
  onClose,
}: {
  open: boolean;
  currentId: SectionId | null;
  onClose(): void;
}): ReactNode {
  const { t } = useLocale();

  return (
    <Drawer open={open} title={t("nav.more")} onClose={onClose} side="end">
      <nav aria-label={t("shell.moreNavigation")}>
        <ul className="sidebar__list">
          {MORE_IDS.map((id) => {
            const section = sectionById(id);
            return (
              <li key={id}>
                <SidebarItem
                  href={section.path}
                  icon={section.icon}
                  label={t(section.navKey)}
                  current={id === currentId}
                  onSelect={onClose}
                />
              </li>
            );
          })}
        </ul>
      </nav>
    </Drawer>
  );
}
